/** WebKit が外部フォントの応答待ちで、後から読み込む盤面の CSS まで保留しないようにする。 */
export function loadWebFonts() {
  for (const families of [
    "family=Inter:wght@300;400;500;600;700&family=Orbitron:wght@400;600;700;800&family=Poppins:wght@400;500;600;700;800",
    "family=M+PLUS+Rounded+1c:wght@900",
    "family=Plus+Jakarta+Sans:wght@400;600;700;800&family=Be+Vietnam+Pro:wght@400;500;600;700",
  ]) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${families}&display=swap`;
    link.media = "print";
    link.onload = () => { link.media = "all"; };
    document.head.append(link);
  }
}
