// xmlium-2026 — drivers. Each driver implements execute(step, args).
// The interface is the ARM seam: the SAME scenario can run against multiple
// independent driver implementations and results compared (xmlium's
// "testing as independent verification" idea, 2016 -> 2026).

import { githubDriver } from './driver-github.mjs';

// ---- Mock driver: fully in-memory, zero dependencies, used by the test
// suite to prove the interpreter pipeline end-to-end.
export function mockDriver() {
  const pages = new Map();
  let nextId = 1;
  return {
    name: 'mock',
    async execute(step, args) {
      switch (step) {
        case 'open': {
          const id = String(nextId++);
          pages.set(id, { url: args.url, title: null, storage: new Map() });
          return id;
        }
        case 'set_title':
          pages.get(args.page).title = args.title;
          return true;
        case 'check_title': {
          const p = pages.get(args.page);
          if (!p) throw new Error(`no page ${args.page}`);
          if (p.title !== args.expect) throw new Error(`title mismatch: expected "${args.expect}", got "${p.title}"`);
          return true;
        }
        case 'store': {
          const p = pages.get(args.page);
          p.storage.set(args.key, args.value);
          return true;
        }
        case 'recall': {
          const p = pages.get(args.page);
          const v = p.storage.get(args.key);
          if (v === undefined) throw new Error(`no value for key "${args.key}"`);
          return v;
        }
        case 'echo':
          return args.value;
        case 'fail':
          throw new Error(args.message ?? 'deliberate failure');
        default:
          throw new Error(`mock driver: unknown step "${step}"`);
      }
    },
  };
}

// ---- HTTP API driver: steps map to fetch() calls. Requires network access.
// Steps: http_get {url, expect_status}, http_post {url, body(json string), expect_status}
export function httpDriver(fetchImpl = fetch) {
  return {
    name: 'http',
    async execute(step, args) {
      let res;
      switch (step) {
        case 'http_get':
          res = await fetchImpl(args.url);
          break;
        case 'http_post':
          res = await fetchImpl(args.url, { method: 'POST', body: args.body, headers: { 'content-type': 'application/json' } });
          break;
        default:
          throw new Error(`http driver: unknown step "${step}"`);
      }
      if (args.expect_status && res.status !== args.expect_status) {
        throw new Error(`HTTP ${res.status} (expected ${args.expect_status}) from ${args.url}`);
      }
      return res.status;
    },
  };
}

// ---- Playwright driver (browser automation). Requires `npm i playwright`
// and a browser install; declared but intentionally NOT bundled so the core
// stays zero-dependency. Step names mirror Playwright's API surface.
export async function playwrightDriver(browserType = 'chromium') {
  const { chromium, firefox, webkit } = await import('playwright');
  const browsers = { chromium, firefox, webkit };
  const browser = await browsers[browserType].launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  return {
    name: `playwright/${browserType}`,
    async execute(step, args) {
      switch (step) {
        case 'goto': return page.goto(args.url);
        case 'click': return page.click(args.selector);
        case 'fill': return page.fill(args.selector, args.value);
        case 'expect_text': {
          const text = await page.textContent(args.selector);
          if (!text?.includes(args.expect)) throw new Error(`text mismatch: expected "${args.expect}" in "${text?.trim()}"`);
          return true;
        }
        case 'screenshot': return page.screenshot({ path: args.path });
        default:
          throw new Error(`playwright driver: unknown step "${step}"`);
      }
    },
    async close() {
      await context.close();
      await browser.close();
    },
  };
}

const REGISTRY = { mock: mockDriver, http: () => httpDriver(), github: () => githubDriver() };

export async function getDriver(name) {
  if (name === 'playwright') throw new Error('playwright driver requires an explicit browserType; use playwrightDriver()');
  const f = REGISTRY[name];
  if (!f) throw new Error(`unknown driver "${name}"`);
  return f();
}
