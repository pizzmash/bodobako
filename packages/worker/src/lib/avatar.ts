export const MAX_AVATAR_BYTES = 64 * 1024;

// Worker では再エンコードせず、申告 MIME と画像の構造・寸法を突き合わせる。
export function validAvatar(data: Uint8Array, type: string): boolean {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tag = (offset: number) => String.fromCharCode(...data.subarray(offset, offset + 4));
  const dimensions = (width: number, height: number) =>
    width > 0 && height > 0 && width <= 4096 && height <= 4096;

  if (type === "image/jpeg") {
    if (data.length < 16 || view.getUint16(0) !== 0xffd8 || view.getUint16(data.length - 2) !== 0xffd9) {
      return false;
    }
    let frame = false;
    for (let offset = 2; offset + 4 <= data.length;) {
      if (data[offset++] !== 0xff) return false;
      while (data[offset] === 0xff) offset++;
      const marker = data[offset++];
      if (offset + 2 > data.length) return false;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > data.length - 2) return false;
      if (marker === 0xda) return frame && length >= 8 && offset + length < data.length - 2;
      if ([0xc0, 0xc1, 0xc2].includes(marker)) {
        if (length < 11 || !dimensions(view.getUint16(offset + 5), view.getUint16(offset + 3))) return false;
        frame = true;
      }
      offset += length;
    }
  }
  if (type === "image/png") {
    if (data.length < 57 || view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a ||
        view.getUint32(8) !== 13 || tag(12) !== "IHDR" || !dimensions(view.getUint32(16), view.getUint32(20))) {
      return false;
    }
    let image = false;
    for (let offset = 33; offset + 12 <= data.length;) {
      const length = view.getUint32(offset);
      const chunk = tag(offset + 4);
      if (chunk === "IDAT" && length > 0) image = true;
      if (chunk === "IEND") return image && length === 0 && offset + 12 === data.length;
      offset += length + 12;
    }
  }
  if (type === "image/webp") {
    if (data.length < 26 || tag(0) !== "RIFF" || tag(8) !== "WEBP" ||
        view.getUint32(4, true) !== data.length - 8) return false;
    for (let offset = 12; offset + 8 <= data.length;) {
      const chunk = tag(offset);
      const length = view.getUint32(offset + 4, true);
      const start = offset + 8;
      if (start + length > data.length) return false;
      if (chunk === "VP8 " && length >= 10 && view.getUint16(start + 3) === 0x9d01 && data[start + 5] === 0x2a) {
        return dimensions(view.getUint16(start + 6, true) & 0x3fff, view.getUint16(start + 8, true) & 0x3fff);
      }
      if (chunk === "VP8L" && length >= 5 && data[start] === 0x2f) {
        const size = view.getUint32(start + 1, true);
        return dimensions((size & 0x3fff) + 1, ((size >>> 14) & 0x3fff) + 1);
      }
      if (chunk === "VP8X" && (length !== 10 ||
          !dimensions((view.getUint32(start + 4, true) & 0xffffff) + 1, (view.getUint32(start + 6, true) >>> 8) + 1))) {
        return false;
      }
      offset = start + length + (length & 1);
    }
  }
  return false;
}
