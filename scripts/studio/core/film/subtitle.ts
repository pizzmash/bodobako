export function splitSubtitle(line: string, maxUnits = 23) {
  const units = (s: string) => [...s].reduce((n, c) => n + (/[a-z0-9A-Z.,!? ]/.test(c) ? 0.55 : 1), 0);
  if (units(line) <= maxUnits) return [line];
  const glyphs = [...line];
  let best = Infinity, split = 0;
  for (let i = 1; i < glyphs.length; i++) {
    const a = glyphs.slice(0, i).join(""), b = glyphs.slice(i).join("");
    const cost = Math.abs(units(a) - units(b)) - (/[。！？、」]/.test(glyphs[i - 1]) ? 8 :
      /[がをにではとものらてよねた]/.test(glyphs[i - 1]) ? 3 : 0) +
      (/^[ぁぃぅぇぉゃゅょっ、。！？ー…」』）]/.test(b) || /[「『（っ]$/.test(a) ? 50 : 0) +
      (/(?:し|い|だっ|き|み|り|え|れ|かっ|てい|って|まし)$/.test(a) && /^(?:た|て|ない|たい|ます|る|った)/.test(b) ? 12 : 0) +
      (/[0-9０-９]$/.test(a) && /^[0-9０-９本枚人個回日票匹点]/.test(b) ? 17 : 0) +
      (/[一-龠]$/.test(a) && /^[一-龠]/.test(b) ? 5 : 0);
    if (cost < best) { best = cost; split = i; }
  }
  return [glyphs.slice(0, split).join(""), glyphs.slice(split).join("")];
}

// 発話の長さを実測し、分かち目に近い無音部で次の字幕へ送る。
export function timedCues(text: string, lead: number, amplitude: number[], cuts?: number[], width = 20) {
  if (!text) return [];
  const parts = text.split("|");
  if (cuts && cuts.length + 1 !== parts.length) throw Error("字幕の区切りが発声と合いません");
  const weight = (s: string) => [...s.replaceAll("\n", "")].reduce((n, c) => n + (/[0-9一-龠]/u.test(c) ? 1.7 : 1), 0);
  const total = weight(parts.join(""));
  let begin = 0, used = 0;
  return parts.map((part, i) => {
    used += weight(part);
    let end = amplitude.length;
    if (i + 1 < parts.length) {
      const expected = Math.round(used / total * amplitude.length);
      if (cuts) end = cuts[i];
      else {
        let best = Infinity;
        for (let j = Math.max(begin + 19, expected - 17); j <= Math.min(expected + 17, amplitude.length - 19); j++) {
          const cost = amplitude[j - 1] + amplitude[j] + amplitude[j + 1] + Math.abs(j - expected) * .04;
          if (cost < best) { best = cost; end = j; }
        }
      }
    }
    const lines = part.includes("\n") ? part.split("\n") : splitSubtitle(part, width);
    if (!Number.isInteger(end) || end <= begin || end > amplitude.length || (parts.length > 1 && end - begin < 15) ||
        lines.length > 2 || lines.some(l => !l.trim() || l.length > 28)) throw Error("字幕の区切りを確認してください " + part);
    const cue = { begin: lead + begin, end: lead + end, lines };
    begin = end;
    return cue;
  });
}
