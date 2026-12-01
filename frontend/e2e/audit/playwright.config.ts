import { defineConfig } from '@playwright/test';

/**
 * The UI-UX audit's own runner config. Nothing here touches the repo's e2e
 * config: `testMatch` is `*.audit.ts`, which the repo's config never matches.
 *
 *   cd frontend && npx playwright test -c e2e/audit/playwright.config.ts <name> --workers=4
 *
 * Env: AUDIT_ROUTES=a,b,c   AUDIT_VPS=A,B   AUDIT_BASE=http://127.0.0.1:8010
 *      AUDIT_SKIP_EXISTING=1  capture only what is not on disk yet (resume)
 */
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.audit\.ts$/,
  timeout: 0,
  // one test = one page (or one page × viewpoint): pages are independent, so
  // they spread over the workers given on the command line
  fullyParallel: true,
  // the worker count comes from the environment: a `--workers` given on the command
  // line is ignored when the config file names one (measured: every run said
  // "using 1 worker" although --workers=4 was given)
  workers: Number(process.env.AUDIT_WORKERS ?? 1),
  retries: 0,
  reporter: [['line']],
  use: {
    baseURL: process.env.AUDIT_BASE ?? 'http://127.0.0.1:8010',
    headless: true,
    viewport: { width: 1280, height: 800 },
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    channel: 'msedge',
    // the audit shares the machine with other programs: a loaded machine makes every action slower,
    // and a slow click must not be recorded as a broken control (the measured waits are given per step)
    actionTimeout: 45_000,
    navigationTimeout: 120_000,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
    serviceWorkers: 'block',
  },
  outputDir: '../screenshots/ui-audit/pw',
});
