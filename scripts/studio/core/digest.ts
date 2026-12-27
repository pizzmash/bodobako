import { createHash } from "node:crypto";

export const digest = (data: unknown) => createHash("sha256").update(JSON.stringify(data)).digest("hex");
