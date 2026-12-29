import { openBrowser } from '../video/node_modules/@remotion/renderer/dist/index.js';
import { mkdirSync, writeFileSync } from 'node:fs';

const targetUrl = process.argv[2];
const outFile = process.argv[3];
const w = Number(process.argv[4] || 1280);
const h = Number(process.argv[5] || 800);

mkdirSync('frontend/public/assets', { recursive: true });

const browser = await openBrowser('chrome-headless-shell', {
  chromiumOptions: { headless: true },
});
try {
  const ctx = browser.browserContexts()[0];
  const page = await browser.newPage({
    context: ctx,
    logLevel: 'error',
    indent: false,
    pageIndex: 0,
    onBrowserLog: null,
    onLog: () => {},
  });
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto({ url: targetUrl, waitUntil: 'networkidle2', timeout: 25000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 2000));
  const cdp = page._client();
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(outFile, Buffer.from(shot.value.data, 'base64'));
  console.log('Captured:', outFile, 'PageErrors:', errors.length);
} finally {
  await browser.close({ silent: true });
}
