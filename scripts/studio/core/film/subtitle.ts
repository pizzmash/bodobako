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
