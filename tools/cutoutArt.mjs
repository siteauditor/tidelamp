// Turn a generated picture into game art, inside headless Chrome (its canvas decodes, scales and encodes WebP;
// no packages needed). Two kinds:
//   sprite (default): flood-fill the flat background in from the border to transparent, within a colour
//     tolerance and with a soft, despilled edge band; trim to the subject; scale the long side down to --size
//     (1024, or 1536 for a boss); write WebP with alpha, lowering quality until it is under --max KB (250).
//     A picture whose border is already transparent (a render with a transparent film) skips the fill.
//   card (--card): crop the middle to 3:2 and scale to 384x256, opaque, under 40 KB.
// Usage:
//   node tools/cutoutArt.mjs raw/crab.png --out game/assets/sprites --name wreckCrab
//   node tools/cutoutArt.mjs raw/undertow.png --out game/assets/sprites --name undertow --size 1536
//   node tools/cutoutArt.mjs raw/*.png --out game/assets/sprites            (each file keeps its base name)
//   node tools/cutoutArt.mjs raw/oarStrike.png --card --out game/assets/cards --name oarStrike
// Options: --tolerance 28 (RGB distance counted as background), --soft 1.6 (edge band, times the tolerance),
// --holes (also clear enclosed background pockets, e.g. between legs), --pad 6, --quality 0.88.

import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { connect, pause, startChrome } from './captureScreenshots.mjs';

/** Runs in the page: decode, cut out or crop, scale, encode. Returns the WebP as base64 with its numbers. */
async function processPicture(base64, options) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes]));
  let canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  let context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  const { width, height } = canvas;
  let cleared = 0;
  let filled = false;

  if (options.card) {
    // Crop the middle to 3:2, then scale to the card size.
    const ratio = options.cardWidth / options.cardHeight;
    const cropWidth = Math.min(width, Math.round(height * ratio));
    const cropHeight = Math.round(cropWidth / ratio);
    const crop = { x: Math.round((width - cropWidth) / 2), y: Math.round((height - cropHeight) / 2), width: cropWidth, height: cropHeight };
    canvas = scaleDown(canvas, crop, options.cardWidth, options.cardHeight);
  } else {
    const image = context.getImageData(0, 0, width, height);
    const px = image.data;
    const border = [];
    for (let x = 0; x < width; x += 1) border.push(x, (height - 1) * width + x);
    for (let y = 1; y < height - 1; y += 1) border.push(y * width, y * width + width - 1);
    const seeThrough = border.filter((index) => px[index * 4 + 3] < 16).length / border.length;
    if (seeThrough < 0.9) {
      filled = true;
      // The background colour: the per-channel median of the opaque border.
      const reference = [0, 1, 2].map((channel) => {
        const values = border.map((index) => px[index * 4 + channel]).sort((a, b) => a - b);
        return values[values.length >> 1];
      });
      const hard = options.tolerance;
      const soft = options.tolerance * options.soft;
      const distance = (index) => Math.hypot(px[index * 4] - reference[0], px[index * 4 + 1] - reference[1], px[index * 4 + 2] - reference[2]);
      const seen = new Uint8Array(width * height);
      const queue = new Int32Array(width * height);
      const clearPixel = (index) => { px[index * 4 + 3] = 0; cleared += 1; };
      // An edge pixel keeps part of its alpha, and the background colour mixed into it is taken back out.
      const featherPixel = (index, d) => {
        const alpha = Math.min(1, (d - hard) / (soft - hard));
        for (let channel = 0; channel < 3; channel += 1) {
          const value = (px[index * 4 + channel] - reference[channel] * (1 - alpha)) / Math.max(alpha, 0.05);
          px[index * 4 + channel] = Math.max(0, Math.min(255, Math.round(value)));
        }
        px[index * 4 + 3] = Math.round(px[index * 4 + 3] * alpha);
      };
      // Fill one connected region of background from `starts`; clear it (and feather its edge band) only if it
      // has at least `minimum` pixels, otherwise leave it as part of the subject.
      const flood = (starts, minimum) => {
        let head = 0;
        let tail = 0;
        const edge = [];
        for (const start of starts) {
          if (seen[start] || distance(start) > hard) continue;
          seen[start] = 1;
          queue[tail++] = start;
        }
        while (head < tail) {
          const index = queue[head++];
          const x = index % width;
          const y = (index - x) / width;
          const next = [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, y > 0 ? index - width : -1, y < height - 1 ? index + width : -1];
          for (const neighbour of next) {
            if (neighbour < 0 || seen[neighbour]) continue;
            const d = distance(neighbour);
            if (d <= hard) { seen[neighbour] = 1; queue[tail++] = neighbour; }
            else if (d <= soft) { seen[neighbour] = 2; edge.push(neighbour, d); }
          }
        }
        if (tail >= minimum) {
          for (let at = 0; at < tail; at += 1) clearPixel(queue[at]);
          for (let at = 0; at < edge.length; at += 2) featherPixel(edge[at], edge[at + 1]);
        } else {
          for (let at = 0; at < tail; at += 1) seen[queue[at]] = 3;
          for (let at = 0; at < edge.length; at += 2) seen[edge[at]] = 0;
        }
      };
      flood(border, 0);
      if (options.holes) {
        // Enclosed pockets of background bigger than 0.05% of the picture go too.
        const minimum = Math.max(64, Math.round(width * height * 0.0005));
        for (let index = 0; index < width * height; index += 1) if (!seen[index] && distance(index) <= hard) flood([index], minimum);
      }
      context.putImageData(image, 0, 0);
    }
    // Trim to the subject, with a little room.
    const data = context.getImageData(0, 0, width, height).data;
    let left = width;
    let top = height;
    let right = -1;
    let bottom = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (data[(y * width + x) * 4 + 3] <= 8) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
    if (right < 0) throw new Error('nothing left after the cutout: raise the subject\'s contrast or lower --tolerance');
    const pad = options.pad;
    const crop = { x: Math.max(0, left - pad), y: Math.max(0, top - pad) };
    crop.width = Math.min(width, right + pad + 1) - crop.x;
    crop.height = Math.min(height, bottom + pad + 1) - crop.y;
    const shrink = Math.min(1, options.size / Math.max(crop.width, crop.height));
    canvas = scaleDown(canvas, crop, Math.round(crop.width * shrink), Math.round(crop.height * shrink));
  }

  // Encode, lowering quality until the file fits.
  let quality = options.quality;
  let blob = await canvas.convertToBlob({ type: 'image/webp', quality });
  while (blob.size > options.maxBytes && quality > 0.42) {
    quality = Math.round((quality - 0.06) * 100) / 100;
    blob = await canvas.convertToBlob({ type: 'image/webp', quality });
  }
  if (blob.type !== 'image/webp') throw new Error(`this Chrome cannot encode WebP (got ${blob.type})`);
  const out = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let start = 0; start < out.length; start += 0x8000) text += String.fromCharCode(...out.subarray(start, start + 0x8000));
  return { base64: btoa(text), width: canvas.width, height: canvas.height, bytes: blob.size, quality, filled, cleared: cleared / (width * height) };

  /** Scale a region of a canvas to a size, halving step by step for a clean result. */
  function scaleDown(source, region, targetWidth, targetHeight) {
    let current = source;
    let box = { ...region };
    while (box.width / 2 >= targetWidth && box.height / 2 >= targetHeight) {
      const half = new OffscreenCanvas(Math.round(box.width / 2), Math.round(box.height / 2));
      const halfContext = half.getContext('2d');
      halfContext.imageSmoothingQuality = 'high';
      halfContext.drawImage(current, box.x, box.y, box.width, box.height, 0, 0, half.width, half.height);
      current = half;
      box = { x: 0, y: 0, width: half.width, height: half.height };
    }
    const result = new OffscreenCanvas(targetWidth, targetHeight);
    const resultContext = result.getContext('2d');
    resultContext.imageSmoothingQuality = 'high';
    resultContext.drawImage(current, box.x, box.y, box.width, box.height, 0, 0, targetWidth, targetHeight);
    return result;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const valued = new Set(['--out', '--name', '--size', '--tolerance', '--soft', '--pad', '--quality', '--max']);
  const inputs = [];
  const flags = {};
  for (let index = 0; index < args.length; index += 1) {
    if (valued.has(args[index])) flags[args[index]] = args[++index];
    else if (args[index].startsWith('--')) flags[args[index]] = true;
    else inputs.push(args[index]);
  }
  if (!inputs.length || !flags['--out']) {
    console.error('usage: node tools/cutoutArt.mjs <picture...> --out <folder> [--name id] [--card] [--size 1024] [--tolerance 28] [--holes]');
    process.exitCode = 1;
    return;
  }
  if (flags['--name'] && inputs.length > 1) throw new Error('--name takes one picture');
  const card = Boolean(flags['--card']);
  const options = {
    card,
    cardWidth: 384,
    cardHeight: 256,
    size: Number(flags['--size'] ?? 1024),
    tolerance: Number(flags['--tolerance'] ?? 28),
    soft: Number(flags['--soft'] ?? 1.6),
    pad: Number(flags['--pad'] ?? 6),
    holes: Boolean(flags['--holes']),
    quality: Number(flags['--quality'] ?? 0.88),
    maxBytes: Number(flags['--max'] ?? (card ? 40 : 250)) * 1024,
  };
  const outDir = resolve(flags['--out']);
  await mkdir(outDir, { recursive: true });
  const profile = await mkdtemp(join(tmpdir(), 'tidelamp-cutout-'));
  const { child, socketUrl } = await startChrome(9300 + Math.floor(Math.random() * 400), profile);
  try {
    const driver = await connect(socketUrl);
    await driver.open('about:blank');
    await driver.evaluate(`window.processPicture = ${processPicture.toString()}; true`);
    for (const input of inputs) {
      const name = flags['--name'] ?? basename(input, extname(input));
      const base64 = (await readFile(input)).toString('base64');
      const result = await driver.evaluate(`processPicture(${JSON.stringify(base64)}, ${JSON.stringify(options)})`);
      const out = join(outDir, `${name}.webp`);
      await writeFile(out, Buffer.from(result.base64, 'base64'));
      const note = card ? 'card' : result.filled ? `background cleared ${(result.cleared * 100).toFixed(1)}%` : 'already transparent';
      const over = result.bytes > options.maxBytes ? `  OVER ${options.maxBytes / 1024} KB` : '';
      console.log(`${out}  ${result.width}x${result.height}  ${(result.bytes / 1024).toFixed(1)} KB at ${result.quality}  (${note})${over}`);
    }
  } finally {
    child.kill();
    await pause(300);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
