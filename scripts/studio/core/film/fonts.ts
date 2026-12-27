import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { GlobalFonts } from "@napi-rs/canvas";

const fonts = [
  ["Display", "delagothicone", "DelaGothicOne-Regular", "4ff87a0965f1b0505e5a2c58424bc6ad3cff27e56a82f21c2fc9d6b0e3857ee2"],
  ["Heavy", "zenkakugothicnew", "ZenKakuGothicNew-Black", "795819a979184981842994d8f4eb9e14ce443d687bd5e731d6ca67ded8f92261"],
  ["Body", "zenkakugothicnew", "ZenKakuGothicNew-Bold", "0081cedabc4921982fcd061f845a005664ac7fb642af2dd34b4007bc63ccd235"],
  ["Digits", "barlowcondensed", "BarlowCondensed-ExtraBold", "724c9c25952d5f4a2d87185d9767aa006144c5f0d944dc05bf7d5d603551c260"],
];

export async function loadFonts() {
  const dir = ".studio/fonts";
  mkdirSync(dir, { recursive: true });
  for (const [alias, project, name, expected] of fonts) {
    const path = `${dir}/${name}.ttf`;
    async function download(file: string) {
      const r = await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/${project}/${file}`);
      if (!r.ok) throw Error("フォントが取得できません " + file);
      return Buffer.from(await r.arrayBuffer());
    }
    const data = existsSync(path) ? readFileSync(path) : await download(name + ".ttf");
    if (createHash("sha256").update(data).digest("hex") !== expected) throw Error("フォントの版を確認してください " + name);
    if (!existsSync(path)) writeFileSync(path, data);
    const license = `${dir}/${project}-OFL.txt`;
    if (!existsSync(license)) writeFileSync(license, await download("OFL.txt"));
    if (!GlobalFonts.registerFromPath(path, alias)) throw Error("登録できません " + name);
  }
}
