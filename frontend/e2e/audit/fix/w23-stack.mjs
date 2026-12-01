// FIX ROUND / diagnosis — the page's main thread is blocked; pause the debugger
// and print the stack it is stuck in.   node e2e/audit/fix/w23-stack.mjs
import { launch, openFix } from './lib/fix.mjs';
import { appendFileSync } from 'node:fs';

const log = (line) => appendFileSync('e2e/screenshots/ui-audit/fix/diag.log', line + '\n');

const browser = await launch();
const opened = await openFix(browser, 'A', {});
const { page } = opened;
const cdp = await browser.contexts()[0].newCDPSession(browser.contexts()[0].pages()[0] ?? page);

log('=== stack probe ' + new Date().toISOString());
await page.goto('http://127.0.0.1:8010/app/custodies/new', { waitUntil: 'commit', timeout: 30000 }).catch(() => log('goto failed'));
await page.waitForTimeout(6000);

const stacks = [];
cdp.on('Debugger.paused', (ev) => {
  const frames = (ev.callFrames ?? []).slice(0, 14).map((f) => `${f.functionName || '(anon)'} @ ${(f.url || '').split('/').pop()}:${f.location?.lineNumber}`);
  stacks.push(frames);
});
await cdp.send('Debugger.enable');
await cdp.send('Debugger.pause');
await page.waitForTimeout(2500);
log('paused stacks captured: ' + stacks.length);
for (const [i, s] of stacks.slice(0, 4).entries()) {
  log(`— stack ${i} —`);
  for (const f of s) log('   ' + f);
}
await browser.close().catch(() => undefined);
process.exit(0);
