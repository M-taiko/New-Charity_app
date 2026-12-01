// FIX ROUND / diagnosis — why do 5 routes hang on first open? Writes straight to
// fix-data/diag.log (no pipe buffering).   node e2e/audit/fix/w23-diag.mjs
import { launch, openFix } from './lib/fix.mjs';
import { appendFileSync } from 'node:fs';

const log = (line) => appendFileSync('e2e/screenshots/ui-audit/fix/diag.log', line + '\n');

log('=== ' + new Date().toISOString() + ' custodies/new');
const browser = await launch();
try {
  const opened = await openFix(browser, 'A', {});
  const { page, guard } = opened;
  await page.goto('http://127.0.0.1:8010/app/custodies/new', { waitUntil: 'commit', timeout: 30000 })
    .catch((e) => log('goto error: ' + String(e).slice(0, 120)));
  log('committed; waiting 8s');
  await page.waitForTimeout(8000);
  log('inFlight: ' + guard.inFlight());
  const pend = guard.ledger
    .filter((e) => String(e.kind).startsWith('forward'))
    .slice(-10)
    .map((e) => `${e.method} ${e.path} → ${e.status ?? 'PENDING'}`);
  log('forwarded tail: ' + pend.join(' | '));
  const booted = await page.evaluate(() => !!document.querySelector('app-root *')).catch((e) => 'EVAL-HANG ' + String(e).slice(0, 100));
  log('app-root content: ' + booted);
  const ready = await page.evaluate(() => document.readyState).catch(() => 'EVAL-HANG');
  log('readyState: ' + ready);
  const loc = page.url();
  log('url: ' + loc);
} catch (error) {
  log('outer error: ' + String(error).slice(0, 200));
} finally {
  await browser.close().catch(() => undefined);
  log('done');
}
process.exit(0);
