const __dirname = 'E:/Programming/Work/New-Charity_app/frontend/e2e/audit/lib';

// e2e/audit/lib/guard.ts
import { resolve as resolve2 } from "node:path";
import { mkdirSync as mkdirSync2 } from "node:fs";

// e2e/audit/lib/env.ts
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
var BASE = process.env.AUDIT_BASE ?? "http://127.0.0.1:8010";
var AUDIT_DIR = resolve(__dirname, "..");
var FRONTEND = resolve(__dirname, "../../..");
var OUT = resolve(FRONTEND, "e2e/screenshots/ui-audit");
var DOCS_AUDITS = resolve(FRONTEND, "../docs/audits");
var REPORT_MD = resolve(DOCS_AUDITS, "UI-UX-AUDIT.md");
var FINDINGS_JSON = resolve(DOCS_AUDITS, "ui-audit-findings.json");
var PROGRESS_MD = resolve(DOCS_AUDITS, "UI-UX-AUDIT-PROGRESS.md");
for (const dir of ["data/ready", "data/inter", "data/states", "data/shell", "data/analyzed", "shots/ready", "shots/state", "shots/shell", "shots/findings", "frames", "logs", "auth", "pw"]) {
  mkdirSync(resolve(OUT, dir), { recursive: true });
}
var SERVER_LOG = resolve(OUT, "server-8010.log");
var VIEWPOINTS = [
  { name: "A", theme: "light", width: 1280, height: 800, dpr: 1, label: "light 1280" },
  { name: "B", theme: "dark", width: 1280, height: 800, dpr: 1, label: "dark 1280" },
  { name: "C", theme: "light", width: 1024, height: 800, dpr: 1, label: "light 1024" },
  { name: "D", theme: "dark", width: 1024, height: 800, dpr: 1, label: "dark 1024" },
  { name: "E", theme: "light", width: 360, height: 800, dpr: 1, label: "light 360" },
  { name: "F", theme: "dark", width: 360, height: 800, dpr: 1, label: "dark 360" },
  { name: "G", theme: "light", width: 1024, height: 640, dpr: 1.25, label: "zoom 125% light" },
  { name: "H", theme: "dark", width: 1024, height: 640, dpr: 1.25, label: "zoom 125% dark" }
];
var vpByName = (name) => {
  const vp = VIEWPOINTS.find((v) => v.name === name);
  if (!vp) throw new Error(`no viewpoint ${name}`);
  return vp;
};
var KIND = {
  dashboard: "dashboard",
  treasury: "list",
  "treasury/new": "form",
  "treasury/transfer": "form",
  custodies: "list",
  "custodies/new": "form",
  "custodies/mine": "list",
  "custodies/mine/movements": "list",
  "custodies/movements": "list",
  "custodies/return-requests": "list",
  "custodies/tracking": "list",
  transfers: "list",
  "transfers/new": "form",
  expenses: "list",
  "expenses/new": "form",
  "expenses/mine": "list",
  "expenses/edit-requests": "list",
  directions: "list",
  "social-cases": "list",
  "social-cases/new": "form",
  "social-cases/mine": "list",
  hr: "dashboard",
  "hr/employees": "list",
  "hr/employees/new": "form",
  "hr/attendance": "list",
  "hr/kpi": "form",
  "hr/salaries": "list",
  "hr/salary-history": "list",
  "procurement/purchase": "list",
  "procurement/purchase/new": "form",
  "procurement/maintenance": "list",
  "procurement/maintenance/new": "form",
  "procurement/suppliers": "list",
  tasks: "list",
  "tasks/new": "form",
  chat: "other",
  notifications: "list",
  broadcasts: "list",
  activity: "list",
  "activity/mine": "list",
  users: "list",
  "users/new": "form",
  settings: "form",
  profile: "form",
  forbidden: "error",
  "not-found": "error",
  reports: "dashboard"
};
var PAGES = [
  "dashboard",
  "treasury",
  "treasury/new",
  "treasury/transfer",
  "treasury/1",
  "treasury/1/edit",
  "custodies",
  "custodies/new",
  "custodies/mine",
  "custodies/mine/movements",
  "custodies/movements",
  "custodies/return-requests",
  "custodies/tracking",
  "custodies/1",
  "custodies/1/edit",
  "transfers",
  "transfers/new",
  "transfers/1",
  "expenses",
  "expenses/new",
  "expenses/mine",
  "expenses/1",
  "expenses/1/edit",
  "expenses/edit-requests",
  "expenses/edit-requests/1",
  "expenses/1/edit-request",
  "directions",
  "reports/agents-balance",
  "reports/case-expenses",
  "reports/directions",
  "reports/governorates",
  "reports/items",
  "reports/reconciliation",
  "reports/researchers",
  "social-cases",
  "social-cases/new",
  "social-cases/mine",
  "social-cases/1",
  "social-cases/1/edit",
  "hr",
  "hr/employees",
  "hr/employees/new",
  "hr/employees/1/edit",
  "hr/employees/1/salaries",
  "hr/attendance",
  "hr/kpi",
  "hr/salaries",
  "hr/salaries/1",
  "hr/salaries/1/edit",
  "hr/salary-history",
  "procurement/purchase",
  "procurement/purchase/new",
  "procurement/purchase/1",
  "procurement/maintenance",
  "procurement/maintenance/new",
  "procurement/maintenance/1",
  "procurement/suppliers",
  "tasks",
  "tasks/new",
  "tasks/1",
  "chat",
  "notifications",
  "broadcasts",
  "activity",
  "activity/mine",
  "users",
  "users/new",
  "users/1",
  "users/1/edit",
  "settings",
  "profile",
  "forbidden",
  "not-found",
  // ── NOT in the brief's list ──────────────────────────────────────────
  // reports.routes.ts: `{ path: '', ReportsDashboardPage }` — the sidebar's
  // "التقارير" link points here; the brief lists only its seven children.
  "reports"
].map((route) => {
  const isRecord = /\/\d+(\/|$)/.test(route);
  const kind = KIND[route] ?? (/\/(new|edit|edit-request)$/.test(route) ? "form" : isRecord ? "detail" : /reports\//.test(route) ? "report" : "list");
  return { route, kind, record: isRecord ? "1" : void 0, extra: route === "reports" };
});
var EMAIL = "donia.a5ra2019@gmail.com";
var PASSWORD = "123456789";
var THEME_KEY = "naguib-selim.theme";
var fileSafe = (route) => route === "" ? "_root" : route.replaceAll("/", "~");

// e2e/audit/lib/guard.ts
var SIDE_EFFECT_GET = /\/(export|payslip|download-attachment|print)(\?|$)/;
var MOCK_MESSAGE = "\u0627\u0633\u062A\u062C\u0627\u0628\u0629 \u0645\u062D\u0627\u0643\u0627\u0629 \u0645\u0646 \u0627\u0644\u0645\u062F\u0642\u0651\u0642 \u2014 \u0644\u0645 \u064A\u0635\u0644 \u0623\u064A \u0637\u0644\u0628 \u0625\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645";
var genericWriteAnswer = () => JSON.stringify({ data: null, message: MOCK_MESSAGE, level: "success" });
var seq = 0;
async function installGuard(page, options = {}) {
  const ledger = [];
  const writes = [];
  const responses = /* @__PURE__ */ new Map();
  const metas = /* @__PURE__ */ new Map();
  let inFlight = 0;
  const apiPathOf = (url) => url.pathname.replace(/^\/api\/v1/, "");
  await page.route("**/*", async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const isApi = url.pathname.startsWith("/api/");
    const path = apiPathOf(url);
    const entry = (kind, note) => ({
      seq: ++seq,
      at: Date.now(),
      method,
      url: `${url.pathname}${url.search}`,
      path,
      search: url.search,
      kind,
      note
    });
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
      if (isApi && SIDE_EFFECT_GET.test(url.pathname)) {
        ledger.push(entry("mock", "GET with a server-side side effect (export / payslip / download)"));
        await route.fulfill({ status: 200, contentType: "text/plain", headers: { "content-disposition": 'attachment; filename="ui-audit-mock.txt"' }, body: "UI audit mock export \u2014 nothing was requested from the server.\n" }).catch(() => void 0);
        return;
      }
      if (isApi && options.onGet) {
        try {
          if (await options.onGet(route, path, url.search)) {
            ledger.push(entry("mock", "answered by the test"));
            return;
          }
        } catch (error) {
          ledger.push(entry("mock", `the test's GET handler threw (${String(error).slice(0, 80)})`));
          await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "ui-audit: test handler failed" }) }).catch(() => void 0);
          return;
        }
      }
      inFlight++;
      ledger.push(entry("forward"));
      void route.continue().catch(() => void 0);
      return;
    }
    if (isApi && (path === "/auth/login" || path === "/auth/logout")) {
      ledger.push(entry("forward-session", "the brief's exception: the session"));
      await route.continue().catch(() => void 0);
      return;
    }
    if (!isApi) {
      ledger.push(entry("blocked", "a non-GET request outside the API \u2014 aborted"));
      await route.abort("blockedbyclient").catch(() => void 0);
      return;
    }
    const write = { method, path, body: request.postData() ?? "", at: Date.now() };
    writes.push(write);
    if (path === "/broadcasts/active") {
      ledger.push(entry("mock", "a read sent as POST \u2014 answered from the test side, not forwarded"));
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: options.activeBroadcast ?? null }) }).catch(() => void 0);
      return;
    }
    if (options.onWrite) {
      try {
        await options.onWrite(route, write);
        ledger.push(entry("mock", "answered by the test"));
        return;
      } catch (error) {
        ledger.push(entry("mock", `the test's write handler threw (${String(error).slice(0, 80)}) \u2014 generic mock sent`));
        await route.fulfill({ status: 200, contentType: "application/json", body: genericWriteAnswer() }).catch(() => void 0);
        return;
      }
    }
    ledger.push(entry("mock", "write intercepted \u2014 generic mock sent"));
    await route.fulfill({ status: 200, contentType: "application/json", body: genericWriteAnswer() }).catch(() => void 0);
  });
  const onResponse = (response) => {
    const request = response.request();
    const method = request.method();
    const url = new URL(response.url());
    const key = `${url.pathname.replace(/^\/api\/v1/, "")}${url.search}`;
    const entry = ledger.find((e) => e.method === method && `${e.path}${e.search}` === key && e.status === void 0 && (e.kind === "forward" || e.kind === "forward-session"));
    if (entry) {
      entry.status = response.status();
    }
    if (method !== "GET") return;
    inFlight = Math.max(0, inFlight - 1);
    if (!response.url().includes("/api/")) return;
    void response.json().then((json) => {
      responses.set(`${key}#${responses.size}`, json);
      if (json && typeof json === "object" && "meta" in json) {
        metas.set(`${url.pathname.replace(/^\/api\/v1/, "")}${url.search}`, json.meta);
      }
    }).catch(() => void 0);
  };
  const onRequestFailed = (request) => {
    const url = new URL(request.url());
    const key = `${url.pathname.replace(/^\/api\/v1/, "")}${url.search}`;
    const entry = ledger.find((e) => e.method === request.method() && `${e.path}${e.search}` === key && e.status === void 0 && (e.kind === "forward" || e.kind === "forward-session"));
    if (entry) {
      entry.status = 0;
      entry.note = `not answered: ${request.failure()?.errorText ?? "failed"}`;
    }
    if (request.method() === "GET") {
      inFlight = Math.max(0, inFlight - 1);
    }
  };
  page.on("response", onResponse);
  page.on("requestfailed", onRequestFailed);
  return {
    ledger,
    writes,
    responses,
    metas,
    inFlight: () => inFlight,
    /** call right before the ledger is read: a forwarded request with no answer yet is stamped, never left "unknown" */
    finalize: () => {
      for (const e of ledger) {
        if ((e.kind === "forward" || e.kind === "forward-session") && e.status === void 0) {
          e.status = 0;
          e.note = "never answered before the page closed";
        }
      }
    },
    dispose: () => {
      page.removeListener("response", onResponse);
      page.removeListener("requestfailed", onRequestFailed);
    }
  };
}
async function loginAndStore(browser) {
  const dir = resolve2(OUT, "auth");
  mkdirSync2(dir, { recursive: true });
  const file = resolve2(dir, `state-${process.pid}.json`);
  const context = await browser.newContext({ baseURL: BASE, locale: "ar-EG" });
  context.setDefaultTimeout(12e4);
  context.setDefaultNavigationTimeout(18e4);
  const page = await context.newPage();
  const guard = await installGuard(page);
  await page.goto("/app/login", { waitUntil: "domcontentloaded" });
  await page.locator('input[type="email"]').waitFor({ state: "visible", timeout: 12e4 });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/dashboard/, { timeout: 18e4 });
  await page.locator(".sidebar__link").first().waitFor({ state: "visible", timeout: 18e4 });
  await context.storageState({ path: file });
  const sessionWrites = guard.ledger.filter((e) => e.kind === "forward-session");
  await context.close();
  console.log(`[session] signed in as ${EMAIL}; forwarded session requests: ${sessionWrites.map((e) => `${e.method} ${e.path}`).join(", ")}`);
  return file;
}

// e2e/audit/lib/serverlog.ts
import { readFileSync as readFileSync2 } from "node:fs";
var ROUTED = /\[([^\]]+)\] \S+ \[(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\] URI: (\S+)/;
var STATIC = /\[([^\]]+)\] \S+ \[(\d+)\]: (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) (\S+)/;
function parseLog(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const a = ROUTED.exec(line);
    if (a) {
      out.push({ at: a[1], method: a[2], path: a[3], via: "app" });
      continue;
    }
    const b = STATIC.exec(line);
    if (b) {
      out.push({ at: b[1], status: Number(b[2]), method: b[3], path: b[4], via: "static" });
    }
  }
  return out;
}
var readLogText = () => readFileSync2(SERVER_LOG, "utf8");
var mark = (name) => {
  const marker = `${name}-${Date.now().toString(36)}`;
  void fetch(`${BASE}/__ui_audit_marker/${marker}`, { redirect: "manual" }).catch(
    (e) => console.log(`[serverlog] marker ${marker} failed: ${String(e)}`)
  );
  return marker;
};
async function sinceMarker(marker, waitMs = 15e3) {
  const needle = `/__ui_audit_marker/${marker}`;
  const deadline = Date.now() + waitMs;
  let text = readLogText();
  while (Date.now() < deadline && !text.includes(needle)) {
    await new Promise((r) => setTimeout(r, 300));
    text = readLogText();
  }
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => l.includes(needle));
  if (at < 0) return [{ at: "", method: "MARKER", path: `${marker} NOT FOUND IN LOG`, via: "app" }];
  return parseLog(lines.slice(at).join("\n"));
}
var isWrite = (r) => r.method !== "GET" && r.method !== "HEAD" && r.method !== "OPTIONS";
function tally(reqs) {
  const byMethod = {};
  const statuses = {};
  for (const r of reqs) {
    byMethod[r.method] = (byMethod[r.method] ?? 0) + 1;
    statuses[String(r.status ?? "routed")] = (statuses[String(r.status ?? "routed")] ?? 0) + 1;
  }
  return {
    total: reqs.length,
    byMethod,
    writes: reqs.filter(isWrite),
    appRequests: reqs.filter((r) => r.via === "app").length,
    staticRequests: reqs.filter((r) => r.via === "static").length,
    statuses
  };
}
function grouped(writes) {
  const out = {};
  for (const w of writes) {
    const key = `${w.method} ${w.path.replace(/\/\d+(?=\/|$)/g, "/{id}").replace(/\?.*$/, "")}`;
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

// e2e/audit/lib/runner.ts
import { writeFileSync, existsSync as existsSync2, statSync } from "node:fs";
import { resolve as resolve3 } from "node:path";

// e2e/audit/lib/runtime.ts
function installRuntime() {
  const w = window;
  if (w.__uiAudit) return;
  const r2 = (n) => Math.round(n * 100) / 100;
  const parseColor = (c) => {
    if (!c || /^(color|oklch|oklab|lab|lch|color-mix)\(/.test(c.trim())) return null;
    const m = c.match(/[\d.]+/g);
    if (!m || m.length < 3) return null;
    return [Number(m[0]), Number(m[1]), Number(m[2]), m.length > 3 ? Number(m[3]) : 1];
  };
  const lum = (rgb) => {
    const f = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  };
  const contrast = (a, b) => {
    const la = lum(a);
    const lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const over = (top, under) => [
    top[0] * top[3] + under[0] * (1 - top[3]),
    top[1] * top[3] + under[1] * (1 - top[3]),
    top[2] * top[3] + under[2] * (1 - top[3])
  ];
  const css = (el, prop) => getComputedStyle(el)[prop];
  const px = (v) => v.endsWith("px") ? parseFloat(v) : parseFloat(v) || 0;
  const classesOf = (el, n = 3) => [...el.classList].filter((c) => !c.startsWith("ng-") && !c.startsWith("p-c") && !c.startsWith("p-ripple") && c !== "p-component").slice(0, n).join(".");
  const textOf = (el, n = 40) => (el.innerText ?? el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const desc = (el) => {
    if (!el) return "(none)";
    const tag = el.tagName.toLowerCase();
    const cls = classesOf(el, 2);
    const id = el.id ? `#${el.id}` : "";
    const a = el.getAttribute("data-audit-id");
    return `${tag}${id}${cls ? `.${cls}` : ""}${a ? `[${a}]` : ""}`;
  };
  let bgCache = /* @__PURE__ */ new Map();
  let opCache = /* @__PURE__ */ new Map();
  const resetCaches = () => {
    bgCache = /* @__PURE__ */ new Map();
    opCache = /* @__PURE__ */ new Map();
  };
  const bgOf = (el) => {
    const hit = bgCache.get(el);
    if (hit) return hit;
    const cs = getComputedStyle(el);
    const c = parseColor(cs.backgroundColor);
    const under = el.parentElement ? bgOf(el.parentElement) : { rgb: [255, 255, 255], image: null };
    let out;
    if (!c || c[3] === 0) {
      out = under;
    } else {
      out = { rgb: over(c, under.rgb), image: c[3] < 1 ? under.image : null };
    }
    const image = cs.backgroundImage;
    if (image && image !== "none") {
      out = { rgb: out.rgb, image: `${desc(el)}: ${image.slice(0, 48)}` };
    }
    bgCache.set(el, out);
    return out;
  };
  const ownBg = (el) => {
    const c = parseColor(getComputedStyle(el).backgroundColor);
    return c ? { rgb: [c[0], c[1], c[2]], a: c[3] } : null;
  };
  const opacityOf = (el) => {
    const hit = opCache.get(el);
    if (hit !== void 0) return hit;
    const own = parseFloat(getComputedStyle(el).opacity);
    const out = own * (el.parentElement && el.parentElement !== document.documentElement ? opacityOf(el.parentElement) : 1);
    opCache.set(el, out);
    return out;
  };
  const visibleRect = (el) => {
    const r = el.getBoundingClientRect();
    let L = r.left;
    let T = r.top;
    let Rr = r.right;
    let B = r.bottom;
    let clipper = null;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
        const pr = p.getBoundingClientRect();
        if (Rr > pr.right + 0.5 || L < pr.left - 0.5 || B > pr.bottom + 0.5 || T < pr.top - 0.5) {
          clipper = `${desc(p)} (overflow ${cs.overflowX})`;
        }
        L = Math.max(L, pr.left);
        T = Math.max(T, pr.top);
        Rr = Math.min(Rr, pr.right);
        B = Math.min(B, pr.bottom);
      }
    }
    return { x: r2(L), y: r2(T), w: r2(Math.max(0, Rr - L)), h: r2(Math.max(0, B - T)), full: { x: r2(r.left), y: r2(r.top), w: r2(r.width), h: r2(r.height) }, clipper };
  };
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility === "visible" && cs.display !== "none" && cs.contentVisibility !== "hidden";
  };
  const inOverlay = (el) => el.closest(
    '.p-dialog, .p-menu, .p-select-overlay, .p-multiselect-panel, .p-datepicker-panel, .p-tooltip, .row-actions-menu__panel, .table-filters__panel, .notification-bell__panel, .toast-host__item, .p-autocomplete-overlay, .p-popover, [role="dialog"], [role="menu"], [role="listbox"], [role="tooltip"], p-toast'
  );
  const CARD = ".chart-card, .stat-tile, .form-section, .key-value-list, .ledger-card, .bento__widget, .empty-state, .error-state, .card-hero, .ledger-table, .page-header, .p-dialog-content, .card, .panel, .table-filters__panel, .notification-bell__panel, .row-actions-menu__panel, .p-menu, section";
  const cardOf = (el) => el.closest(CARD);
  const nameOf = (el) => {
    const e = el;
    const aria = e.getAttribute("aria-label");
    if (aria && aria.trim()) return aria.trim().slice(0, 100);
    const lb = e.getAttribute("aria-labelledby");
    if (lb) {
      const t = lb.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").replace(/\s+/g, " ").trim();
      if (t) return t.slice(0, 100);
    }
    const tag = e.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") {
      const lab = e.id ? document.querySelector(`label[for="${CSS.escape(e.id)}"]`) : e.closest("label");
      const lt = lab ? lab.querySelector(".field__label, .table-filters__label") ?? lab : null;
      const text2 = lt ? (lt.textContent ?? "").replace(/\s+/g, " ").trim() : "";
      const ph = e.getAttribute("placeholder") ?? "";
      const title2 = e.getAttribute("title") ?? "";
      const value = tag === "INPUT" && /submit|button/.test(e.type) ? e.value : "";
      const ariaName = e.getAttribute("aria-label") ?? "";
      return (ariaName || text2 || ph || title2 || value || `${tag.toLowerCase()} ${e.type}`).slice(0, 100);
    }
    const title = e.getAttribute("title");
    const text = textOf(e, 100);
    const img = e.querySelector("img[alt]");
    return (text || (title ?? "") || (img ? img.getAttribute("alt") ?? "" : "") || "").slice(0, 100);
  };
  const interOf = (el) => {
    const e = el;
    const tag = e.tagName;
    const role = e.getAttribute("role");
    if (tag === "A" && e.hasAttribute("href")) return e.getAttribute("aria-disabled") === "true" || e.classList.contains("row-actions__btn--disabled") ? "link:disabled" : "link";
    if (tag === "BUTTON") return e.disabled ? "button:disabled" : "button";
    if (tag === "INPUT") return `input:${e.type}${e.disabled ? ":disabled" : ""}`;
    if (tag === "SELECT" || tag === "TEXTAREA") return `${tag.toLowerCase()}${e.disabled ? ":disabled" : ""}`;
    if (role && /^(button|link|tab|menuitem|option|checkbox|radio|switch|combobox|spinbutton|slider|treeitem)$/.test(role)) {
      return e.getAttribute("aria-disabled") === "true" ? `${role}:disabled` : role;
    }
    if (e.hasAttribute("tabindex") && e.getAttribute("tabindex") !== "-1") return "tabbable";
    if (e.isContentEditable) return "editable";
    return null;
  };
  const INTERACTIVE = 'a[href], button, input, select, textarea, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"], [role="spinbutton"], [tabindex]';
  const padOf = (cs) => [px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom), px(cs.paddingLeft)];
  const borderOf = (cs) => ({
    w: [px(cs.borderTopWidth), px(cs.borderRightWidth), px(cs.borderBottomWidth), px(cs.borderLeftWidth)],
    colors: [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor].map((c) => c.replace(/\s+/g, ""))
  });
  const shadowsOf = (value) => {
    const out = [];
    if (!value || value === "none") return out;
    const parts = value.split(/,(?![^()]*\))/);
    for (const part of parts) {
      const inset = /\binset\b/.test(part);
      const color = (part.match(/rgba?\([^)]*\)|#[0-9a-f]+/i) ?? [""])[0].replace(/\s+/g, "");
      const lens = (part.replace(/rgba?\([^)]*\)|#[0-9a-f]+/i, "").match(/-?[\d.]+(px)?/g) ?? []).map((n) => px(n));
      out.push({ spread: lens[3] ?? 0, blur: lens[2] ?? 0, color, inset });
    }
    return out;
  };
  const radiusOf = (cs) => cs.borderTopLeftRadius.replace(/\s+/g, " ");
  const boxOf = (el) => {
    const v = visibleRect(el);
    const cs = getComputedStyle(el);
    const bg = bgOf(el);
    const color = parseColor(cs.color);
    const outColor = color ? over(color, bg.rgb) : bg.rgb;
    const shadows = shadowsOf(cs.boxShadow);
    const outlineExtent = cs.outlineStyle !== "none" ? Math.max(0, px(cs.outlineWidth) + Math.max(0, px(cs.outlineOffset))) : 0;
    const shadowExtent = Math.max(0, ...shadows.filter((s) => !s.inset).map((s) => s.spread + s.blur));
    const extent = Math.max(outlineExtent, shadowExtent);
    return {
      x: v.x,
      y: v.y,
      w: v.w,
      h: v.h,
      fw: v.full.w,
      fh: v.full.h,
      color: cs.color,
      fg: outColor.map((n) => Math.round(n)),
      bg: bg.rgb.map((n) => Math.round(n)),
      bgImage: bg.image,
      ratio: r2(contrast(outColor, bg.rgb)),
      fontSize: r2(px(cs.fontSize)),
      fontWeight: cs.fontWeight,
      radius: radiusOf(cs),
      pad: padOf(cs).map(r2),
      border: { w: borderOf(cs).w.map(r2), colors: borderOf(cs).colors },
      outline: { style: cs.outlineStyle, width: px(cs.outlineWidth), offset: px(cs.outlineOffset), color: cs.outlineColor.replace(/\s+/g, "") },
      boxShadow: cs.boxShadow === "none" ? "none" : cs.boxShadow,
      extent: r2(extent),
      paintedBox: { w: r2(v.full.w + 2 * extent), h: r2(v.full.h + 2 * extent) },
      transition: cs.transitionProperty === "none" || cs.transitionDuration === "0s" ? "none" : `${cs.transitionProperty} ${cs.transitionDuration}`,
      cursor: cs.cursor,
      opacity: r2(opacityOf(el))
    };
  };
  const MIRROR = /[()[\]{}<>«»‹›"'“”‘’]/;
  const bidiTokens = (node) => {
    const text = node.data;
    if (!/[\x21-\x7E]/.test(text)) return [];
    const bad = [];
    const parent = node.parentElement;
    if (!parent) return [];
    const charRect = (i) => {
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rects = range.getClientRects();
      return rects.length ? rects[0] : null;
    };
    const re = /[\x21-\x7E]+(?: [\x21-\x7E]+)*/g;
    let m;
    while (m = re.exec(text)) {
      let start = m.index;
      let end = m.index + m[0].length;
      while (start < end && MIRROR.test(text[start])) start++;
      while (end > start && MIRROR.test(text[end - 1])) end--;
      const token = text.slice(start, end);
      if (token.length < 2 || !/[A-Za-z0-9]/.test(token)) continue;
      const xs = [];
      let y = null;
      let multiLine = false;
      for (let i = start; i < end && !multiLine; i++) {
        const r = charRect(i);
        if (!r || r.width === 0) continue;
        if (y === null) y = r.top;
        else if (Math.abs(r.top - y) > 4) multiLine = true;
        xs.push(r2(r.left));
      }
      if (multiLine || xs.length < 2) continue;
      for (let i = 1; i < xs.length; i++) {
        if (xs[i] < xs[i - 1] - 0.6) {
          bad.push({ token, xs, y: y ?? 0 });
          break;
        }
      }
    }
    return bad;
  };
  let nextId = 1;
  w.__uiAudit = {
    r2,
    parseColor,
    lum,
    contrast,
    over,
    css,
    px,
    classesOf,
    textOf,
    desc,
    bgOf,
    ownBg,
    opacityOf,
    visibleRect,
    shown,
    inOverlay,
    cardOf,
    CARD,
    nameOf,
    interOf,
    INTERACTIVE,
    padOf,
    borderOf,
    shadowsOf,
    radiusOf,
    boxOf,
    bidiTokens,
    resetCaches,
    /**
     * Gives every interactive element an id. An element of the page content keeps the same id
     * after a reload whatever the shell does (measured: a sidebar branch that opens by itself
     * moved every id by four and a click on a status chip landed on the split button's menu):
     * ids 1…99999 are positions inside <main>, 100001… are the shell and overlays.
     */
    tag: (root) => {
      const mainEl = document.querySelector("main");
      const inside = mainEl ? [...mainEl.querySelectorAll(INTERACTIVE)] : [];
      const position = /* @__PURE__ */ new Map();
      inside.forEach((el, i) => position.set(el, i + 1));
      [...document.querySelectorAll(INTERACTIVE)].filter((el) => !position.has(el)).forEach((el, i) => position.set(el, 100001 + i));
      let n = 0;
      for (const el of root.querySelectorAll(INTERACTIVE)) {
        if (!el.hasAttribute("data-audit-id")) {
          el.setAttribute("data-audit-id", String(position.get(el) ?? nextId++));
          n++;
        }
      }
      return n;
    },
    byId: (id) => document.querySelector(`[data-audit-id="${id}"]`),
    /**
     * A CSS path that survives a reload: #id when the id is unique, else the element's place
     * among its same-tag siblings, up to <main> (or to a unique id).
     */
    pathOf: (el) => {
      const unique = (e) => !!e.id && document.querySelectorAll(`#${CSS.escape(e.id)}`).length === 1;
      if (unique(el)) return `#${CSS.escape(el.id)}`;
      const parts = [];
      for (let e = el; e && e.tagName && e !== document.body; e = e.parentElement) {
        const tag = e.tagName.toLowerCase();
        if (tag === "main") {
          parts.unshift("main");
          break;
        }
        if (unique(e)) {
          parts.unshift(`#${CSS.escape(e.id)}`);
          break;
        }
        const parent = e.parentElement;
        let part = tag;
        if (!parent) {
          parts.unshift(part);
          break;
        }
        const same = [...parent.children].filter((c) => c.tagName === e.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(e) + 1})`;
        parts.unshift(part);
      }
      return parts.join(" > ");
    }
  };
}

// e2e/audit/lib/measure.ts
function measurePage(opts) {
  const A = window.__uiAudit;
  if (!A) throw new Error("audit runtime not installed");
  A.resetCaches();
  const { desc, shown, visibleRect, bgOf, ownBg, opacityOf, nameOf, interOf, inOverlay, cardOf, textOf, lum, contrast, over, parseColor, px, bidiTokens, padOf, borderOf, radiusOf } = A;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const htmlEl = document.documentElement;
  const body = document.body;
  const main = document.querySelector("main");
  const isRtl = getComputedStyle(htmlEl).direction === "rtl";
  const r2 = A.r2;
  const round3 = (rgb) => rgb.map((n) => Math.round(n));
  const out = {};
  out.meta = {
    url: location.pathname + location.search,
    referrerPath: document.referrer ? new URL(document.referrer).pathname : null,
    title: document.title,
    lang: htmlEl.getAttribute("lang"),
    dir: isRtl ? "rtl" : "ltr",
    theme: htmlEl.getAttribute("data-theme"),
    vw,
    vh,
    dpr: window.devicePixelRatio,
    docW: htmlEl.scrollWidth,
    docH: htmlEl.scrollHeight,
    clientW: htmlEl.clientWidth,
    clientH: htmlEl.clientHeight,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    htmlBg: getComputedStyle(htmlEl).backgroundColor,
    bodyBg: getComputedStyle(body).backgroundColor,
    fontsLoaded: document.fonts.status,
    activeAtMeasure: desc(document.activeElement)
  };
  const all = body.querySelectorAll("*");
  const vis = [];
  for (const el of all) {
    const tag = el.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "noscript" || tag === "template" || tag === "head") continue;
    if (el.namespaceURI === "http://www.w3.org/2000/svg" && tag !== "svg") continue;
    if (!shown(el)) continue;
    const op = opacityOf(el);
    if (op < 0.02) continue;
    const cs = getComputedStyle(el);
    vis.push({ el, cs, op, tag });
  }
  const where = (el) => {
    if (el.closest("td, th")) return "table";
    if (el.closest('button, a[href], [role="tab"], [role="menuitem"], [role="option"], .p-menu-item, .p-menu-item-link, label, .p-button, .field__label, .table-filters__label, p-toastitem, .toast-host__item, .topbar__crumb, .sidebar__link, .section-nav__link, .app-tabs__tab, .p-paginator, .empty-state, .error-state, .p-dialog-title, .p-dialog-footer')) return "control";
    if (/^h[1-6]$/.test(el.tagName) || el.closest(".page-header__title, .chart-card__title, .form-section__title, .stat-tile__label, .card-title, .key-value-list dt, .sidebar__group-label")) return "title";
    return "content";
  };
  const texts = [];
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const lowContrast = [];
  let textChecked = 0;
  let node;
  const bucket = (ratio) => Math.floor(ratio * 2) / 2;
  const ratioHistogram = {};
  while (node = walker.nextNode()) {
    const raw = node.data;
    if (!raw || !/\S/.test(raw)) continue;
    const parent = node.parentElement;
    if (!parent) continue;
    const ptag = parent.tagName.toLowerCase();
    if (ptag === "script" || ptag === "style" || ptag === "option" || parent.namespaceURI === "http://www.w3.org/2000/svg") continue;
    if (!shown(parent) || opacityOf(parent) < 0.02) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rr = range.getBoundingClientRect();
    if (rr.width === 0 || rr.height === 0) continue;
    const cs = getComputedStyle(parent);
    const bg = bgOf(parent);
    const color = parseColor(cs.color);
    if (!color) continue;
    const fg = over([color[0], color[1], color[2], color[3] * opacityOf(parent)], bg.rgb);
    const ratio = contrast(fg, bg.rgb);
    const fs = px(cs.fontSize);
    const fw = parseInt(cs.fontWeight, 10) || 400;
    const large = fs >= 24 || fs >= 18.66 && fw >= 700;
    const disabled = !!parent.closest('[disabled], [aria-disabled="true"], .p-disabled, .row-actions__btn--disabled');
    const place = where(parent);
    const v = visibleRect(parent);
    const record = {
      t: raw.replace(/\s+/g, " ").trim().slice(0, 90),
      p: desc(parent),
      x: r2(rr.left),
      y: r2(rr.top),
      w: r2(rr.width),
      h: r2(rr.height),
      fg: round3(fg),
      bg: round3(bg.rgb),
      bgImage: bg.image,
      ratio: r2(ratio),
      fs: r2(fs),
      fw,
      place,
      disabled,
      ov: inOverlay(parent) ? desc(inOverlay(parent)) : null
    };
    textChecked++;
    ratioHistogram[String(bucket(ratio))] = (ratioHistogram[String(bucket(ratio))] ?? 0) + 1;
    const hasAscii = /[A-Za-z0-9]/.test(raw);
    const bidi = hasAscii ? bidiTokens(node) : [];
    const need = large ? 3 : 4.5;
    if (ratio < need || bidi.length) {
      lowContrast.push({ ...record, large, need, bidi, ratioOk: ratio >= need });
    }
    if ((place !== "table" || hasAscii) && texts.length < 1400) texts.push(record);
  }
  out.text = { checked: textChecked, lowContrast, ratioHistogram, samples: texts };
  const controls = [];
  A.tag(document);
  for (const { el, cs, op } of vis) {
    const kind = interOf(el);
    if (!kind) continue;
    const v = visibleRect(el);
    if (v.full.w === 0 || v.full.h === 0) continue;
    const bg = bgOf(el);
    const color = parseColor(cs.color);
    const fg = color ? over([color[0], color[1], color[2], color[3] * op], bg.rgb) : bg.rgb;
    const classes = A.classesOf(el, 8).split(".").filter((c) => /^p-button|topbar__icon-btn|row-actions__btn|app-tabs__tab|sidebar__link|section-nav__link|p-inputtext|p-inputwrapper|stamp|agent-fab|user-chip|p-checkbox|p-radiobutton|ledger-table__checkbox|bottom-nav__item/.test(c));
    controls.push({
      id: el.getAttribute("data-audit-id") ? Number(el.getAttribute("data-audit-id")) : null,
      kind,
      name: nameOf(el),
      el: desc(el),
      x: v.x,
      y: v.y,
      w: v.w,
      h: v.h,
      fw: v.full.w,
      fh: v.full.h,
      clippedBy: v.clipper,
      inMain: !!el.closest("main"),
      ov: inOverlay(el) ? desc(inOverlay(el)) : null,
      fs: r2(px(cs.fontSize)),
      fontWeight: cs.fontWeight,
      fg: round3(fg),
      bg: round3(bg.rgb),
      bgImage: bg.image,
      ratio: r2(contrast(fg, bg.rgb)),
      radius: radiusOf(cs),
      pad: padOf(cs).map(r2),
      border: { w: borderOf(cs).w.map(r2), colors: borderOf(cs).colors },
      outline: { style: cs.outlineStyle, width: px(cs.outlineWidth), offset: px(cs.outlineOffset), color: cs.outlineColor.replace(/\s+/g, "") },
      boxShadow: cs.boxShadow === "none" ? "none" : cs.boxShadow.slice(0, 120),
      transition: cs.transitionProperty === "none" || cs.transitionDuration === "0s" ? "none" : `${cs.transitionProperty}:${cs.transitionDuration}`,
      cursor: cs.cursor,
      tabIndex: el.getAttribute("tabindex"),
      ariaExpanded: el.getAttribute("aria-expanded"),
      ariaPressed: el.getAttribute("aria-pressed"),
      ariaCurrent: el.getAttribute("aria-current"),
      title: el.getAttribute("title"),
      ariaLabel: el.getAttribute("aria-label"),
      placeholder: el.getAttribute("placeholder"),
      type: el.getAttribute("type"),
      href: el.getAttribute("href"),
      iconOnly: !/[^\s]/.test(textOf(el, 20)) && !!el.querySelector("svg"),
      txt: textOf(el, 60),
      sig: `${el.tagName.toLowerCase()}|${classes.join(".")}|${kind.split(":")[0]}`,
      cls3: [...el.classList].filter((c) => !/^(ng-|p-c|pc\d|u-[\w-]+$|p-component|p-ripple|pripple|p-disabled|p-focus|p-button-loading|p-button-icon-right|p-button-icon-only$)$/.test(c) && !/^app-tab-|^app-panel-/.test(c)).slice(0, 3).join(".")
    });
  }
  A.tag(document);
  out.controls = controls;
  const icons = [];
  for (const { el, cs } of vis) {
    if (el.tagName.toLowerCase() !== "svg") continue;
    const r = el.getBoundingClientRect();
    const use = el.querySelector("use");
    const owner = el.closest('button, a[href], [role="button"], .stat-tile, .page-header__chip, .empty-state__chip, .stamp, .sidebar__link-tile, .topbar, .app-icon');
    let roleEl = el.parentElement;
    while (roleEl && roleEl !== document.body && (!roleEl.classList.length || [...roleEl.classList].every((c) => /^(app-icon|u-[\w-]+|ng-[\w-]+|p-[\w-]*icon[\w-]*|p-ripple|p-element|p-component|p-disabled|p-focus)$/.test(c)))) roleEl = roleEl.parentElement;
    icons.push({
      w: r2(r.width),
      h: r2(r.height),
      attrW: el.getAttribute("width"),
      href: (use?.getAttribute("href") ?? use?.getAttribute("xlink:href") ?? "").replace(/^.*#/, ""),
      parent: desc(el.parentElement),
      roleKey: roleEl ? `${roleEl.tagName.toLowerCase()}.${[...roleEl.classList].find((c) => !/^(p-ripple|p-element|p-component|p-disabled|p-focus|ng-.+)$/.test(c)) ?? roleEl.classList[0]}` : "svg",
      roleEl: roleEl ? desc(roleEl) : desc(el.parentElement),
      owner: owner ? desc(owner) : desc(el.parentElement),
      ownerName: owner ? nameOf(owner) : "",
      color: cs.color,
      ariaHidden: el.getAttribute("aria-hidden")
    });
  }
  out.icons = icons;
  out.stamps = vis.filter(({ el }) => el.classList.contains("stamp")).map(({ el, cs }) => {
    const own = ownBg(el);
    const under = el.parentElement ? bgOf(el.parentElement).rgb : [255, 255, 255];
    const color = parseColor(cs.color);
    const bg = own ? over([own.rgb[0], own.rgb[1], own.rgb[2], own.a], under) : under;
    const fg = color ? over(color, bg) : bg;
    const r = el.getBoundingClientRect();
    return {
      text: textOf(el, 40),
      cls: A.classesOf(el, 4),
      w: r2(r.width),
      h: r2(r.height),
      radius: radiusOf(cs),
      bg: round3(bg),
      fg: round3(fg),
      ratio: r2(contrast(fg, bg)),
      fs: r2(px(cs.fontSize)),
      icon: !!el.querySelector("svg"),
      lum: r2(lum(bg)),
      el: desc(el),
      ov: inOverlay(el) ? desc(inOverlay(el)) : null
    };
  });
  const CARD = A.CARD;
  out.cards = vis.filter(({ el }) => el.matches(CARD) && !el.matches("section:not([class])")).map(({ el, cs }) => {
    const r = el.getBoundingClientRect();
    const own = ownBg(el);
    return {
      el: desc(el),
      w: r2(r.width),
      h: r2(r.height),
      x: r2(r.left),
      y: r2(r.top),
      pad: padOf(cs).map(r2),
      radius: radiusOf(cs),
      border: { w: borderOf(cs).w.map(r2), colors: borderOf(cs).colors },
      bg: round3(bgOf(el).rgb),
      ownBg: own ? { rgb: round3(own.rgb), a: r2(own.a) } : null,
      lum: r2(lum(bgOf(el).rgb)),
      overflowX: cs.overflowX,
      text: textOf(el, 30),
      ov: inOverlay(el) ? desc(inOverlay(el)) : null
    };
  });
  out.tiles = vis.filter(({ el }) => el.matches(".stat-tile, app-chart-card .chart-card")).map(({ el, cs }) => {
    const r = el.getBoundingClientRect();
    const value = el.querySelector(".stat-tile__value");
    return {
      cls: A.classesOf(el, 3),
      w: r2(r.width),
      h: r2(r.height),
      x: r2(r.left),
      y: r2(r.top),
      pad: padOf(cs).map(r2),
      radius: radiusOf(cs),
      label: textOf(el.querySelector(".stat-tile__label, .chart-card__title") ?? el, 40),
      value: value ? textOf(value, 30) : null,
      valueColor: value ? getComputedStyle(value).color : null,
      valueRatio: value ? (() => {
        const c = parseColor(getComputedStyle(value).color);
        const bg = bgOf(value);
        return c ? r2(contrast(over(c, bg.rgb), bg.rgb)) : null;
      })() : null,
      icon: (() => {
        const s = el.querySelector(".stat-tile__icon svg, .stat-tile__circle svg, .stat-tile__icon, .stat-tile__circle");
        if (!s) return null;
        const sr = s.getBoundingClientRect();
        return { w: r2(sr.width), h: r2(sr.height) };
      })(),
      grid: el.parentElement ? A.classesOf(el.parentElement, 2) : null,
      canvas: !!el.querySelector("canvas")
    };
  });
  const surfaceSig = /* @__PURE__ */ new Map();
  for (const { el, cs } of vis) {
    const own = ownBg(el);
    if (!own || own.a < 0.02) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const image = cs.backgroundImage;
    const under = el.parentElement ? bgOf(el.parentElement).rgb : [255, 255, 255];
    const painted = over([own.rgb[0], own.rgb[1], own.rgb[2], own.a], under);
    const key = `${desc(el)}|${painted.map(Math.round).join(",")}|${image !== "none" ? "img" : ""}`;
    const hit = surfaceSig.get(key);
    if (hit) {
      hit.n += 1;
      continue;
    }
    surfaceSig.set(key, { el: desc(el), n: 1, bg: round3(painted), a: r2(own.a), lum: r2(lum(painted)), w: r2(r.width), h: r2(r.height), image: image !== "none" ? image.slice(0, 40) : null, ov: inOverlay(el) ? desc(inOverlay(el)) : null });
  }
  out.surfaces = [...surfaceSig.values()].slice(0, 900);
  const canvasStats = (c) => {
    try {
      const ctx = c.getContext("2d");
      if (!ctx || !c.width || !c.height) return null;
      const step = Math.max(1, Math.round(Math.sqrt(c.width * c.height / 3e4)));
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      let sum = 0;
      let light = 0;
      let darkc = 0;
      let painted = 0;
      let total = 0;
      for (let y = 0; y < c.height; y += step) {
        for (let x = 0; x < c.width; x += step) {
          const i = (y * c.width + x) * 4;
          total++;
          if (data[i + 3] < 24) continue;
          painted++;
          const l = lum([data[i], data[i + 1], data[i + 2]]);
          sum += l;
          if (l > 0.6) light++;
          if (l < 0.15) darkc++;
          n++;
        }
      }
      return n ? { meanLum: r2(sum / n), lightFrac: r2(light / n), darkFrac: r2(darkc / n), paintedFrac: r2(painted / total), sampled: n } : { meanLum: null, paintedFrac: 0, sampled: 0 };
    } catch {
      return null;
    }
  };
  out.canvases = [...document.querySelectorAll("canvas")].filter(shown).map((c) => {
    const r = c.getBoundingClientRect();
    return { w: r2(r.width), h: r2(r.height), bw: c.width, bh: c.height, el: desc(c.parentElement), owner: desc(c.closest(".chart-card, .bento__widget, .card, app-chart-card") ?? c), stats: canvasStats(c) };
  });
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r2(r.left), y: r2(r.top), w: r2(r.width), h: r2(r.height), start: r2(isRtl ? r.right : r.left), end: r2(isRtl ? r.left : r.right) };
  };
  const blocks = [];
  const isWrapper = (el, depth) => {
    const tag = el.tagName.toLowerCase();
    if (tag === "router-outlet" || tag === "app-page-header") return false;
    const kids = [...el.children].filter((k) => shown(k) && getComputedStyle(k).position !== "absolute" && getComputedStyle(k).position !== "fixed");
    if (depth === 0 && el.parentElement === main && main && main.children.length === 1 && tag.includes("-")) return true;
    if (kids.length !== 1) return false;
    const own = ownBg(el);
    const r = el.getBoundingClientRect();
    const kr = kids[0].getBoundingClientRect();
    return !own?.a && Math.abs(kr.width - r.width) <= 1 && Math.abs(kr.height - r.height) <= 1;
  };
  const collect2 = (el, depth) => {
    for (const kid of el.children) {
      if (!shown(kid) || kid.tagName.toLowerCase() === "router-outlet") continue;
      if (depth < 8 && isWrapper(kid, depth)) {
        collect2(kid, depth + 1);
      } else {
        blocks.push({ el: desc(kid), ...rectOf(kid) });
      }
    }
  };
  if (main) collect2(main, 0);
  out.mainBlocks = blocks;
  const header = document.querySelector("main app-page-header");
  out.header = header ? (() => {
    const title = header.querySelector(".page-header__title");
    const chip = header.querySelector(".page-header__chip");
    const tr = title ? title.getBoundingClientRect() : null;
    const textRange = title ? (() => {
      const range = document.createRange();
      const tn = [...title.childNodes].find((n) => n.nodeType === 3 && /\S/.test(n.textContent ?? ""));
      if (tn) {
        range.selectNodeContents(tn);
        return range.getBoundingClientRect();
      }
      return null;
    })() : null;
    return {
      rect: rectOf(header),
      title: title ? { text: textOf(title, 80), rect: tr ? { x: r2(tr.left), y: r2(tr.top), w: r2(tr.width), h: r2(tr.height) } : null, textRect: textRange ? { x: r2(textRange.left), y: r2(textRange.top), w: r2(textRange.width), h: r2(textRange.height), start: r2(isRtl ? textRange.right : textRange.left) } : null, fs: r2(px(getComputedStyle(title).fontSize)), fw: getComputedStyle(title).fontWeight } : null,
      chip: chip ? (() => {
        const cr = chip.getBoundingClientRect();
        return { w: r2(cr.width), h: r2(cr.height), x: r2(cr.left), y: r2(cr.top) };
      })() : null,
      subtitle: header.querySelector(".page-header__subtitle") ? { text: textOf(header.querySelector(".page-header__subtitle"), 80), rect: rectOf(header.querySelector(".page-header__subtitle")) } : null,
      actions: [...header.querySelectorAll(".page-header__actions .p-button, .page-header__actions a, .page-header__actions button")].filter((b) => shown(b) && !(b.parentElement && b.parentElement.closest(".p-button"))).map((b) => ({ name: nameOf(b), el: desc(b), ...rectOf(b), filled: (() => {
        const own = ownBg(b);
        return !!own && own.a > 0.5 && lum(own.rgb) !== 1;
      })(), bg: round3(bgOf(b).rgb), disabled: b.disabled || b.getAttribute("aria-disabled") === "true" })),
      meta: [...header.querySelectorAll(".page-header__meta > *")].filter(shown).map((m) => ({ el: desc(m), ...rectOf(m) })),
      mainTop: r2(main ? main.getBoundingClientRect().top : 0)
    };
  })() : null;
  out.stickyActions = [...document.querySelectorAll(".sticky-actions")].filter(shown).map((bar) => ({
    rect: rectOf(bar),
    buttons: [...bar.querySelectorAll(".p-button, a, button")].filter((b) => shown(b) && !(b.parentElement && b.parentElement.closest(".p-button"))).map((b) => ({ name: nameOf(b), ...rectOf(b) }))
  }));
  out.sectionNav = [...document.querySelectorAll("main .section-nav")].filter(shown).map((nav) => ({
    rect: rectOf(nav),
    links: [...nav.querySelectorAll("a")].filter(shown).map((a) => ({ text: textOf(a, 40), href: a.getAttribute("href"), active: a.classList.contains("section-nav__link--active"), ariaCurrent: a.getAttribute("aria-current"), ...rectOf(a) }))
  }));
  out.tabs = [...document.querySelectorAll('main .app-tabs, [role="tablist"]')].filter(shown).map((tabs) => ({
    el: desc(tabs),
    rect: rectOf(tabs),
    label: tabs.getAttribute("aria-label"),
    tabs: [...tabs.querySelectorAll('[role="tab"]')].filter(shown).map((t) => ({ text: textOf(t.querySelector(".app-tabs__label") ?? t, 40), badge: t.querySelector(".app-tabs__badge") ? textOf(t.querySelector(".app-tabs__badge"), 12) : null, selected: t.getAttribute("aria-selected") === "true", disabled: t.disabled, ...rectOf(t) }))
  }));
  const fieldControl = (field) => field.querySelector('input:not([type="hidden"]), select, textarea, p-select, p-multiselect, p-datepicker, p-inputnumber, .p-inputwrapper, [role="combobox"]');
  out.forms = [...document.querySelectorAll("main form, main app-form-section, main .form")].filter((f) => f.tagName.toLowerCase() !== "app-form-section" || !f.closest("form")).map((form) => {
    const fields = [...form.querySelectorAll(".field, app-field")].filter((f) => f.tagName.toLowerCase() !== "app-field" || !f.closest(".field"));
    return {
      el: desc(form),
      rect: rectOf(form),
      sections: [...form.querySelectorAll(".form-section, app-form-section")].filter(shown).map((s) => ({ el: desc(s), title: textOf(s.querySelector(".form-section__title") ?? s, 40), ...rectOf(s), pad: padOf(getComputedStyle(s)).map(r2), grid: getComputedStyle(s.querySelector(".form-section__grid") ?? s).display })),
      fields: fields.filter(shown).map((f) => {
        const label = f.querySelector(".field__label, label");
        const control = fieldControl(f);
        const required = f.querySelector(".field__required");
        let labelText = null;
        if (label) {
          const tn = [...label.childNodes].find((n) => n.nodeType === 3 && /\S/.test(n.textContent ?? ""));
          if (tn) {
            const range = document.createRange();
            range.selectNodeContents(tn);
            const lr = range.getBoundingClientRect();
            if (lr.width > 0) labelText = { x: r2(lr.left), y: r2(lr.top), w: r2(lr.width), h: r2(lr.height), start: r2(isRtl ? lr.right : lr.left), end: r2(isRtl ? lr.left : lr.right) };
          }
        }
        const hint = f.querySelector(".field__hint");
        const error = f.querySelector(".field__error");
        return {
          label: label ? textOf(label, 50) : null,
          labelRect: label ? rectOf(label) : null,
          required: !!required,
          requiredRect: required ? rectOf(required) : null,
          labelText,
          control: control ? { el: desc(control), kind: control.tagName.toLowerCase(), type: control.getAttribute("type"), ariaRequired: control.getAttribute("aria-required"), ...rectOf(control), disabled: control.disabled || control.getAttribute("aria-disabled") === "true" } : null,
          hint: hint ? { text: textOf(hint, 60), rect: rectOf(hint) } : null,
          error: error ? { text: textOf(error, 80), rect: rectOf(error) } : null,
          invalid: f.classList.contains("field--invalid") || !!f.querySelector(".ng-invalid:not(.ng-pristine)"),
          ...rectOf(f)
        };
      }),
      buttons: [...form.querySelectorAll("button, a[href]")].filter((b) => shown(b) && !(b.parentElement && b.parentElement.closest(".p-button")) && !b.closest(".field")).map((b) => ({ name: nameOf(b), type: b.getAttribute("type"), el: desc(b), ...rectOf(b), disabled: b.disabled }))
    };
  });
  out.tables = [...document.querySelectorAll(".ledger-table")].filter(shown).map((card, index) => {
    const scroller = card.querySelector(".p-datatable-table-container");
    const ths = [...card.querySelectorAll(".p-datatable-thead > tr > th")].filter(shown);
    const trs = [...card.querySelectorAll(".p-datatable-tbody > tr")].filter((tr) => tr.querySelector("td") && !tr.classList.contains("p-datatable-emptymessage") && shown(tr));
    const headerRow = ths.map((th) => {
      const textEl = th.querySelector(".ledger-table__header-text");
      const icon = th.querySelector("p-sorticon");
      const cs = getComputedStyle(th);
      let arrow = "none";
      let lines = null;
      if (textEl) {
        const tb = textEl.getBoundingClientRect();
        const lh = px(getComputedStyle(textEl).lineHeight) || px(cs.fontSize) * 1.4;
        lines = Math.round(tb.height / lh);
        if (icon) arrow = icon.getBoundingClientRect().top >= tb.bottom - 2 ? "below" : "beside";
      }
      return {
        index: ths.indexOf(th),
        field: th.getAttribute("data-field"),
        text: textOf(th, 40),
        w: r2(th.getBoundingClientRect().width),
        h: r2(th.getBoundingClientRect().height),
        lines,
        arrow,
        sortable: !!icon || th.getAttribute("aria-sort") !== null,
        ariaSort: th.getAttribute("aria-sort"),
        clipped: th.scrollWidth > th.clientWidth + 1,
        sticky: cs.position,
        numeric: th.classList.contains("ledger-table__cell-num")
      };
    });
    const dataRow = (tr) => {
      const tds = [...tr.children].filter((td) => td.tagName === "TD");
      return {
        h: r2(tr.getBoundingClientRect().height),
        activatable: tr.classList.contains("ledger-table__row--activatable"),
        cells: tds.map((td) => {
          const cs = getComputedStyle(td);
          const bad = [];
          const walker2 = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
          let n;
          while (n = walker2.nextNode()) {
            if (/[A-Za-z0-9]/.test(n.data) && n.parentElement && shown(n.parentElement)) bad.push(...bidiTokens(n).map((b) => b.token).filter((tok) => /^[A-Za-z0-9#]/.test(tok) && !/\s$/.test(tok)));
          }
          return {
            text: textOf(td, 36),
            numeric: td.classList.contains("ledger-table__cell-num"),
            w: r2(td.getBoundingClientRect().width),
            textAlign: cs.textAlign,
            bidiBad: bad,
            wraps: (function count() {
              const range = document.createRange();
              range.selectNodeContents(td);
              const rects = [...range.getClientRects()].filter((r) => r.width > 1);
              const tops = new Set(rects.map((r) => Math.round(r.top / 4)));
              return tops.size;
            })()
          };
        }),
        controls: [...tr.querySelectorAll('a[href], button, input, [role="button"]')].filter(shown).map((c) => ({ kind: interOf(c), name: nameOf(c), w: r2(c.getBoundingClientRect().width), h: r2(c.getBoundingClientRect().height) }))
      };
    };
    return {
      index,
      el: desc(card),
      rect: rectOf(card),
      phoneFirst: card.getAttribute("data-phone-first"),
      phoneColumns: card.getAttribute("data-phone-columns"),
      columns: card.getAttribute("data-columns"),
      title: textOf(card.querySelector(".ledger-table__title") ?? card, 40),
      scroller: scroller ? { clientW: scroller.clientWidth, scrollW: scroller.scrollWidth, scrollLeft: scroller.scrollLeft } : null,
      toolbar: card.querySelector(".ledger-table__header") ? rectOf(card.querySelector(".ledger-table__header")) : null,
      toolbarControls: [...card.querySelectorAll(".ledger-table__header input, .ledger-table__header button, .ledger-table__header .p-button")].filter(shown).map((c) => ({ kind: interOf(c), name: nameOf(c), ...rectOf(c) })),
      header: headerRow,
      rows: trs.slice(0, 40).map(dataRow),
      rowCount: trs.length,
      rowHeights: trs.map((tr) => r2(tr.getBoundingClientRect().height)),
      splitButtons: [...card.querySelectorAll(".p-splitbutton")].filter(shown).map((s) => ({ halves: [...s.querySelectorAll(".p-button")].map((b) => ({ w: r2(b.getBoundingClientRect().width), h: r2(b.getBoundingClientRect().height) })) })),
      footer: card.querySelector(".p-datatable-tfoot") ? { rect: rectOf(card.querySelector(".p-datatable-tfoot")), text: textOf(card.querySelector(".p-datatable-tfoot"), 120) } : null,
      summary: card.querySelector(".ledger-table__summary") ? textOf(card.querySelector(".ledger-table__summary"), 200) : null,
      pager: card.querySelector(".p-paginator") ? pagerOf(card.querySelector(".p-paginator")) : null,
      scrollHint: card.querySelector(".ledger-table__scroll-hint") ? getComputedStyle(card.querySelector(".ledger-table__scroll-hint")).display : null,
      fades: [...card.querySelectorAll(".ledger-table__fade")].map((f) => getComputedStyle(f).opacity),
      empty: card.querySelector(".p-datatable-emptymessage") ? { text: textOf(card.querySelector(".p-datatable-emptymessage"), 200), compact: !!card.querySelector(".empty-state--compact"), hasSearch: true, buttons: [...card.querySelectorAll(".p-datatable-emptymessage button, .p-datatable-emptymessage a")].filter(shown).map((b) => nameOf(b)) } : null,
      loading: card.querySelector(".p-datatable-loadingbody, .skeleton--row") !== null
    };
  });
  function pagerOf(p) {
    const report = p.querySelector(".p-paginator-current");
    return {
      rect: rectOf(p),
      text: textOf(p, 120),
      report: report ? textOf(report, 60) : null,
      pages: [...p.querySelectorAll(".p-paginator-page, .p-paginator-page-link")].filter(shown).map((pg) => ({ n: textOf(pg, 6), active: pg.getAttribute("aria-current") === "page" || pg.classList.contains("p-paginator-page-active") || pg.classList.contains("p-highlight"), disabled: pg.disabled || pg.getAttribute("aria-disabled") === "true", ...rectOf(pg) })),
      rpp: p.querySelector(".p-paginator-rpp-option-label, .p-select-label") ? { text: textOf(p.querySelector(".p-paginator-rpp-option-label, .p-select-label"), 20), rect: rectOf(p.querySelector(".p-paginator-rpp-option-label, .p-select-label")) } : null,
      buttons: [...p.querySelectorAll("button")].filter(shown).map((b) => ({ name: nameOf(b), disabled: b.disabled, ...rectOf(b) }))
    };
  }
  out.pagers = [...document.querySelectorAll("main .p-paginator")].filter(shown).map(pagerOf);
  out.emptyStates = [...document.querySelectorAll("main .empty-state")].filter(shown).map((e) => ({
    rect: rectOf(e),
    compact: e.classList.contains("empty-state--compact"),
    title: textOf(e.querySelector(".empty-state__title") ?? e, 80),
    text: textOf(e.querySelector(".empty-state__text") ?? e, 160),
    action: e.querySelector(".empty-state__action .p-button, .empty-state__action a") ? nameOf(e.querySelector(".empty-state__action .p-button, .empty-state__action a")) : null,
    full: textOf(e, 300)
  }));
  out.errorStates = [...document.querySelectorAll("main .error-state, .error-state--page")].filter(shown).map((e) => ({ rect: rectOf(e), title: textOf(e.querySelector(".error-state__title") ?? e, 80), text: textOf(e.querySelector(".error-state__text") ?? e, 200), buttons: [...e.querySelectorAll("button, a")].filter(shown).map((b) => nameOf(b)), role: e.getAttribute("role") }));
  const sidebar = document.querySelector(".sidebar");
  const topbar = document.querySelector(".topbar");
  out.shell = {
    sidebar: sidebar && shown(sidebar) ? {
      rect: rectOf(sidebar),
      collapsed: sidebar.classList.contains("sidebar--collapsed"),
      open: sidebar.classList.contains("sidebar--open"),
      fixed: getComputedStyle(sidebar).position,
      links: [...sidebar.querySelectorAll(".sidebar__link")].filter(shown).map((a) => ({ text: textOf(a, 40), href: a.getAttribute("href"), active: a.classList.contains("sidebar__link--active"), ariaCurrent: a.getAttribute("aria-current"), child: a.classList.contains("sidebar__link--child"), badge: a.querySelector(".sidebar__badge") ? textOf(a.querySelector(".sidebar__badge"), 12) : null, ...rectOf(a) })),
      chevrons: [...sidebar.querySelectorAll(".sidebar__chevron")].filter(shown).map((b) => ({ label: b.getAttribute("aria-label"), expanded: b.getAttribute("aria-expanded"), ...rectOf(b) }))
    } : null,
    topbar: topbar && shown(topbar) ? {
      rect: rectOf(topbar),
      crumbs: textOf(topbar.querySelector(".topbar__crumbs") ?? topbar, 120),
      buttons: [...topbar.querySelectorAll("button, a[href]")].filter((b) => shown(b) && !b.closest(".p-menu, .notification-bell__panel, .p-dialog")).map((b) => ({ name: nameOf(b), ariaLabel: b.getAttribute("aria-label"), title: b.getAttribute("title"), el: desc(b), ...rectOf(b) })),
      search: topbar.querySelector(".topbar__search") ? { text: textOf(topbar.querySelector(".topbar__search"), 60), ...rectOf(topbar.querySelector(".topbar__search")) } : null,
      bell: topbar.querySelector(".notification-bell__badge") ? { text: textOf(topbar.querySelector(".notification-bell__badge"), 12) } : null,
      user: topbar.querySelector(".user-chip__name") ? { name: textOf(topbar.querySelector(".user-chip__name"), 40), role: textOf(topbar.querySelector(".user-chip__role"), 60) } : null,
      offline: !!topbar.querySelector(".stamp--pending")
    } : null,
    bottomNav: document.querySelector(".bottom-nav") && shown(document.querySelector(".bottom-nav")) ? { rect: rectOf(document.querySelector(".bottom-nav")), items: [...document.querySelector(".bottom-nav").querySelectorAll("a")].filter(shown).map((a) => ({ text: textOf(a, 40), href: a.getAttribute("href"), active: a.classList.contains("bottom-nav__item--active"), ...rectOf(a) })) } : null,
    fab: document.querySelector(".agent-fab") && shown(document.querySelector(".agent-fab")) ? { text: textOf(document.querySelector(".agent-fab"), 40), ...rectOf(document.querySelector(".agent-fab")) } : null,
    broadcast: document.querySelector(".broadcast-banner") && shown(document.querySelector(".broadcast-banner")) ? { text: textOf(document.querySelector(".broadcast-banner"), 200), ...rectOf(document.querySelector(".broadcast-banner")) } : null
  };
  const gaps = [];
  const parents = /* @__PURE__ */ new Set();
  for (const { el } of vis) {
    if (el.closest('.p-dialog, .p-menu, [role="dialog"]')) continue;
    if (el.matches("main *, app-page-header *, .topbar, .sidebar nav, .bottom-nav, .p-paginator")) parents.add(el);
  }
  for (const p of parents) {
    const cs = getComputedStyle(p);
    const disp = cs.display;
    if (!disp.includes("flex") && !disp.includes("grid") && !disp.includes("block")) {
    }
    if ([...p.children].some((k) => /spacer/.test(k.className) || parseFloat(getComputedStyle(k).flexGrow) > 0)) continue;
    if (p.closest("svg")) continue;
    const kids = [...p.children].filter((k) => shown(k) && !/absolute|fixed|sticky/.test(getComputedStyle(k).position));
    if (kids.length < 2 || kids.length > 60) continue;
    const rects = kids.map((k) => k.getBoundingClientRect());
    const flex = disp.includes("flex") || disp.includes("grid");
    let dir = "mixed";
    if (disp.includes("grid")) {
      const cols = new Set(rects.map((r) => Math.round(r.top / 6))).size;
      dir = cols === 1 && rects[0].width < p.getBoundingClientRect().width * 0.9 ? "row" : cols === kids.length ? "column" : "mixed";
    } else if (flex) {
      dir = cs.flexDirection.startsWith("row") ? "row" : "column";
    } else {
      const first = rects[0];
      dir = rects.every((r) => Math.abs(r.top - first.top) < 4) ? "row" : "column";
    }
    if (dir === "mixed") continue;
    const list = [];
    for (let i = 1; i < kids.length; i++) {
      const a = rects[i - 1];
      const b = rects[i];
      list.push(r2(dir === "row" ? isRtl ? a.left - b.right : b.left - a.right : b.top - a.bottom));
    }
    gaps.push({ p: desc(p), dir, display: disp, n: kids.length, gaps: list, gap: cs.gap, kids: kids.map((k) => desc(k)), hasGrow: kids.some((k) => parseFloat(getComputedStyle(k).flexGrow) > 0) && cs.justifyContent !== "normal" && cs.justifyContent !== "flex-start" && cs.justifyContent !== "start" });
  }
  out.gaps = gaps.slice(0, 1600);
  const boxes = [];
  const indexOf = /* @__PURE__ */ new Map();
  const parentOf = [];
  for (const { el, cs, tag } of vis) {
    const r = el.getBoundingClientRect();
    let keep = false;
    if (interOf(el)) keep = true;
    else if (tag === "svg" || tag === "img" || tag === "canvas" || tag === "hr") keep = true;
    else if (cs.position === "absolute" || cs.position === "fixed" || cs.position === "sticky") keep = true;
    else if (ownBg(el) && ownBg(el).a > 0) keep = true;
    else if (px(cs.borderTopWidth) > 0 && cs.borderTopStyle !== "none") keep = true;
    else if (["td", "th", "li", "option", "label", "h1", "h2", "h3", "h4", "p", "span", "strong", "b", "em", "small", "dt", "dd", "blockquote", "pre", "code", "kbd", "mark"].includes(tag)) keep = true;
    if (!keep) continue;
    const v = visibleRect(el);
    if (v.w <= 0 || v.h <= 0) continue;
    indexOf.set(el, boxes.length);
    parentOf.push(-1);
    boxes.push({ el, x: v.x, y: v.y, w: v.w, h: v.h, idx: boxes.length, tag, pos: cs.position, disp: cs.display, txt: textOf(el, 30) });
  }
  const stackRoot = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).position !== "static") return p;
    }
    return null;
  };
  const isAncestor = (a, b) => a !== b && (boxes[a].el.contains(boxes[b].el) || boxes[b].el.contains(boxes[a].el));
  const CHROME = ".topbar, .sidebar, .bottom-nav, .agent-fab, .toast-host, .sidebar-backdrop, .ledger-table__bulk, .topbar__progress";
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a].y - boxes[b].y);
  const pairs = [];
  const counts = { block: 0, inline: 0, stacked: 0, overlay: 0, stickyCell: 0, chrome: 0 };
  const MAX = { block: 250, inline: 80, stacked: 260, overlay: 80, stickyCell: 60, chrome: 0 };
  for (let oi = 0; oi < order.length; oi++) {
    const i = order[oi];
    const a = boxes[i];
    for (let oj = oi + 1; oj < order.length; oj++) {
      const b = boxes[order[oj]];
      if (b.y >= a.y + a.h) break;
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      if (w <= 1) continue;
      const hh = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (hh <= 1) continue;
      if (isAncestor(i, b.idx)) continue;
      const ovA = inOverlay(a.el);
      const ovB = inOverlay(b.el);
      let cat;
      if ((a.tag === "td" || a.tag === "th") && (b.tag === "td" || b.tag === "th") && (a.pos === "sticky" || b.pos === "sticky")) cat = "stickyCell";
      else if (ovA || ovB) cat = "overlay";
      else if (a.el.matches(CHROME) || b.el.matches(CHROME)) cat = "chrome";
      else if (a.pos !== "static" || b.pos !== "static" || stackRoot(a.el) !== stackRoot(b.el)) cat = "stacked";
      else if (a.disp.startsWith("inline") && b.disp.startsWith("inline") && a.el.parentElement === b.el.parentElement) cat = "inline";
      else cat = "block";
      counts[cat] = (counts[cat] ?? 0) + 1;
      if (counts[cat] > MAX[cat]) continue;
      pairs.push({ cat, w: r2(w), h: r2(hh), a: { el: desc(a.el), txt: a.txt, x: a.x, y: a.y, w: a.w, h: a.h, pos: a.pos, disp: a.disp }, b: { el: desc(b.el), txt: b.txt, x: b.x, y: b.y, w: b.w, h: b.h, pos: b.pos, disp: b.disp } });
    }
  }
  out.overlaps = { boxesChecked: boxes.length, counts, pairs };
  const clipped = [];
  const ellipsis = [];
  for (const { el, cs, tag } of vis) {
    if (tag === "svg" || el.namespaceURI === "http://www.w3.org/2000/svg") continue;
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && /\S/.test(n.textContent ?? ""));
    const isControl = !!interOf(el) || tag === "img";
    if (!hasText && !isControl) continue;
    const v = visibleRect(el);
    const cutL = v.full.x - v.x;
    const cutT = v.full.y - v.y;
    const cutR = v.full.x + v.full.w - (v.x + v.w);
    const cutB = v.full.y + v.full.h - (v.y + v.h);
    if (v.clipper && (cutL > 1 || cutT > 1 || cutR > 1 || cutB > 1)) {
      const clipperEl = document.querySelector(v.clipper.split(" ")[0].split("(")[0]) ?? null;
      const style = clipperEl ? getComputedStyle(clipperEl).overflowX : "";
      clipped.push({ el: desc(el), txt: textOf(el, 60), clipper: v.clipper, overflow: style, cut: { l: r2(cutL), t: r2(cutT), r: r2(cutR), b: r2(cutB) }, control: isControl, full: { w: v.full.w, h: v.full.h } });
    }
    if (cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) {
      const value = tag === "input" ? el.value : "";
      const full = (value || el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      if (full.length > 2) ellipsis.push({ el: desc(el), text: full.slice(0, 90), w: v.full.w, needed: el.scrollWidth, title: el.getAttribute("title") ?? el.getAttribute("aria-label") ?? null, control: isControl, inTable: !!el.closest("td, th") });
    }
  }
  out.clipped = clipped.slice(0, 300);
  out.ellipsis = ellipsis.slice(0, 300);
  const beyond = [];
  for (const c of controls) {
    if (c.ov) continue;
    const el = A.byId(c.id);
    if (!el) continue;
    const v = visibleRect(el);
    const card = cardOf(el);
    const inScroller = !!el.closest('.p-datatable-table-container, [class*="scroll"], .p-dialog-content');
    const offX = v.x < -0.5 || v.x + v.w > vw + 0.5;
    let cardBeyond = null;
    if (card && card !== el && !el.closest(".p-datatable-table-container")) {
      const cr = card.getBoundingClientRect();
      const l = cr.left - v.full.x;
      const t = cr.top - v.full.y;
      const r = v.full.x + v.full.w - cr.right;
      const b = v.full.y + v.full.h - cr.bottom;
      if (l > 1 || t > 1 || r > 1 || b > 1) cardBeyond = { card: desc(card), by: { l: r2(l), t: r2(t), r: r2(r), b: r2(b) } };
    }
    if (offX || cardBeyond) beyond.push({ name: c.name, el: c.el, offX, inScroller, cardBeyond, x: v.x, w: v.w, vw });
  }
  out.beyond = beyond.slice(0, 200);
  const attrs = [];
  for (const { el } of vis) {
    for (const n of ["title", "aria-label", "placeholder", "alt", "aria-placeholder", "aria-valuetext", "aria-roledescription"]) {
      const v = el.getAttribute(n);
      if (v && v.trim()) attrs.push({ n, v: v.trim().slice(0, 100), el: desc(el) });
    }
    const ph = el.getAttribute("aria-placeholder");
    if (ph) attrs.push({ n: "aria-placeholder", v: ph.slice(0, 100), el: desc(el) });
  }
  out.attrs = attrs.slice(0, 1500);
  out.text = { ...out.text, all: (main ? main.innerText : body.innerText).slice(0, 12e4), body: body.innerText.slice(0, 15e4) };
  return out;
}
function enumerateTargets(opts = {}) {
  const A = window.__uiAudit;
  A.tag(document);
  const { shown, visibleRect, nameOf, interOf, inOverlay, desc, textOf } = A;
  const root = opts.root ? document.querySelector(opts.root) : null;
  const scope = root ?? document;
  const list = [];
  for (const el of scope.querySelectorAll(A.INTERACTIVE)) {
    const kind = interOf(el);
    if (!kind) continue;
    if (!opts.includeDisabled && kind.endsWith(":disabled")) continue;
    if (!shown(el)) continue;
    const v = visibleRect(el);
    if (v.w < 3 || v.h < 3) continue;
    if (!opts.shell && !el.closest("main") && !el.closest(".bottom-nav, .agent-fab, .topbar__menu-btn")) continue;
    const b = A.boxOf(el);
    list.push({
      id: Number(el.getAttribute("data-audit-id")),
      path: A.pathOf(el),
      kind,
      name: nameOf(el),
      el: desc(el),
      text: textOf(el, 40),
      x: v.x,
      y: v.y,
      w: v.w,
      h: v.h,
      inMain: !!el.closest("main"),
      shell: !!el.closest(".sidebar, .topbar, .bottom-nav"),
      ov: inOverlay(el) ? desc(inOverlay(el)) : null,
      extent: b.extent,
      tabIndex: el.getAttribute("tabindex"),
      ariaExpanded: el.getAttribute("aria-expanded"),
      href: el.getAttribute("href"),
      type: el.getAttribute("type"),
      placeholder: el.getAttribute("placeholder")
    });
  }
  return list;
}
function boxOfId(id) {
  const A = window.__uiAudit;
  A.resetCaches();
  const el = A.byId(id);
  if (!el) return null;
  const b = A.boxOf(el);
  return { ...b, exists: true, shown: A.shown(el), active: document.activeElement === el, focusVisible: el.matches(":focus-visible"), hover: el.matches(":hover"), disabled: !!el.disabled };
}
function focusNow() {
  const A = window.__uiAudit;
  A.resetCaches();
  const el = document.activeElement;
  if (!el || el === document.body) return { tag: "body" };
  const b = A.boxOf(el);
  const cs = getComputedStyle(el);
  return {
    tag: el.tagName.toLowerCase(),
    id: el.getAttribute("data-audit-id") ? Number(el.getAttribute("data-audit-id")) : null,
    el: A.desc(el),
    name: A.nameOf(el),
    kind: A.interOf(el),
    role: el.getAttribute("role"),
    focusVisible: el.matches(":focus-visible"),
    within: (() => {
      const d = el.closest('[role="dialog"], .p-dialog');
      return d ? A.desc(d) : null;
    })(),
    ...b,
    inlineSize: cs.inlineSize,
    backgroundFocus: cs.backgroundColor
  };
}
function overlaysNow() {
  const A = window.__uiAudit;
  A.resetCaches();
  const { shown, desc, nameOf, textOf } = A;
  const r = (el) => {
    const b = el.getBoundingClientRect();
    return { x: A.r2(b.left), y: A.r2(b.top), w: A.r2(b.width), h: A.r2(b.height) };
  };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const SEL = '.p-dialog-mask, .p-dialog, .quick-view, .p-menu, .p-select-overlay, .p-multiselect-panel, .p-datepicker-panel, .p-tooltip, .row-actions-menu__panel, .p-menu-overlay, .p-connected-overlay, .p-inputtext-overlay, .table-filters__panel, .notification-bell__panel, .toast-host__item, [role="dialog"], [role="menu"], [role="listbox"], [role="tooltip"]';
  const out = [];
  for (const el of document.querySelectorAll(SEL)) {
    if (!shown(el)) continue;
    A.tag(el);
    const b = el.getBoundingClientRect();
    if (b.width < 4 || b.height < 4) continue;
    const tag = el.tagName.toLowerCase();
    const classes = [...el.classList];
    const type = classes.includes("p-dialog") || classes.includes("p-dialog-mask") ? "dialog" : classes.includes("quick-view") ? "dialog" : classes.includes("p-menu") || el.getAttribute("role") === "menu" || classes.includes("row-actions-menu__panel") ? "menu" : classes.includes("toast-host__item") ? "toast" : classes.includes("p-tooltip") || el.getAttribute("role") === "tooltip" ? "tooltip" : classes.includes("notification-bell__panel") ? "panel" : classes.includes("table-filters__panel") ? "panel" : "overlay";
    const inside = (x, y) => x >= 0 && y >= 0 && x <= vw && y <= vh;
    const corners = [
      [b.left, b.top],
      [b.right, b.top],
      [b.left, b.bottom],
      [b.right, b.bottom]
    ];
    out.push({
      type,
      el: desc(el),
      role: el.getAttribute("role"),
      ariaLabel: el.getAttribute("aria-label"),
      ariaModal: el.getAttribute("aria-modal"),
      x: A.r2(b.left),
      y: A.r2(b.top),
      w: A.r2(b.width),
      h: A.r2(b.height),
      fullyInsideViewport: corners.every(([x, y]) => inside(x, y)),
      header: textOf(el.querySelector(".p-dialog-title, .p-dialog-header, .notification-bell__title, .quick-view__subtitle") ?? el, 80),
      text: textOf(el, 240),
      buttons: [...el.querySelectorAll('button, a[href], [role="menuitem"], [role="option"]')].filter((c) => shown(c) && !(c.parentElement && c.parentElement.closest(".p-button"))).slice(0, 40).map((c) => ({ name: nameOf(c), el: desc(c), id: c.getAttribute("data-audit-id") ? Number(c.getAttribute("data-audit-id")) : null, ...r(c), disabled: c.disabled || c.getAttribute("aria-disabled") === "true" })),
      footerButtons: [...el.querySelectorAll(".p-dialog-footer button, .p-dialog-footer a, .quick-view__actions a, .quick-view__actions button, .table-filters__actions button")].filter(shown).map((c) => ({ name: nameOf(c), el: desc(c), id: c.getAttribute("data-audit-id") ? Number(c.getAttribute("data-audit-id")) : null, ...r(c), h: A.r2(c.getBoundingClientRect().height), disabled: c.disabled })),
      close: (() => {
        const c = el.querySelector('.p-dialog-close-button, [aria-label*="\u0625\u063A\u0644\u0627\u0642"], [aria-label*="\u5173\u95ED"], button.p-dialog-header-close');
        return c && shown(c) ? { name: nameOf(c), id: c.getAttribute("data-audit-id") ? Number(c.getAttribute("data-audit-id")) : null, ...r(c) } : null;
      })(),
      position: getComputedStyle(el).position
    });
  }
  return out;
}
function dialogNow() {
  const A = window.__uiAudit;
  A.resetCaches();
  const { shown, desc, nameOf } = A;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const dialogs = [...document.querySelectorAll(".p-dialog")].filter((d) => shown(d) && !(d.parentElement && d.parentElement.closest(".p-dialog")));
  const dialog = dialogs[dialogs.length - 1];
  if (!dialog) return null;
  const b = dialog.getBoundingClientRect();
  const isRtl = getComputedStyle(document.documentElement).direction === "rtl";
  const footer = dialog.querySelector(".p-dialog-footer, .quick-view__actions");
  const footerButtons = footer ? [...footer.querySelectorAll("button, a[href]")].filter((c) => shown(c) && !(c.parentElement && c.parentElement.closest(".p-button"))) : [];
  const header = dialog.querySelector(".p-dialog-title");
  const content = dialog.querySelector(".p-dialog-content");
  const focusables = [...dialog.querySelectorAll(A.INTERACTIVE)].filter((c) => shown(c) && A.interOf(c) && !String(A.interOf(c)).endsWith(":disabled"));
  return {
    el: desc(dialog),
    classes: [...dialog.classList],
    role: dialog.getAttribute("role"),
    ariaLabel: dialog.getAttribute("aria-label"),
    ariaModal: dialog.getAttribute("aria-modal"),
    labelledBy: dialog.getAttribute("aria-labelledby"),
    x: A.r2(b.left),
    y: A.r2(b.top),
    w: A.r2(b.width),
    h: A.r2(b.height),
    vw,
    vh,
    centreDx: A.r2(b.left + b.width / 2 - vw / 2),
    centreDy: A.r2(b.top + b.height / 2 - vh / 2),
    drawer: dialog.classList.contains("quick-view") || /right|left/.test(dialog.className),
    flushStart: isRtl ? A.r2(vw - b.right) : A.r2(b.left),
    fullHeight: A.r2(b.height - vh),
    header: header ? A.textOf(header, 80) : null,
    text: A.textOf(dialog, 400),
    contentFits: content ? content.scrollHeight <= content.clientHeight + 1 : null,
    contentOverflow: content ? getComputedStyle(content).overflowY : null,
    fitsViewport: b.left >= -0.5 && b.top >= -0.5 && b.right <= vw + 0.5 && b.bottom <= vh + 0.5,
    footerButtons: footerButtons.map((c) => ({ name: nameOf(c), el: desc(c), id: c.getAttribute("data-audit-id") ? Number(c.getAttribute("data-audit-id")) : null, x: A.r2(c.getBoundingClientRect().left), y: A.r2(c.getBoundingClientRect().top), w: A.r2(c.getBoundingClientRect().width), h: A.r2(c.getBoundingClientRect().height), radius: A.radiusOf(getComputedStyle(c)), fs: A.px(getComputedStyle(c).fontSize), filled: (() => {
      const own = A.ownBg(c);
      return !!own && own.a > 0.5;
    })(), disabled: c.disabled })),
    close: (() => {
      const c = dialog.querySelector(".p-dialog-close-button, button[aria-label]");
      const all = [...dialog.querySelectorAll("button")].filter((x) => shown(x) && /إغلاق|close/i.test((x.getAttribute("aria-label") ?? "") + x.className));
      return all[0] ? { name: nameOf(all[0]), id: all[0].getAttribute("data-audit-id") ? Number(all[0].getAttribute("data-audit-id")) : null, w: A.r2(all[0].getBoundingClientRect().width), h: A.r2(all[0].getBoundingClientRect().height) } : null;
    })(),
    focusables: focusables.map((c) => ({ id: c.getAttribute("data-audit-id") ? Number(c.getAttribute("data-audit-id")) : null, name: nameOf(c), kind: A.interOf(c) })),
    active: document.activeElement ? A.desc(document.activeElement) : null,
    scrollY: window.scrollY
  };
}

// e2e/gates.ts
var SURFACE_SELECTOR = [
  ".stat-tile",
  ".chart-card",
  ".ledger-card",
  ".p-datatable-thead > tr > th",
  ".p-datatable-tbody > tr > td",
  "app-page-header",
  ".topbar",
  ".sidebar",
  ".form-section",
  ".card-hero",
  ".bento__widget:not(.bento__widget--bare)",
  ".key-value-list",
  ".empty-state",
  ".page-skeleton",
  ".p-paginator",
  ".p-inputtext",
  ".p-textarea",
  ".p-inputwrapper",
  ".p-dialog",
  ".p-menu",
  ".p-select-overlay"
].join(", ");
function measurePhoneTables() {
  const fadeOpaqueSide = (fade) => {
    const image = getComputedStyle(fade).backgroundImage;
    const direction = image.match(/^linear-gradient\(\s*(to (left|right)|-?[\d.]+deg)/);
    if (!direction) {
      return "none";
    }
    const towardLeft = direction[1] === "to left" || Math.abs(parseFloat(direction[1]) - 270) < 0.5;
    const colours = image.match(/rgba?\([^)]*\)/g) ?? [];
    const alpha = (colour) => parseFloat(colour.match(/,\s*([\d.]+)\s*\)$/)?.[1] ?? "1");
    const firstSide = towardLeft ? "right" : "left";
    if (alpha(colours[0] ?? "") > 0.99 && alpha(colours[1] ?? "") < 0.01) {
      return firstSide;
    }
    if (alpha(colours[0] ?? "") < 0.01 && alpha(colours[1] ?? "") > 0.99) {
      return firstSide === "right" ? "left" : "right";
    }
    return "none";
  };
  const firstRendered = (cells) => [...cells].find((cell) => getComputedStyle(cell).display !== "none");
  const isPinned = (cell) => {
    const style = getComputedStyle(cell);
    return style.position === "sticky" && style.insetInlineStart === "0px";
  };
  return [...document.querySelectorAll(".ledger-table")].map((card) => {
    const box = card.querySelector(".p-datatable-table-container");
    const first = firstRendered(card.querySelectorAll(".p-datatable-table thead th"));
    const firstBody = firstRendered(card.querySelectorAll(".p-datatable-table tbody tr:first-child > td"));
    const cs = first ? getComputedStyle(first) : null;
    const hint = card.querySelector(".ledger-table__scroll-hint");
    const visible = [...card.querySelectorAll(".ledger-table__fade")].filter((fade) => getComputedStyle(fade).opacity !== "0");
    const shadow = cs?.boxShadow?.match(/rgba?\([^)]*\)\s+(-?[\d.]+)px\s+-?[\d.]+px[^,]*inset/);
    const offset = shadow ? parseFloat(shadow[1]) : 0;
    const lastRow = card.querySelector(".p-datatable-table tbody tr:last-child > td");
    const lastRowStyle = lastRow ? getComputedStyle(lastRow) : null;
    return {
      scrolls: !!box && box.scrollWidth - box.clientWidth > 1,
      declared: card.dataset.phoneColumns ? card.dataset.phoneColumns.split(",") : null,
      applied: card.dataset.phoneFirst === "true",
      rendered: (card.dataset.columns ?? "").split(",").filter(Boolean),
      pinned: !!first && isPinned(first),
      bodyPinned: firstBody === void 0 ? null : isPinned(firstBody),
      firstWidth: first ? Math.round(first.getBoundingClientRect().width) : 0,
      fades: visible.length,
      hintVisible: !!hint && getComputedStyle(hint).display !== "none",
      dir: getComputedStyle(card).direction === "ltr" ? "ltr" : "rtl",
      fadePaint: visible.map((fade) => ({ edge: fade.classList.contains("ledger-table__fade--start") ? "start" : "end", opaque: fadeOpaqueSide(fade) })),
      divider: offset > 0 ? "left" : offset < 0 ? "right" : "none",
      lastRowLine: lastRowStyle ? parseFloat(lastRowStyle.borderBlockEndWidth) > 0 && !/,\s*0\)$/.test(lastRowStyle.borderBlockEndColor) : null
    };
  });
}
var PAGE_BLOCK_SELECTOR = [
  "app-data-table",
  "app-async-page",
  "app-section-nav",
  "form",
  "app-form-section",
  ".kpi-grid",
  "app-stat-tile",
  "app-chart-card"
].join(", ");

// e2e/audit/lib/runner.ts
var CONTENT_SELECTOR = "app-page-header, .error-state, .empty-state, .stat-tile, .form-section, .chat, .ledger-table, .chart-card, .card-hero, .key-value-list, .auth, form, .login, .error-page";
var stateFile = "";
var stateAt = 0;
var ensureSession = async (browser) => {
  if (stateFile && Date.now() - stateAt < 6 * 60 * 60 * 1e3) return stateFile;
  stateFile = await loginAndStore(browser);
  stateAt = Date.now();
  return stateFile;
};
var relogin = async (browser) => {
  stateFile = "";
  stateAt = 0;
  return ensureSession(browser);
};
function seedThemeInit() {
  const theme = sessionStorage.getItem("ui-audit.theme");
  if (theme === "light" || theme === "dark") {
    localStorage.setItem("naguib-selim.theme", theme);
  }
}
function recorderInit() {
  const w = window;
  if (w.__rec) return;
  const frames = [];
  const shifts = [];
  const RAW = /[a-z_]+\.[a-z0-9_]+(?:\.[a-z0-9_]+)+/;
  let lastText = "";
  let raw = false;
  let lastPath = "";
  const rec = { frames, shifts, stop: false };
  w.__rec = rec;
  const tick = () => {
    if (rec.stop === true) return;
    try {
      const main = document.querySelector("main");
      const text = main && main.innerText ? main.innerText : "";
      if (text !== lastText) {
        raw = RAW.test(text.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ""));
        lastText = text;
      }
      const path = location.pathname + location.search;
      if (path !== lastPath) lastPath = path;
      const root = document.querySelector("app-root");
      const links = document.querySelectorAll('link[rel="stylesheet"]');
      let sheets = 0;
      links.forEach((l) => {
        if (l.sheet) sheets++;
      });
      const mr = main ? main.getBoundingClientRect() : null;
      frames.push({
        t: Math.round(performance.now()),
        theme: document.documentElement.getAttribute("data-theme"),
        rs: document.readyState,
        root: root ? root.children.length : -1,
        sheets,
        sheetsTotal: links.length,
        len: text.length,
        head: text.replace(/\s+/g, " ").slice(0, 48),
        raw,
        sk: document.querySelectorAll(".skeleton").length,
        err: document.querySelectorAll(".error-state").length,
        path,
        mainTop: mr ? Math.round(mr.top * 10) / 10 : null,
        mainH: mr ? Math.round(mr.height * 10) / 10 : null,
        docH: document.documentElement.scrollHeight,
        scrollY: Math.round(window.scrollY),
        progress: !!document.querySelector(".topbar__progress--active"),
        overlays: document.querySelectorAll('.p-dialog, .p-menu, .p-select-overlay, [role="dialog"]').length
      });
    } catch {
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  try {
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        shifts.push({
          t: Math.round(e.startTime),
          v: Math.round(e.value * 1e5) / 1e5,
          hadRecentInput: e.hadRecentInput ?? false,
          src: (e.sources ?? []).slice(0, 3).map((s) => s.node && s.node.tagName ? `${s.node.tagName.toLowerCase()}.${[...s.node.classList].slice(0, 2).join(".")}` : "?")
        });
      }
    });
    po.observe({ type: "layout-shift", buffered: true });
  } catch {
  }
}
var readRecorder = (page) => page.evaluate(() => {
  const rec = window.__rec;
  if (!rec) return { frames: [], shifts: [] };
  rec.stop = true;
  return { frames: rec.frames, shifts: rec.shifts };
});
var collect = (page) => {
  const events = { console: [], pageErrors: [], failed: [], badResponses: [] };
  const started = Date.now();
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") events.console.push({ type: m.type(), text: m.text().slice(0, 400), at: Date.now() - started });
  });
  page.on("pageerror", (e) => events.pageErrors.push(String(e?.stack ?? e).slice(0, 600)));
  page.on("requestfailed", (r) => events.failed.push({ url: r.url().replace(BASE, ""), error: r.failure()?.errorText ?? "", method: r.method() }));
  page.on("response", (r) => {
    if (r.status() >= 400) events.badResponses.push({ url: r.url().replace(BASE, ""), status: r.status(), method: r.request().method() });
  });
  return events;
};
async function startScreencast(context, page, dir, everyMs = 80) {
  const { mkdirSync: mkdirSync3, writeFileSync: wf } = await import("node:fs");
  mkdirSync3(dir, { recursive: true });
  const cdp = await context.newCDPSession(page);
  const files = [];
  let last = 0;
  let first = 0;
  let n = 0;
  cdp.on("Page.screencastFrame", (ev) => {
    const now = Date.now();
    if (!first) first = now;
    if (now - last >= everyMs) {
      last = now;
      n++;
      const file = resolve3(dir, `f${String(n).padStart(3, "0")}_${now}.jpg`);
      wf(file, Buffer.from(ev.data, "base64"));
      files.push(file);
    }
    void cdp.send("Page.screencastFrameAck", { sessionId: ev.sessionId }).catch(() => void 0);
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 55, everyNthFrame: 1 });
  return {
    stop: async () => {
      await cdp.send("Page.stopScreencast").catch(() => void 0);
      return { files, first, last };
    }
  };
}
var settle = async (page, guard) => {
  const start = Date.now();
  let seen = false;
  for (let attempt = 0; attempt < 2 && !seen; attempt++) {
    try {
      await page.locator(CONTENT_SELECTOR).first().waitFor({ state: "attached", timeout: 25e3 });
      seen = true;
    } catch {
      if (attempt === 0) await page.waitForTimeout(2e3);
    }
  }
  const deadline = Date.now() + 9e3;
  let quietSince = 0;
  while (Date.now() < deadline) {
    if (guard.inFlight() === 0) {
      if (!quietSince) quietSince = Date.now();
      if (Date.now() - quietSince > 450) break;
    } else {
      quietSince = 0;
    }
    await page.waitForTimeout(90);
  }
  await page.evaluate(() => document.fonts.ready).catch(() => void 0);
  await page.waitForTimeout(450);
  return { contentAt: start, timedOut: !seen };
};
var installMeasureRuntime = (page) => page.evaluate(installRuntime).then(() => void 0);
async function visit(browser, route, vp, options = {}) {
  const state = await ensureSession(browser);
  const context = await browser.newContext({
    baseURL: BASE,
    locale: "ar-EG",
    timezoneId: "Africa/Cairo",
    // the STRING form, measured: `storageState: { path }` left this context
    // without cookies in Playwright 1.55.1 → every visit was anonymous → 401
    storageState: state,
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dpr,
    colorScheme: vp.theme,
    reducedMotion: "no-preference",
    serviceWorkers: "block"
  });
  await context.addInitScript((t) => sessionStorage.setItem("ui-audit.theme", t), vp.theme);
  await context.addInitScript(seedThemeInit);
  await context.addInitScript(recorderInit);
  const page = await context.newPage();
  const events = collect(page);
  const guard = await installGuard(page, options);
  const framesDir = options.framesDir ?? resolve3(OUT, "frames", `${route.replaceAll("/", "~") || "_root"}~${vp.name}`);
  const screencastHandle = options.frames ? await startScreencast(context, page, framesDir) : void 0;
  const navStart = Date.now();
  await page.goto(`/app/${route}${options.query ?? ""}`, { waitUntil: "commit" });
  const settled = await settle(page, guard);
  if (page.url().includes("/login")) {
    await context.close();
    if (options._retried) {
      throw new Error(`visit(${route}): bounced to /login twice \u2014 the session does not stick on ${page.url()}`);
    }
    console.log(`[session] ${route} bounced to ${page.url().replace(BASE, "")} \u2192 signing in again`);
    await relogin(browser);
    return visit(browser, route, vp, { ...options, _retried: true });
  }
  await installMeasureRuntime(page);
  const recorder = await readRecorder(page);
  const raw = await page.evaluate(measurePage, { theme: vp.theme });
  raw.phoneTables = await page.evaluate(measurePhoneTables).catch(() => null);
  let shot;
  let screencast;
  if (options.frames && screencastHandle) screencast = await screencastHandle.stop();
  if (options.shot) {
    await wholePageShot(page, vp, options.shot);
    shot = options.shot;
  }
  return { page, context, guard, events, raw, recorder, timing: { navStart, contentAt: settled.contentAt, settledAt: Date.now(), measuredAt: Date.now() }, url: page.url(), shot, screencast };
}
var saveJson = (path, data) => {
  writeFileSync(path, JSON.stringify(data));
};
async function wholePageShot(page, vp, path, maxHeight = 9e3) {
  await page.evaluate(() => document.fonts.ready).catch(() => void 0);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const h = Math.min(Math.max(vp.height, height), maxHeight);
  await page.setViewportSize({ width: vp.width, height: h });
  await page.waitForTimeout(450);
  await page.screenshot({ path, fullPage: false });
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.waitForTimeout(150);
  return { height, capped: height > maxHeight };
}
async function openContext(browser, vp, options = {}) {
  const state = await ensureSession(browser);
  const context = await browser.newContext({
    baseURL: BASE,
    locale: "ar-EG",
    timezoneId: "Africa/Cairo",
    storageState: state,
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dpr,
    colorScheme: vp.theme,
    reducedMotion: "no-preference",
    serviceWorkers: "block"
  });
  await context.addInitScript((t) => sessionStorage.setItem("ui-audit.theme", t), vp.theme);
  await context.addInitScript(seedThemeInit);
  await context.addInitScript(recorderInit);
  if (options.staticFromDisk) {
    const PUBLIC = resolve3(__dirname, "../../../public");
    await context.route(/\/app\/.+\.[a-z0-9]+(?:\?.*)?$/i, async (route) => {
      const file = resolve3(PUBLIC, `.${decodeURIComponent(new URL(route.request().url()).pathname)}`);
      if (existsSync2(file) && statSync(file).isFile()) await route.fulfill({ path: file }).catch(() => route.continue());
      else await route.continue();
    });
  }
  const page = await context.newPage();
  const events = collect(page);
  const guard = await installGuard(page, options);
  return { page, context, guard, events, hooks: options };
}

// e2e/audit/lib/states.ts
var SHELL_GET = /^\/(me|lookups|notifications\/poll|chat\/poll|dashboard\/layout)$/;
var ALL = ["may_spend", "may_manage_treasury", "may_approve_custody", "may_create_custody", "may_transfer_custody", "may_direct_spend", "may_manage_expense_items", "may_view_all_records", "may_view_all_expenses", "may_manage_users", "may_manage_settings", "may_manage_social_cases", "may_review_social_case", "may_add_comments", "owns_custody", "is_supervisor", "is_agent", "is_manager", "is_accountant", "is_researcher"];
var meOverride = (profile) => async (route, path) => {
  if (path !== "/me") return false;
  const real = await route.fetch();
  const json = await real.json();
  json.data.abilities = Object.fromEntries(ALL.map((k) => [k, profile.on.includes(k)]));
  json.data.roles = profile.roles;
  json.data.permissions = profile.permissions;
  await route.fulfill({ response: real, json });
  return true;
};
var emptyJson = (json) => {
  if (!json || typeof json !== "object") return;
  if (Array.isArray(json.data)) {
    json.data = [];
    if (json.meta) json.meta = { ...json.meta, total: 0, last_page: 1, from: null, to: null, summary: void 0 };
    return;
  }
  const walk = (o, depth) => {
    if (!o || typeof o !== "object" || depth > 3) return;
    for (const [k, v] of Object.entries(o)) {
      if (Array.isArray(v)) {
        if (v.length && typeof v[0] === "object") o[k] = [];
      } else if (v && typeof v === "object") walk(v, depth + 1);
    }
  };
  walk(json.data, 0);
  if (json.meta) json.meta = { ...json.meta, total: 0, last_page: 1, from: null, to: null, summary: void 0 };
};
var listOverride = (edit, match = () => true) => async (route, path) => {
  if (SHELL_GET.test(path) || !match(path)) return false;
  let real;
  try {
    real = await route.fetch();
  } catch {
    return false;
  }
  if (!(real.headers()["content-type"] ?? "").includes("json")) {
    await route.fulfill({ response: real });
    return true;
  }
  const json = await real.json();
  if (!json || typeof json !== "object") {
    await route.fulfill({ response: real, json });
    return true;
  }
  const changed = edit(json, path);
  if (changed === false) {
    await route.fulfill({ response: real });
    return true;
  }
  await route.fulfill({ response: real, json });
  return true;
};
var failApi = () => {
  let armed = true;
  const hits = [];
  return {
    hits,
    disarm: () => {
      armed = false;
    },
    handler: async (route, path) => {
      if (!armed || SHELL_GET.test(path)) return false;
      hits.push(path);
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "\u0645\u062D\u0627\u0643\u0627\u0629 \u062E\u0637\u0623 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645 (\u062A\u062F\u0642\u064A\u0642 \u0627\u0644\u0648\u0627\u062C\u0647\u0629)" }) });
      return true;
    }
  };
};
var snap = async (page) => {
  await installMeasureRuntime(page);
  const s = await page.evaluate(() => {
    const main = document.querySelector("main");
    const text = (main?.innerText ?? "").replace(/\s+/g, " ");
    let h = 0;
    for (let i = 0; i < text.length; i++) h = h * 31 + text.charCodeAt(i) | 0;
    const A = window.__uiAudit;
    const expanded = {};
    const checked = {};
    for (const el of document.querySelectorAll("[aria-expanded]")) expanded[A.desc(el)] = el.getAttribute("aria-expanded");
    for (const el of document.querySelectorAll("input[type=checkbox], input[type=radio]")) checked[A.desc(el)] = el.checked;
    const pager = document.querySelector(".p-paginator");
    const report = pager?.querySelector(".p-paginator-current");
    return {
      url: location.pathname + location.search,
      hash: h,
      len: text.length,
      rows: [...document.querySelectorAll(".p-datatable-tbody > tr")].filter((tr) => tr.querySelectorAll("td").length >= 4).length,
      pager: pager ? (pager.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80) : null,
      report: report ? (report.textContent ?? "").replace(/\s+/g, " ").trim() : null,
      toasts: [...document.querySelectorAll(".toast-host__item")].map((t) => (t.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 120)),
      empty: [...document.querySelectorAll("main .empty-state")].map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 200)),
      errors: [...document.querySelectorAll("main .error-state, .error-state--page")].map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 200)),
      active: document.activeElement && document.activeElement !== document.body ? A.desc(document.activeElement) : "body",
      expanded,
      checked,
      chips: [...document.querySelectorAll(".table-filters__chip")].map((c) => (c.textContent ?? "").replace(/\s+/g, " ").trim()),
      statusChip: [...document.querySelectorAll(".filter-chips__chip--active")].map((c) => (c.textContent ?? "").replace(/\s+/g, " ").trim())[0] ?? null,
      title: (document.querySelector("main .page-header__title")?.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80)
    };
  });
  return { ...s, overlays: await page.evaluate(overlaysNow) };
};
var diff = (a, b) => {
  const out = [];
  if (a.url !== b.url) out.push(`address \u2192 ${b.url}`);
  if (a.rows !== b.rows) out.push(`rows ${a.rows} \u2192 ${b.rows}`);
  if (a.pager !== b.pager) out.push(`pager "${a.pager}" \u2192 "${b.pager}"`);
  if (a.title !== b.title) out.push(`title "${a.title}" \u2192 "${b.title}"`);
  if (JSON.stringify(a.expanded) !== JSON.stringify(b.expanded)) out.push(`aria-expanded changed: ${Object.entries({ ...a.expanded, ...b.expanded }).filter(([k, v]) => b.expanded[k] !== v || a.expanded[k] !== b.expanded[k]).map(([k]) => `${k}: ${a.expanded[k]} \u2192 ${b.expanded[k]}`).join("; ")}`);
  if (JSON.stringify(a.checked) !== JSON.stringify(b.checked)) out.push("a checkbox / radio changed");
  if (JSON.stringify(a.chips) !== JSON.stringify(b.chips)) out.push(`filter chips ${JSON.stringify(a.chips)} \u2192 ${JSON.stringify(b.chips)}`);
  if (a.statusChip !== b.statusChip) out.push(`status chip "${a.statusChip}" \u2192 "${b.statusChip}"`);
  for (const t of b.toasts) if (!a.toasts.includes(t)) out.push(`toast "${t}"`);
  for (const e of b.empty) if (!a.empty.includes(e)) out.push(`empty state "${e.slice(0, 80)}"`);
  for (const e of b.errors) if (!a.errors.includes(e)) out.push(`error state "${e.slice(0, 80)}"`);
  const oa = a.overlays.map((o) => `${o.type}:${o.el}`);
  const ob = b.overlays.map((o) => `${o.type}:${o.el}`);
  if (JSON.stringify(oa) !== JSON.stringify(ob)) out.push(`overlays [${oa.join(", ")}] \u2192 [${ob.join(", ")}]`);
  if (a.hash !== b.hash && !out.some((x) => /^(rows|pager|overlays|empty state|error state|address)/.test(x))) out.push(`main text changed (${a.len} \u2192 ${b.len} chars)`);
  return out;
};
var shootJpeg = async (page, path) => {
  await page.screenshot({ path, type: "jpeg", quality: 55 }).catch(() => void 0);
};
var settleFast = async (page, guard) => {
  try {
    await page.locator("app-page-header, .error-state, .empty-state, .ledger-table, .form-section, .stat-tile, .chat, form").first().waitFor({ state: "attached", timeout: 2e4 });
  } catch {
    await page.waitForTimeout(500);
  }
  const deadline = Date.now() + 6e3;
  let quiet = 0;
  while (Date.now() < deadline) {
    quiet = guard.inFlight() === 0 ? quiet + 50 : 0;
    if (quiet >= 250) break;
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(120);
};
var gotoSettle = async (page, url, guard) => {
  const target = url.startsWith("http") ? url : url.startsWith("/app/") ? `${BASE}${url}` : `${BASE}/app/${url}`;
  await page.goto(target, { waitUntil: "commit" });
  await settle(page, guard);
  await installMeasureRuntime(page);
};
var closeAll = async (page) => {
  for (let i = 0; i < 4; i++) {
    const open = await page.evaluate(overlaysNow);
    if (!open.some((o) => o.type !== "tooltip")) return;
    const panel = open.find((o) => o.type === "panel");
    if (panel) {
      const toggles = ["app-table-filters button.p-button", "app-table-views button.p-button", ".notification-bell > button"];
      let closed = false;
      for (const sel of toggles) {
        const b = page.locator(sel).first();
        if (await b.count() && await b.getAttribute("aria-expanded") !== null) {
          await b.click({ timeout: 1200 }).catch(() => void 0);
          closed = true;
          break;
        }
      }
      await page.waitForTimeout(250);
      if (!closed || (await page.evaluate(overlaysNow)).some((o) => o.type === "panel")) {
        await page.mouse.click(3, 70).catch(() => void 0);
        await page.waitForTimeout(250);
      }
      continue;
    }
    if (open.some((o) => o.type === "dialog")) {
      const close = open.find((o) => o.type === "dialog" && o.close)?.close;
      if (close) {
        await page.mouse.click(close.x + close.w / 2, close.y + close.h / 2).catch(() => void 0);
      } else {
        await page.keyboard.press("Escape");
      }
    } else {
      await page.keyboard.press("Escape");
    }
    await page.waitForTimeout(250);
    const still = await page.evaluate(overlaysNow);
    if (still.some((o) => o.type !== "tooltip")) {
      await page.mouse.click(3, 3).catch(() => void 0);
      await page.waitForTimeout(250);
    }
  }
};
export {
  BASE,
  CONTENT_SELECTOR,
  EMAIL,
  FRONTEND,
  MOCK_MESSAGE,
  OUT,
  PAGES,
  PASSWORD,
  SHELL_GET,
  THEME_KEY,
  VIEWPOINTS,
  boxOfId,
  closeAll,
  dialogNow,
  diff,
  emptyJson,
  ensureSession,
  enumerateTargets,
  failApi,
  fileSafe,
  focusNow,
  genericWriteAnswer,
  gotoSettle,
  grouped,
  installGuard,
  installMeasureRuntime,
  isWrite,
  listOverride,
  loginAndStore,
  mark,
  meOverride,
  measurePage,
  openContext,
  overlaysNow,
  parseLog,
  readLogText,
  readRecorder,
  recorderInit,
  relogin,
  saveJson,
  seedThemeInit,
  settle,
  settleFast,
  shootJpeg,
  sinceMarker,
  snap,
  tally,
  visit,
  vpByName,
  wholePageShot
};
