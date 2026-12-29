import { openBrowser } from '../video/node_modules/@remotion/renderer/dist/index.js';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://jeemetry.gautampura.workers.dev';
const ARTIFACTS = 'C:/Users/jaina/.gemini/antigravity/brain/d4bee848-9e67-4cd3-a211-e28bcb3e0cca';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await openBrowser('chrome-headless-shell', {
  chromiumOptions: { headless: true },
});

const pageErrors = [];
const consoleErrors = [];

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

  page.on('pageerror', (err) => pageErrors.push(String(err.message || err)));
  page.on('console', (msg) => {
    if (msg.type?.() === 'error') {
      consoleErrors.push(msg.text?.() || 'console error');
    }
  });

  const cdp = page._client();

  const evalJs = async (expression) => {
    const res = await cdp.send('Runtime.evaluate', {
      expression: `(async () => { ${expression} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    const payload = res?.value ?? res;
    if (payload?.exceptionDetails) {
      throw new Error(payload.exceptionDetails.text || JSON.stringify(payload.exceptionDetails));
    }
    return payload?.result?.value;
  };

  const waitForJs = async (conditionExpr, timeoutMs = 10000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await evalJs(`return Boolean(${conditionExpr});`);
      if (ok) return true;
      await sleep(250);
    }
    return false;
  };

  const snap = async (filename) => {
    await sleep(400);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const out = join(ARTIFACTS, filename);
    writeFileSync(out, Buffer.from(shot.value.data, 'base64'));
    console.log('Saved screenshot:', filename);
  };

  const gotoUrl = async (url, width = 1440, height = 900) => {
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    await page.goto({ url, waitUntil: 'networkidle2', timeout: 30000 }).catch((e) => {
      console.error('goto warning for', url, e?.message || e);
    });
    await sleep(1000);
  };

  // 1. Landing Page
  await gotoUrl(`${BASE}/`, 1440, 900);
  const landingMetrics = await evalJs(`
    return {
      url: location.href,
      title: document.title,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  `);
  console.log('Landing:', JSON.stringify(landingMetrics));
  await snap('after_landing.png');

  // 2. Auth Page -> Register new QA student
  await gotoUrl(`${BASE}/register`, 1440, 900);
  await waitForJs(`document.querySelector('#auth-name')`);
  await snap('after_auth.png');

  await evalJs(`
    const setInput = (sel, val) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error('Missing input ' + sel);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    setInput('#auth-name', 'Aarav Sharma');
    setInput('#auth-email', 'aarav.qa@jeemetry.test');
    setInput('#auth-password', 'TestPass@2027');
    document.querySelector('form button[type="submit"]')?.click();
  `);
  await waitForJs(`Array.from(document.querySelectorAll('button')).some((b) => b.textContent?.includes('Save & Continue'))`);

  // 3. Complete 7-step Onboarding
  for (let s = 1; s <= 7; s++) {
    const clicked = await evalJs(`
      const buttons = Array.from(document.querySelectorAll('button'));
      const target = buttons.find((b) =>
        b.textContent?.includes('Save & Continue') || b.textContent?.includes('Complete Setup')
      );
      if (!target) return 'NONE';
      target.click();
      return target.textContent.trim();
    `);
    console.log('Onboarding step', s, '->', clicked);
    await sleep(450);
  }
  await waitForJs(`document.querySelectorAll('a[href^="/chapters?subject="]').length === 3`, 12000);
  await waitForJs(`(() => { const img = document.querySelector('aside[aria-label="Sponsored advertisement"] img'); return img && img.complete && img.naturalWidth > 0; })()`, 8000);

  // 4. Verify Dashboard Desktop Metrics
  const dashMetrics = await evalJs(`
    const links = Array.from(document.querySelectorAll('.sidebar-link'));
    const blueUnderlined = links.filter((a) => {
      const s = getComputedStyle(a);
      return s.textDecorationLine === 'underline' || s.color === 'rgb(0, 0, 238)';
    });
    const secBtns = Array.from(document.querySelectorAll('.clay-btn-secondary'));
    const lightBtns = secBtns.filter((b) => getComputedStyle(b).backgroundColor === 'rgb(255, 255, 255)' || getComputedStyle(b).backgroundColor === 'rgb(239, 239, 239)');
    const adImg = document.querySelector('aside[aria-label="Sponsored advertisement"] img');
    const adImgRect = adImg ? adImg.getBoundingClientRect() : null;
    const adCard = adImg ? adImg.closest('aside') : null;
    const adCardRect = adCard ? adCard.getBoundingClientRect() : null;
    const adImgRatioPct = (adImgRect && adCardRect && adCardRect.width > 0 && adCardRect.height > 0)
      ? Math.round(((adImgRect.width * adImgRect.height) / (adCardRect.width * adCardRect.height)) * 100)
      : 0;
    const longAd = document.querySelector('.dashboard-ad-slot');
    const longAdImg = longAd ? longAd.querySelector('img') : null;
    const longAdRect = longAd ? longAd.getBoundingClientRect() : null;
    const longAdImgRect = longAdImg ? longAdImg.getBoundingClientRect() : null;
    const longAdImgRatioPct = (longAdImgRect && longAdRect && longAdRect.width > 0 && longAdRect.height > 0)
      ? Math.round(((longAdImgRect.width * longAdImgRect.height) / (longAdRect.width * longAdRect.height)) * 100)
      : 0;
    const cards = Array.from(document.querySelectorAll('.clay-card'));
    const lightCards = cards.filter((c) => {
      const bg = getComputedStyle(c).backgroundColor;
      return bg === 'rgb(255, 255, 255)' || bg === 'rgb(246, 248, 252)' || bg === 'rgb(247, 247, 246)';
    }).length;
    return {
      url: location.href,
      dataTheme: document.documentElement.getAttribute('data-theme'),
      bodyBg: getComputedStyle(document.body).backgroundColor,
      cardBg: cards[0] ? getComputedStyle(cards[0]).backgroundColor : null,
      secBtnBg: secBtns[0] ? getComputedStyle(secBtns[0]).backgroundColor : null,
      h1: document.querySelector('h1')?.textContent?.trim(),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      sidebarLinkCount: links.length,
      blueUnderlinedCount: blueUnderlined.length,
      lightCards,
      lightButtons: lightBtns.length,
      adLoaded: adImg ? (adImg.complete && adImg.naturalWidth > 0) : false,
      adSrc: adImg?.getAttribute('src'),
      adImgRatioPct,
      longAdImgRatioPct,
      subjectTexts: Array.from(document.querySelectorAll('a[href^="/chapters?subject="]')).map((el) => el.textContent?.trim()),
    };
  `);
  console.log('Dashboard Desktop:', JSON.stringify(dashMetrics, null, 2));
  await snap('after_dashboard.png');

  // 5. Chapters Library Desktop
  await evalJs(`document.querySelector('a.sidebar-link[href="/chapters"]')?.click();`);
  await waitForJs(`document.querySelectorAll('a[href^="/syllabus/chapter/"]').length === 52`, 12000);
  const chaptersMetrics = await evalJs(`
    return {
      url: location.href,
      h1: document.querySelector('h1')?.textContent?.trim(),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      chapterCards: document.querySelectorAll('a[href^="/syllabus/chapter/"]').length,
    };
  `);
  console.log('Chapters Desktop:', JSON.stringify(chaptersMetrics));
  await snap('after_chapters.png');

  // 6. Study Plan Desktop
  await evalJs(`document.querySelector('a.sidebar-link[href="/study-plan"]')?.click();`);
  await waitForJs(`Array.from(document.querySelectorAll('button')).some((b) => b.textContent?.includes('Generate'))`, 10000);
  await snap('after_study_plan.png');

  // 7. Sign-out & Re-login persistence check
  await evalJs(`document.querySelector('a.sidebar-link[href="/profile"]')?.click();`);
  const hasLogout = await waitForJs(`Array.from(document.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Logout')`, 10000);
  if (hasLogout) {
    await evalJs(`
      const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Logout');
      btn?.click();
    `);
    await waitForJs(`document.querySelector('a[href="/login"]')`, 8000);
    await evalJs(`document.querySelector('a[href="/login"]')?.click();`);
    await waitForJs(`document.querySelector('#auth-email')`, 8000);
    await evalJs(`
      const setInput = (sel, val) => {
        const el = document.querySelector(sel);
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      setInput('#auth-email', 'aarav.qa@jeemetry.test');
      setInput('#auth-password', 'TestPass@2027');
      document.querySelector('form button[type="submit"]')?.click();
    `);
    await waitForJs(`document.querySelectorAll('a[href^="/chapters?subject="]').length === 3`, 10000);
    const persisted = await evalJs(`return { url: location.href, h1: document.querySelector('h1')?.textContent?.trim() };`);
    console.log('Re-login preserved session:', JSON.stringify(persisted));
  }

  // 8. Mobile Viewport Checks (390x844)
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await evalJs(`document.querySelector('a[href="/dashboard"]')?.click();`);
  await waitForJs(`document.querySelectorAll('a[href^="/chapters?subject="]').length === 3`, 8000);
  await waitForJs(`document.querySelector('.dashboard-ad-slot')`, 8000);
  const mobileDash = await evalJs(`
    const adEl = document.querySelector('.dashboard-ad-slot');
    adEl?.scrollIntoView({ block: 'center' });
    return {
      url: location.href,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      bottomNavVisible: Boolean(document.querySelector('.mobile-bottom-nav')),
      mobileBarVisible: Boolean(document.querySelector('.mobile-top-bar')),
      mobileAdTop: adEl ? Math.round(adEl.getBoundingClientRect().top) : null,
      mobileAdHeight: adEl ? Math.round(adEl.getBoundingClientRect().height) : null,
    };
  `);
  console.log('Mobile Dashboard:', JSON.stringify(mobileDash));
  await snap('after_mobile_dashboard.png');
  await evalJs(`
    const dismissBtn = document.querySelector('.dashboard-ad-slot button[aria-label="Dismiss advertisement"]');
    dismissBtn?.click();
  `);
  await sleep(300);
  const afterDismiss = await evalJs(`return { adRemoved: !document.querySelector('.dashboard-ad-slot') };`);
  console.log('Mobile Ad Dismiss:', JSON.stringify(afterDismiss));

  await evalJs(`
    document.querySelector('.mobile-bottom-nav a[href="/subjects"]')?.click();
  `);
  await sleep(600);
  await evalJs(`history.pushState({}, '', '/chapters'); window.dispatchEvent(new PopStateEvent('popstate'));`);
  await waitForJs(`document.querySelectorAll('a[href^="/syllabus/chapter/"]').length === 52`, 8000);
  const mobileChapters = await evalJs(`
    return {
      url: location.href,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      chapterCards: document.querySelectorAll('a[href^="/syllabus/chapter/"]').length,
    };
  `);
  console.log('Mobile Chapters:', JSON.stringify(mobileChapters));
  await snap('after_mobile_chapters.png');

  console.log('PageErrors:', pageErrors.length, pageErrors);
  console.log('ConsoleErrors:', consoleErrors.length, consoleErrors);
} finally {
  await browser.close({ silent: true });
}
