/// <reference types="vitest/config" />
// Explicit import rather than the Node global: eslint.config.js gives
// every file browser globals only, and this config is the one file in
// src reach that legitimately runs in Node.
import process from 'node:process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { playwright } from '@vitest/browser-playwright';
import { workbox } from './pwa.workbox.js';
import { appShell, siteRoutes } from './appShell.js';
import { reference } from './reference/plugin.mjs';

// The deployment's routing table: the dev server and `vite preview`
// route by it too, so `/` is the landing page there as in production.
const VERCEL = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));

// One browser project per viewport, from one helper, so the two lanes
// cannot drift apart in anything but the viewport they run at.
//
// The optimizer that matters here is the browser project's own -- a
// root-level optimizeDeps does not reach it, which was verified the hard
// way.
//
// `react-dom/client` is reached only from inside vitest-browser-react,
// so the initial scan of the test files never sees it and it was
// bundled AFTER the run had begun:
//
//     [optimizer] scanning dependencies...
//     dependency optimized: react-dom/client
//     optimized dependencies changed. reloading
//
// That reload re-evaluates a module graph that is already live, which
// leaves two copies of React in the page -- `Invalid hook call` and
// `Cannot read properties of null (reading 'useState')` out of tests
// that do nothing unusual. Which file loses varies between runs.
//
// It only ever bit a COLD cache, so it was invisible locally after the
// first run and permanent in CI, where every run is cold.
//
// `tesseract.js` is the same failure from the other end: no test imports
// it, and nothing in any test's graph reaches it -- it is behind
// `await import('tesseract.js')` in src/lib/ocr.js, which only the
// analyzer's on-device OCR ever runs. But the scanner does not crawl the
// test files alone: it walks the app's own entry too (that is why every
// run logs a `virtual:pwa-register` pre-transform error from main.jsx),
// and from there App.jsx reaches ImageInput and the dynamic import. So
// the optimizer finds it on a cold cache at whatever moment the crawl
// gets there -- mid-run -- and the reload lands on whichever file is
// importing at the time:
//
//     dependency optimized: tesseract.js
//     optimized dependencies changed. reloading
//     Failed to fetch dynamically imported module: .../src/LangContext.jsx
//
// The victim moves around (CI lost PracticeScreen.phone and GateCard.phone
// in one run, this machine lost PracticeScreen.phone alone in another),
// which is what a race looks like. Naming it here is what vitest's own
// message asks for and costs one pre-bundle of a dep the tests never call.
const BROWSER_OPTIMIZE = {
  include: [
    'react',
    'react-dom',
    'react-dom/client',
    'react/jsx-dev-runtime',
    'vitest-browser-react',
    'tesseract.js',
    // Settings › Correspondance's Anki reader (plan 243), behind `await import()` in
    // components/settings/TransferPage.jsx: the same cold-cache race.
    'sql.js',
    'fzstd',
    'fflate',
  ],
};

// vite-plugin-pwa is off outside a production web build, so the module
// main.jsx imports from it resolves to nothing under vitest. No test ever
// loads main.jsx -- but every lane's Vite server has this folder as its
// root, reaches index.html, and warms up the one <script> it carries,
// which is main.jsx. That warm-up logged a "Failed to resolve import"
// pre-transform error each time: 448 of them in a CI run, every one about
// a line no test runs.
//
// It goes on the PROJECT rather than the config root, for the same reason
// optimizeDeps does above: a root-level `resolve.alias` does not reach
// these servers (tried, and the errors kept coming).
const PWA_REGISTER_ALIAS = {
  'virtual:pwa-register': fileURLToPath(new URL('./pwa.register-stub.js', import.meta.url)),
};

// Before every file: the device's own language, no choice saved. A lane's
// files share one origin, and an English one that kept its choice turned
// whichever French file ran next English (src/testing/laneSetup.js).
const LANE_SETUP = fileURLToPath(new URL('./src/testing/laneSetup.js', import.meta.url));

function browserProject(name, include, viewport, contextOptions) {
  return {
    optimizeDeps: BROWSER_OPTIMIZE,
    resolve: { alias: PWA_REGISTER_ALIAS },
    test: {
      name,
      globals: false,
      include,
      setupFiles: [LANE_SETUP],
      browser: {
        enabled: true,
        headless: true,
        // A French device. The app follows navigator.language on a first
        // launch (lib/locale.js), and headless chromium reports en-US;
        // every browser test was written against the French default the
        // app had before that rule and pins French copy, so the lane
        // runs as the phone those tests describe. A test that wants
        // English switches the language, as a learner would.
        provider: playwright({ contextOptions: { locale: 'fr-FR', ...contextOptions } }),
        instances: [{ browser: 'chromium', ...(viewport ? { viewport } : {}) }],
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  // The one knob the native shell has, refused everywhere else (ADR
  // 0008). loadEnv merges process.env.VITE_* over the .env files —
  // exactly the path a Vercel dashboard variable takes, and how a
  // leftover one out-prioritised the tracked .env.production on
  // 2026-09-01. `mode !== 'native'` rather than `=== 'production'`: a
  // dev server carrying it would be just as wrong (dev is same-origin
  // through the proxy below), and vitest's mode `test` never sets it.
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (mode !== 'native' && env.VITE_API_ORIGIN) {
    throw new Error(
      `VITE_API_ORIGIN=${env.VITE_API_ORIGIN} is set in mode "${mode}". The web build is ` +
      'same-origin by design (src/lib/origin.js, docs/adr/0008); the variable belongs to ' +
      '.env.native alone. Remove it from the environment and from the Vercel dashboard.',
    );
  }

  return {
  plugins: [
    react(),
    // The web build writes the app's document as app.html, so `/` can be
    // the landing page (plan 167): see appShell.js.
    appShell(mode),
    siteRoutes(VERCEL),
    // The public reference (plan 365): its pages are written beside the
    // app, and drawn on request by the dev server.
    reference(mode),
    // ── 駅舎 — the installable app (plan 065) ──
    // The web build only: the native shell's WebView (custom scheme on
    // iOS) has no service worker and its assets ARE the bundle, and a
    // dev server serving yesterday's cache is a debugging trap, so the
    // plugin is off everywhere but a production web build. `prompt`,
    // not autoUpdate: autoUpdate's registration reloads the page the
    // moment a new worker takes control, and a reload behind their back
    // mid-exam would race the exam draft. The worker itself no longer
    // waits to be let in — it cannot, see pwa.workbox.js — so what
    // 'prompt' still buys is that the RELOAD is the learner's, offered
    // by the ダイヤ改正 note (components/ui/UpdateToast.jsx).
    VitePWA({
      disable: mode !== 'production',
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: '/',
        // The store name, matching capacitor.config.json's appName and
        // the brdAppName locale key. Latin here on purpose: this is the
        // label the OS prints under the icon and the string a learner
        // searches for — the 辻 glyph is the masthead, and it is what
        // the icon itself carries (brand/icon.svg, the mark: plan 158).
        name: 'Tsuji — Apprendre le japonais',
        short_name: 'Tsuji',
        lang: 'fr',
        // The landing page's own (landing/strings.mjs), as an install
        // sheet or a store listing prints it.
        description: 'L’application pour apprendre le japonais un peu chaque jour\u00a0: kana, vocabulaire, kanji et grammaire revus au bon moment, dictées et examens blancs du JLPT.',
        // `/` is the landing page (plan 167); the app opens at /app,
        // which routes as `/` did. `id` stays '/', the identity every
        // install already carries, so no install is taken for another app.
        start_url: '/app',
        scope: '/',
        display: 'standalone',
        theme_color: '#0a0c1b',       // the head's own, dark (domain/skin.js)
        background_color: '#17151a',  // --bg-main, dark
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: '本日 — Aujourd’hui', short_name: '本日', url: '/today' },
          { name: 'かな — Kana', short_name: 'かな', url: '/kana' },
        ],
      },
      // What the worker may serve, and how it hands over: pwa.workbox.js,
      // which is where the 2026-09-09 black page is written up.
      workbox,
    }),
  ],
  // The Noto slices are tiny and would be base64-inlined into the CSS
  // bundle under Vite's default 4 KB threshold — the opposite of the
  // on-demand loading the unicode-range split exists for.
  build: {
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
  },
  server: {
    // Vite does not read PORT on its own, and 5173 is only a default:
    // when two Claude Code sessions share this folder, the preview
    // system assigns a free port through the PORT env (autoPort in
    // .claude/launch.json) so the second session's dev server can
    // start at all. A CLI --port flag still wins over this (the
    // frontend-sounds launch entry passes one), and a plain
    // `npm run dev` with no PORT set lands on 5173 exactly as before.
    port: Number(process.env.PORT) || 5173,
    // Same three path families vercel.json proxies in production —
    // the app is same-origin everywhere, and dev mirrors prod.
    proxy: {
      '/api': 'http://localhost:8000',
      '/kanjivg': 'http://localhost:8000',
      '/exam-audio': 'http://localhost:8000'
    }
  },
  test: {
    // Two lanes on purpose. The node lane is what api.test.js has
    // always run in and must keep running in; the browser lane exists
    // for anything that needs a real DOM — focus management, heading
    // structure, computed styles under a media feature. A single
    // merged environment would make one of the two lie.
    //
    // Routing: a file named `*.browser.test.jsx` runs in the browser
    // lane (chromium via Playwright); everything else runs in the
    // node lane.
    projects: [
      {
        resolve: { alias: PWA_REGISTER_ALIAS },
        test: {
          name: 'node',
          environment: 'node',
          globals: false,
          include: ['src/**/*.test.{js,jsx}'],
          exclude: [
            'src/**/*.browser.test.{js,jsx}',
            'src/**/*.phone.test.{js,jsx}',
            'src/**/*.tablet.test.{js,jsx}',
            'src/**/*.touch.test.{js,jsx}',
            'src/**/*.desktop.test.{js,jsx}',
            'src/**/*.wide.test.{js,jsx}',
            'src/**/*.short.test.{js,jsx}',
          ],
        },
      },
      browserProject('browser', ['src/**/*.browser.test.{js,jsx}']),
      // The phone lane. The browser lane above sets no viewport of its
      // own and deliberately asserts no LAYOUT (see
      // AnalyzerScreen.responsive.browser.test.jsx) -- worth knowing
      // that "no viewport" is NOT chromium's 1280 there: tests run in
      // the runner's iframe, which measures 414px wide, so every
      // max-width rule in the sheet is already on. A file that needs a
      // width has to say so. A file named `*.phone.test.jsx` runs in
      // this lane instead, at 390×844 from the first paint, so a rule
      // under a max-width query can be read back with getComputedStyle
      // and a screen can be checked for horizontal overflow.
      // Config-level, not page.viewport() mid-test: a CDP metrics
      // change does not fire matchMedia's `change`
      // (useMediaQuery.browser.test.jsx), so a page that STARTS at
      // 390px is the only honest setup.
      browserProject('phone', ['src/**/*.phone.test.{js,jsx}'], { width: 390, height: 844 }),
      // The tablet lane, 768×1024: a tablet held upright, and the last
      // width the phone stylesheet answers for (`width <= 768px`). It
      // exists because the band between --card-w and that ceiling is
      // where a rule can be right on both lanes and wrong in between —
      // the card stops growing at 640 and centres, the screen keeps
      // going, and anything that spans the stage instead of the card
      // parts company with it (the docked foot did, by 43px a side).
      // Same reason the phone lane starts at its own width rather than
      // resizing mid-test.
      browserProject('tablet', ['src/**/*.tablet.test.{js,jsx}'], { width: 768, height: 1024 }),
      // The touch lane, 390x667. The three lanes above are all a
      // POINTER: none of them passes `hasTouch`, so chromium reports
      // `pointer: fine` and `hover: hover` in every one -- the phone
      // lane is a narrow desktop window, not a phone, which is exactly
      // why a rule that only misbehaves under a thumb could ship. This
      // lane is the thumb: `hasTouch` flips `pointer` to coarse and
      // `hover` to none, so `@media (pointer: fine)` is off, which is
      // what a real handset does. 667px is the short end of it -- an
      // iPhone SE with nothing above the page -- and the height the
      // boarding's own short-screen step answers for (index.css,
      // "a short screen closes the rows before it scrolls").
      browserProject('touch', ['src/**/*.touch.test.{js,jsx}'], { width: 390, height: 667 }, { hasTouch: true }),
      // The desk lanes (plan 113). At 1100px and up the app draws its
      // second chrome -- the rail down the left edge instead of the HUD
      // and the tab bar (hooks/useDesk.js) -- and no lane above ever
      // reaches it: the widest is the tablet's 768. Two widths, for the
      // same reason the tablet lane exists: `desktop` is the desk at its
      // tightest, 1100 less the rail, where two plates must still sit
      // side by side and a French label is likeliest to overflow;
      // `wide` is a laptop's 1440, where the screen column stops at
      // --board-w and centres in what the rail leaves. Both from the
      // first paint, like the phone lane, because a CDP resize does not
      // fire matchMedia's `change` and the desk is a matchMedia answer.
      browserProject('desktop', ['src/**/*.desktop.test.{js,jsx}'], { width: 1100, height: 800 }),
      browserProject('wide', ['src/**/*.wide.test.{js,jsx}'], { width: 1440, height: 900 }),
      // The short desk (plan 169). The two desk lanes are 800 and 900
      // tall, and a laptop's window is not: 1366×768 or 1280×720 less
      // the browser's tabs and address bar is 600-660px, which is
      // where a run's card was crushed under its choices, the rail hid
      // its last gates and first contact cut its answers. 1280×600 is
      // the worst of the common ones -- the desk's width with room for
      // three plates, the height of a 720p panel -- and the rules it
      // checks are the 机 section's DESK_SHORT_QUERY block.
      browserProject('short', ['src/**/*.short.test.{js,jsx}'], { width: 1280, height: 600 }),
    ],
  },
  };
});