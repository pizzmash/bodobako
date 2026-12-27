import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import { dirname } from "node:path";

export interface TableSession {
  readonly table: { ids: string[] };
  readonly stage: string;
  readonly waitingFor: readonly string[];
  submit(id: string, turn: number, decision: unknown): void;
}

export function tokenFor(key: Buffer, id: string) {
  return createHmac("sha256", key).update("seat/" + id).digest("base64url");
}

export function checkpoint(path: string, key: Buffer, record: object) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const data = Buffer.concat([cipher.update(JSON.stringify(record), "utf8"), cipher.final()]);
  mkdirSync(dirname(path), { mode: 0o700, recursive: true });
  const temp = path + "." + randomBytes(6).toString("hex");
  writeFileSync(temp, Buffer.concat([nonce, cipher.getAuthTag(), data]), { mode: 0o600, flag: "wx", flush: true });
  renameSync(temp, path);
}

export function recover<T>(path: string, key: Buffer): T {
  const bytes = readFileSync(path);
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString());
}

export function invitations(ids: string[]) {
  return new Map(ids.map(id => [randomBytes(15).toString("base64url"), id]));
}

export function host<M extends TableSession>(m: M, key: Buffer, packet: (m: M, id: string) => unknown,
  persist: () => void, invites = invitations(m.table.ids), server = createServer()) {
  const seats = new Map(m.table.ids.map(id => [tokenFor(key, id), id]));
  const requests = new Map<string, ServerResponse>();
  let failed = false;

  function send(res: ServerResponse, data: unknown, status = 200) {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(data));
  }

  function flush() {
    for (const [id, res] of requests) {
      if (failed) send(res, { error: "保存を再確認しています" }, 503);
      else if (m.stage === "done") send(res, { done: true });
      else if (m.waitingFor.includes(id)) send(res, packet(m, id));
      else continue;
      requests.delete(id);
    }
  }

  return server.on("request", async (req, res) => {
    if (req.method !== "POST" || req.headers.origin || req.headers["content-type"] !== "application/json")
      return send(res, {}, 403);
    const credential = req.headers.authorization?.match(/^Bearer ([\w-]+)$/)?.[1] ?? "";
    if (req.url === "/join") {
      const member = invites.get(credential);
      if (!member) return send(res, {}, 403);
      invites.delete(credential);
      return send(res, { token: tokenFor(key, member) });
    }
    const id = seats.get(credential);
    if (!id) return send(res, {}, 403);
    if (failed) return send(res, { error: "保存に失敗したため停止中" }, 503);
    if (req.url === "/next") {
      if (requests.has(id)) return send(res, { error: "既に接続中" }, 409);
      requests.set(id, res);
      const timer = setTimeout(() => send(res, { wait: true }), 25000);
      res.on("close", () => {
        clearTimeout(timer);
        if (requests.get(id) === res) requests.delete(id);
      });
      flush();
      return;
    }
    if (req.url !== "/decision") return send(res, {}, 404);

    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        body += part;
        if (body.length > 8192) return send(res, {}, 413);
      }
      const { turn, decision } = JSON.parse(body);
      if (failed) return send(res, {}, 503);
      m.submit(id, turn, decision);
    } catch (error) {
      return send(res, { error: error instanceof SyntaxError ? "JSON形式を確認してください" : (error as Error).message }, 400);
    }
    try {
      persist();
    } catch {
      failed = true;
      flush();
      return send(res, { error: "保存に失敗。進行役に連絡してください" }, 503);
    }
    send(res, { accepted: true });
    flush();
  });
}
