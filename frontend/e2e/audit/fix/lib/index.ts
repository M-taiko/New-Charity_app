// Entry point of the fix round's measurement library: the audit's own lib (e2e/audit/lib), bundled by
// build-lib.sh into ESM that plain-Node scripts (*.mjs) can import without the Playwright test runner.
// Nothing here is written back into the audit's lib, e2e/*.spec.ts or e2e/gates*.
export {
  installGuard,
  loginAndStore,
  genericWriteAnswer,
  MOCK_MESSAGE,
  type Guard,
  type GuardOptions,
  type LedgerEntry,
  type WriteAttempt,
} from '../../lib/guard';
export {
  BASE,
  OUT,
  FRONTEND,
  EMAIL,
  PASSWORD,
  THEME_KEY,
  VIEWPOINTS,
  vpByName,
  fileSafe,
  PAGES,
  type Viewpoint,
  type PageSpec,
} from '../../lib/env';
export { parseLog, readLogText, mark, sinceMarker, tally, grouped, isWrite, type LogReq } from '../../lib/serverlog';
export {
  gotoSettle,
  closeAll,
  settleFast,
  failApi,
  meOverride,
  emptyJson,
  listOverride,
  snap,
  diff,
  shootJpeg,
  SHELL_GET,
} from '../../lib/states';
export {
  ensureSession,
  relogin,
  openContext,
  settle,
  saveJson,
  visit,
  wholePageShot,
  installMeasureRuntime,
  CONTENT_SELECTOR,
  seedThemeInit,
  recorderInit,
  readRecorder,
} from '../../lib/runner';
export { measurePage, enumerateTargets, overlaysNow, dialogNow, focusNow, boxOfId } from '../../lib/measure';
