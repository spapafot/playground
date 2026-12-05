// Fidelity check: renders a saved console capture and the matching Playground page at the same
// viewport and writes both screenshots plus a side-by-side image, so a screen can be compared
// with the real console instead of being judged from smoke screenshots alone.
//
// Usage:
//   node scripts/fidelity/compare.mjs <capture.html> <Playground path or URL> [options]
//
// In Git Bash write the path without its leading slash (s3/buckets): Git Bash turns
// "/s3/buckets" into a Windows path before the script sees it.
//
// Options:
//   --out <dir>        Output directory (default: <os tmp>/playground-fidelity). Keep it outside
//                      the repository: capture screenshots show account data.
//   --name <label>     File name prefix (default: derived from the capture file name).
//   --width <px>       Viewport width (default 1440).
//   --height <px>      Viewport height (default 1000).
//   --full             Full-page screenshots instead of the viewport only.
//   --click <selector> Playwright selector to click on the Playground page before the screenshot,
//                      for example 'role=tab[name="Configuration"]'. Repeat for several clicks.
//   --wait <text>      Text to wait for on the Playground page before clicking or capturing.
//
// Needs the web dev server (5173) and the API for the Playground side. Set PLAYGROUND_WEB_URL
// for a dev server elsewhere, for example http://localhost:5174 in a git worktree. The capture
// side runs with JavaScript off and every network request blocked, so a capture never calls AWS.
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const SETTLE_MS = 800;
const STEP_TIMEOUT_MS = 20_000;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

function parseArguments(argv) {
  const options = { clicks: [], width: 1440, height: 1000, full: false };
  const positional = [];
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const next = () => {
      index += 1;
      if (index >= argv.length) throw new Error(`${argument} needs a value`);
      return argv[index];
    };
    if (argument === '--out') options.out = next();
    else if (argument === '--name') options.name = next();
    else if (argument === '--width') options.width = Number(next());
    else if (argument === '--height') options.height = Number(next());
    else if (argument === '--full') options.full = true;
    else if (argument === '--click') options.clicks.push(next());
    else if (argument === '--wait') options.wait = next();
    else positional.push(argument);
  }
  if (positional.length !== 2) {
    throw new Error('Usage: compare.mjs <capture.html> <Playground path or URL> [options]');
  }
  [options.capture, options.target] = positional;
  return options;
}

async function screenshotCapture(browser, options, file) {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
    javaScriptEnabled: false,
  });
  // SingleFile inlines styles and images; anything still remote must not reach AWS.
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('file:') || url.startsWith('data:')) return route.continue();
    return route.abort();
  });
  const page = await context.newPage();
  await page.goto(pathToFileURL(path.resolve(options.capture)).href, {
    waitUntil: 'load',
    timeout: 60_000,
  });
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: file, fullPage: options.full });
  await context.close();
}

async function openPlayground(page, url, options) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 });
    const body = await page.locator('body').innerText();
    if (!TRANSIENT_DEV_SERVER_ERROR.test(body)) break;
  }
  if (options.wait) {
    await page.getByText(options.wait).first().waitFor({ timeout: STEP_TIMEOUT_MS });
  }
  for (const selector of options.clicks) {
    await page.locator(selector).first().click({ timeout: STEP_TIMEOUT_MS });
    await page.waitForTimeout(SETTLE_MS);
  }
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(SETTLE_MS);
}

function playgroundUrl(target) {
  if (/^https?:/.test(target)) return target;
  // Git Bash rewrites an argument such as "/s3/buckets" into "C:/Program Files/Git/s3/buckets"
  if (/^[A-Za-z]:[\\/]/.test(target)) {
    throw new Error(
      `"${target}" looks like a path rewritten by Git Bash. Pass the Playground path without ` +
        'the leading slash (s3/buckets), a full URL, or set MSYS_NO_PATHCONV=1.',
    );
  }
  return `${BASE_URL}${target.startsWith('/') ? '' : '/'}${target}`;
}

async function screenshotPlayground(browser, options, file) {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
  });
  const page = await context.newPage();
  const url = playgroundUrl(options.target);
  console.log(`opening:      ${url}`);
  await openPlayground(page, url, options);
  await page.screenshot({ path: file, fullPage: options.full });
  await context.close();
}

async function writeSideBySide(browser, captureFile, localFile, outputFile, options) {
  const html = `<!doctype html><html><body style="margin:0;display:flex;gap:16px;
    background:#888;font:600 16px sans-serif;align-items:flex-start">
    <figure style="margin:0"><figcaption style="padding:6px;color:#fff">Console capture</figcaption>
    <img src="${pathToFileURL(captureFile).href}" style="display:block;width:${options.width}px"></figure>
    <figure style="margin:0"><figcaption style="padding:6px;color:#fff">Playground</figcaption>
    <img src="${pathToFileURL(localFile).href}" style="display:block;width:${options.width}px"></figure>
    </body></html>`;
  const htmlFile = outputFile.replace(/\.png$/, '.html');
  writeFileSync(htmlFile, html);
  const context = await browser.newContext({
    viewport: { width: options.width * 2 + 16, height: options.height + 40 },
  });
  const page = await context.newPage();
  await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'load' });
  await page.screenshot({ path: outputFile, fullPage: true });
  await context.close();
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const outputDirectory = path.resolve(
    options.out ?? path.join(os.tmpdir(), 'playground-fidelity'),
  );
  mkdirSync(outputDirectory, { recursive: true });
  const name = options.name ?? path.basename(options.capture, '.html');
  const captureFile = path.join(outputDirectory, `${name}-capture.png`);
  const localFile = path.join(outputDirectory, `${name}-playground.png`);
  const sideBySideFile = path.join(outputDirectory, `${name}-side-by-side.png`);

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    await screenshotCapture(browser, options, captureFile);
    await screenshotPlayground(browser, options, localFile);
    await writeSideBySide(browser, captureFile, localFile, sideBySideFile, options);
  } finally {
    await browser.close();
  }
  console.log(`capture:      ${captureFile}`);
  console.log(`playground:   ${localFile}`);
  console.log(`side by side: ${sideBySideFile}`);
}

main().catch((error) => {
  console.error(`[fidelity] ${error.message}`);
  process.exitCode = 1;
});
