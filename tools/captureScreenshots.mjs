// Drive the real game in headless Chrome over the DevTools protocol and save screenshots at 1280x800, device
// scale 1. Inputs are real mouse and key events sent to the page. Usage:
//   node tools/captureScreenshots.mjs                      the four judge shots into screenshots/
//   node tools/captureScreenshots.mjs --url "/?gallery" --out some.png   one ad-hoc capture
//   node tools/captureScreenshots.mjs --gpu --query quality=ultra    the judge shots on the graphics card at ultra
// Starts its own static server on a free port and its own throwaway Chrome profile.

import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scenes } from './shotScenes.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CHROME_PATHS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const WIDTH = 1280;
const HEIGHT = 800;
const MAX_BYTES = 256 * 1024;

/** A minimal DevTools protocol client over one page target. */
export class PageDriver {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = [];
    socket.addEventListener('message', (message) => {
      const data = JSON.parse(message.data);
      if (data.id && this.pending.has(data.id)) {
        const { resolveCall, rejectCall } = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) rejectCall(new Error(`${data.error.message}`));
        else resolveCall(data.result);
      } else if (data.method) {
        for (const listener of this.listeners) listener(data);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolveCall, rejectCall) => this.pending.set(id, { resolveCall, rejectCall }));
  }

  waitFor(method, timeout = 10000) {
    return new Promise((resolveWait, rejectWait) => {
      const timer = setTimeout(() => rejectWait(new Error(`timeout waiting for ${method}`)), timeout);
      const listener = (data) => {
        if (data.method !== method) return;
        clearTimeout(timer);
        this.listeners.splice(this.listeners.indexOf(listener), 1);
        resolveWait(data.params);
      };
      this.listeners.push(listener);
    });
  }

  async open(url) {
    const loaded = this.waitFor('Page.loadEventFired');
    await this.send('Page.navigate', { url });
    await loaded;
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(`page error: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
    return result.result.value;
  }

  async waitUntil(expression, timeout = 10000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (await this.evaluate(expression)) return;
      await pause(50);
    }
    throw new Error(`timeout waiting until ${expression}`);
  }

  async move(x, y, steps = 6) {
    const from = this.pointer ?? { x, y };
    for (let step = 1; step <= steps; step += 1) {
      const px = from.x + ((x - from.x) * step) / steps;
      const py = from.y + ((y - from.y) * step) / steps;
      await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, button: 'none' });
    }
    this.pointer = { x, y };
  }

  async click(x, y) {
    await this.move(x, y);
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }

  async key(key, code = key, keyCode = key.toUpperCase().charCodeAt(0)) {
    const text = key.length === 1 ? key : undefined;
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, text });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
  }

  /** Centre of the first element matching a selector, in stage pixels. */
  async centreOf(selector) {
    const box = await this.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!box) throw new Error(`no element ${selector}`);
    return box;
  }

  /**
   * Save the page as it is now. The frame is grabbed once, losslessly; a JPEG is then encoded from that same frame
   * at falling quality until it fits, so a number or a splash in the air is never lost to a second, later grab.
   */
  async shoot(file) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: 1 } });
    if (file.endsWith('.png')) {
      const bytes = Buffer.from(data, 'base64');
      await writeFile(file, bytes);
      return { bytes: bytes.length, quality: null };
    }
    const encoded = await this.evaluate(`(async () => {
      const png = Uint8Array.from(atob(${JSON.stringify(data)}), (char) => char.charCodeAt(0));
      const frame = await createImageBitmap(new Blob([png], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(frame.width, frame.height);
      canvas.getContext('2d').drawImage(frame, 0, 0);
      let quality = 90;
      let blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: quality / 100 });
      while (blob.size > ${MAX_BYTES} && quality > 40) {
        quality -= 5;
        blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: quality / 100 });
      }
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let text = '';
      for (let start = 0; start < bytes.length; start += 0x8000) text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
      return { base64: btoa(text), quality };
    })()`);
    const bytes = Buffer.from(encoded.base64, 'base64');
    await writeFile(file, bytes);
    return { bytes: bytes.length, quality: encoded.quality };
  }
}

/** Wait `ms` milliseconds. */
export function pause(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

/** Start a static server for game/ on a port. */
export async function startServer(port) {
  const child = spawn(process.execPath, [join(ROOT, 'tools', 'serveGame.mjs')], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((done) => child.stdout.once('data', done));
  return child;
}

/** Start headless Chrome with a throwaway profile; resolves with the page target's socket URL. */
export async function startChrome(port, profile) {
  const chrome = CHROME_PATHS.find((path) => existsSync(path));
  if (!chrome) throw new Error('Chrome not found: set CHROME_PATH');
  // With --gpu on the command line (or TIDELAMP_GPU=1) the headless page renders WebGL on the real graphics card.
  const gpu = process.argv.includes('--gpu') || process.env.TIDELAMP_GPU === '1' ? ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] : [];
  const child = spawn(chrome, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${WIDTH},${HEIGHT}`,
    '--hide-scrollbars', '--force-device-scale-factor=1', '--no-first-run', '--no-default-browser-check', '--mute-audio', ...gpu, 'about:blank',
  ], { stdio: 'ignore' });
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = targets.find((target) => target.type === 'page');
      if (page) return { child, socketUrl: page.webSocketDebuggerUrl };
    } catch { /* not up yet */ }
    await pause(100);
  }
  throw new Error('Chrome did not start');
}

/** Connect a PageDriver to a page target at 1280x800, scale 1. */
export async function connect(socketUrl) {
  const socket = new WebSocket(socketUrl);
  await new Promise((done, fail) => { socket.addEventListener('open', done); socket.addEventListener('error', fail); });
  const driver = new PageDriver(socket);
  await driver.send('Page.enable');
  await driver.send('Runtime.enable');
  await driver.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  return driver;
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : null; };
  const serverPort = 8100 + Math.floor(Math.random() * 400);
  const debugPort = 9300 + Math.floor(Math.random() * 400);
  const profile = await mkdtemp(join(tmpdir(), 'tidelamp-chrome-'));
  const server = await startServer(serverPort);
  const { child: chrome, socketUrl } = await startChrome(debugPort, profile);
  const base = `http://127.0.0.1:${serverPort}`;
  try {
    const driver = await connect(socketUrl);
    const url = option('--url');
    if (url) {
      await driver.open(`${base}${url}`);
      await driver.waitUntil('document.fonts.status === "loaded" && document.querySelector("#stage").children.length > 0');
      await pause(Number(option('--wait') ?? 400));
      const out = resolve(option('--out') ?? join(ROOT, 'tools', '.captures', 'capture.png'));
      const result = await driver.shoot(out);
      console.log(`${out}  ${result.bytes} bytes`);
    } else {
      const only = option('--only');
      const extra = option('--query');
      await mkdir(join(ROOT, option('--dir') ?? 'screenshots'), { recursive: true });
      for (const scene of scenes) {
        if (only && !scene.file.startsWith(only)) continue;
        await driver.open(`${base}${scene.url}${extra ? `${scene.url.includes('?') ? '&' : '?'}${extra}` : ''}`);
        await driver.waitUntil('document.fonts.status === "loaded" && document.querySelector("#stage").children.length > 0');
        await scene.play(driver);
        const out = join(ROOT, option('--dir') ?? 'screenshots', scene.file);
        const result = await driver.shoot(out);
        console.log(`${scene.file}: ${result.bytes} bytes at quality ${result.quality}`);
      }
    }
  } finally {
    chrome.kill();
    server.kill();
    await pause(300);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
