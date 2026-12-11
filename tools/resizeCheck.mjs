// Open the game at several window sizes and check the stage: scaled to fit and centred (letterboxed), never
// below 1024x640 or above 1920x1200 in effect, and no scrollbars. Saves one capture per size.
// Usage: node tools/resizeCheck.mjs

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, pause, startChrome, startServer } from './captureScreenshots.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SIZES = [[1024, 640], [1280, 800], [1366, 768], [1440, 900], [1920, 1080], [1920, 1200], [2560, 1440]];

async function main() {
  const serverPort = 8700 + Math.floor(Math.random() * 200);
  const debugPort = 9900 + Math.floor(Math.random() * 90);
  const profile = await mkdtemp(join(tmpdir(), 'tidelamp-resize-'));
  const server = await startServer(serverPort);
  const { child: chrome, socketUrl } = await startChrome(debugPort, profile);
  let failures = 0;
  try {
    const driver = await connect(socketUrl);
    for (const [width, height] of SIZES) {
      await driver.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await driver.open(`http://127.0.0.1:${serverPort}/?seed=7&play`);
      await driver.waitUntil('document.fonts.status === "loaded" && window.tidelamp && window.tidelamp.view !== null');
      await pause(400);
      const box = await driver.evaluate(`(() => { const r = document.getElementById('stage').getBoundingClientRect();
        const d = document.documentElement;
        return { x: r.x, y: r.y, w: r.width, h: r.height, scrollW: d.scrollWidth, scrollH: d.scrollHeight, innerW: innerWidth, innerH: innerHeight }; })()`);
      const scale = box.w / 1280;
      const expected = Math.min(1.5, Math.max(0.8, Math.min(width / 1280, height / 800)));
      const centred = Math.abs(box.x - (width - box.w) / 2) < 1.5 && (box.h > height || Math.abs(box.y - (height - box.h) / 2) < 1.5);
      const noScroll = box.scrollW <= box.innerW && box.scrollH <= box.innerH;
      const fits = box.w <= width + 1 && box.h <= height + 1;
      const ok = Math.abs(scale - expected) < 0.01 && centred && noScroll && (fits || expected === 0.8);
      if (!ok) failures += 1;
      const { data } = await driver.send('Page.captureScreenshot', { format: 'png' });
      await writeFile(join(ROOT, 'tools', '.captures', `resize-${width}x${height}.png`), Buffer.from(data, 'base64'));
      console.log(`${width}x${height}: scale ${scale.toFixed(3)} (want ${expected.toFixed(3)}), stage at ${Math.round(box.x)},${Math.round(box.y)}, `
        + `${centred ? 'centred' : 'NOT centred'}, ${noScroll ? 'no scrollbars' : 'SCROLLS'}, ${fits ? 'fits' : 'larger than the window'} -> ${ok ? 'ok' : 'FAIL'}`);
    }
  } finally {
    chrome.kill();
    server.kill();
    await pause(300);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
  if (failures) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
