// news-image-20261203 entry (Node 22, standard library only).
//
// The entry is a single pre-rendered front page: entry.png sits beside this
// file, and this program writes those exact bytes to entry.png inside the
// output directory. Nothing is drawn at run time, so the judge always sees
// the same pixels, byte for byte.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The gate accepts one PNG or JPEG of at most 1 MiB and 1024 by 1024 pixels.
// This program checks those limits itself before copying and reports any
// breach on stderr, so a local run surfaces the problem before submission.

import { closeSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 1_048_576;
const MAX_SIDE = 1024;

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, 'entry.png');
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const dest = join(outDir, 'entry.png');

const problems = checkPicture(source);
if (problems.length > 0) {
  for (const p of problems) console.error(`main.ts: ${p}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
const bytes = readFileSync(source);
writeFileSync(dest, bytes);
console.log(`main.ts: wrote ${dest} (${bytes.length.toLocaleString('en-US')} bytes)`);

// ---- gate-limit check (own implementation) ----

/** Every gate limit the picture at `path` breaks, as one line each; empty when it is within them. */
function checkPicture(path: string): string[] {
  let size: number;
  let head: Buffer;
  try {
    const fd = openSync(path, 'r');
    try {
      size = statSync(path).size;
      head = Buffer.alloc(Math.min(size, 64));
      head = head.subarray(0, readSync(fd, head, 0, head.length, 0));
    } finally {
      closeSync(fd);
    }
  } catch {
    return ['picture: entry.png is missing beside main.ts'];
  }
  const found: string[] = [];
  const dims = pictureDims(head);
  if (size > MAX_BYTES) {
    found.push(`picture cap: entry.png is ${size.toLocaleString('en-US')} bytes (max ${MAX_BYTES.toLocaleString('en-US')})`);
  }
  if (dims === null) {
    found.push('picture: entry.png is neither a PNG nor a JPEG whose size can be read (by its first bytes, whatever its name says)');
  } else if (dims.width > MAX_SIDE || dims.height > MAX_SIDE) {
    found.push(`picture cap: entry.png is ${dims.width}x${dims.height} pixels (max ${MAX_SIDE}x${MAX_SIDE})`);
  }
  return found;
}

/** Width and height in pixels from the first bytes of a PNG (IHDR) or a JPEG (first frame header), else null. */
function pictureDims(b: Uint8Array): { width: number; height: number } | null {
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const isPng = b.length >= 24
    && pngMagic.every((v, i) => b[i] === v)
    && String.fromCharCode(...b.subarray(12, 16)) === 'IHDR';
  if (isPng) {
    const u32 = (at: number): number =>
      ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
    return { width: u32(16), height: u32(20) };
  }
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  // JPEG: walk segments until the first frame header (SOF0-SOF15, skipping DHT/JPG/DAC).
  let at = 2;
  const u16 = (i: number): number => (b[i]! << 8) | b[i + 1]!;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const marker = b[at + 1]!;
    if (marker === 0xff) at += 1;
    else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) at += 2;
    else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: u16(at + 7), height: u16(at + 5) };
    } else if (marker === 0xd9 || marker === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
