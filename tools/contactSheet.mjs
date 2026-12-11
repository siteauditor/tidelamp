// Build the judge's view of our screenshots locally: the cover fitted in 768x480 on top, the others small
// beneath, on one sheet, rendered by headless Chrome. Usage: node tools/contactSheet.mjs [dir] [out.png]

import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, pause, startChrome } from './captureScreenshots.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

/** HTML for the sheet from image data URLs, cover first. */
export function sheetHtml(images) {
  const [cover, ...rest] = images;
  const small = rest.map((src) => `<img src="${src}" style="width:250px;height:156px;object-fit:contain;background:#000">`).join('');
  return '<!doctype html><html><body style="margin:0;background:#fff;width:768px">'
    + `<img src="${cover}" style="display:block;width:768px;height:480px;object-fit:contain;background:#000">`
    + `<div style="display:flex;gap:9px;margin-top:8px">${small}</div></body></html>`;
}

async function main() {
  const dir = resolve(process.argv[2] ?? join(ROOT, 'screenshots'));
  const out = resolve(process.argv[3] ?? join(ROOT, 'tools', '.captures', 'contact-sheet.png'));
  const files = (await readdir(dir)).filter((name) => /\.(jpe?g|png)$/i.test(name) && !name.startsWith('.')).sort();
  const images = await Promise.all(files.map(async (name) => {
    const bytes = await readFile(join(dir, name));
    return `data:image/${/png$/i.test(name) ? 'png' : 'jpeg'};base64,${bytes.toString('base64')}`;
  }));
  const profile = await mkdtemp(join(tmpdir(), 'tidelamp-sheet-'));
  const page = join(profile, 'sheet.html');
  await writeFile(page, sheetHtml(images));
  const { child, socketUrl } = await startChrome(9700 + Math.floor(Math.random() * 200), profile);
  try {
    const driver = await connect(socketUrl);
    await driver.send('Emulation.setDeviceMetricsOverride', { width: 768, height: 652, deviceScaleFactor: 1, mobile: false });
    await driver.open(`file:///${page.replace(/\\/g, '/')}`);
    await pause(300);
    const { data } = await driver.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 768, height: 652, scale: 1 } });
    await writeFile(out, Buffer.from(data, 'base64'));
    console.log(`${out}  (${files.join(', ')})`);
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
