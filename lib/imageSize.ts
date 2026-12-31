// The pixel size of a JPEG, PNG or WebP, read from its own header. No dependency; anything else (or a cut-off file)
// is "unknown", never "small".
export interface ImageSize { width: number; height: number }

const size = (width: number, height: number): ImageSize | undefined => (width > 0 && height > 0 ? { width, height } : undefined);

/** EXIF orientations 5 to 8 turn the picture on its side: a browser shows it with width and height swapped. */
function turned(b: Buffer, at: number, end: number): boolean {
  if (b.toString('latin1', at, at + 6) !== 'Exif\0\0') return false;
  const tiff = at + 6;
  const le = b.toString('latin1', tiff, tiff + 2) === 'II';
  const u16 = (o: number) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const u32 = (o: number) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
  const ifd = tiff + u32(tiff + 4);
  for (let i = 0, n = u16(ifd); i < n; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > end) break;
    if (u16(entry) === 0x0112) return u16(entry + 8) >= 5;
  }
  return false;
}

function jpeg(b: Buffer): ImageSize | undefined {
  let side = false;
  for (let i = 2; i + 4 <= b.length;) {
    if (b[i] !== 0xff) return undefined;
    const marker = b[i + 1];
    if (marker === 0xff) { i++; continue; }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { i += 2; continue; }
    const length = b.readUInt16BE(i + 2);
    // A frame header: any SOF except C4 (tables), C8 (reserved) and CC (arithmetic coding).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = b.readUInt16BE(i + 5);
      const width = b.readUInt16BE(i + 7);
      return side ? size(height, width) : size(width, height);
    }
    if (marker === 0xe1) { try { side = side || turned(b, i + 4, Math.min(b.length, i + 2 + length)); } catch { /* broken EXIF */ } }
    i += 2 + length;
  }
  return undefined;
}

function webp(b: Buffer): ImageSize | undefined {
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return size(b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1);
  if (kind === 'VP8 ') return size(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
  if (kind === 'VP8L') { const bits = b.readUInt32LE(21); return size((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1); }
  return undefined;
}

export function imageSize(b: Buffer): ImageSize | undefined {
  try {
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) return jpeg(b);
    if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) return size(b.readUInt32BE(16), b.readUInt32BE(20));
    if (b.length >= 30 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return webp(b);
  } catch { /* cut off */ }
  return undefined;
}
