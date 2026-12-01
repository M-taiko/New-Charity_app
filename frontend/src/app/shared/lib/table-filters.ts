/**
 * Table-driven filters (Task6 T6-30): pages stop building filter bars. A page
 * passes column definitions — or receives them from the API's `meta.filters` —
 * and the table draws the filter UI and runs it. All JSON, no page-specific
 * shapes.
 */

export type TableFilterType =
  | 'text'
  | 'select'
  | 'multiselect'
  | 'boolean'
  | 'number-range'
  | 'date-range'
  | 'month'
  | 'lookup'
  | 'custom';

export interface TableFilterOption {
  value: unknown;
  label: string;
}

export interface TableFilterDef {
  /** query key, e.g. "status" — also the URL key filter[status]=… */
  key: string;
  /** i18n key */
  label: string;
  type: TableFilterType;
  /** column field it relates to (default = key) */
  field?: string;
  /** static options */
  options?: TableFilterOption[];
  /** derive options: from the loaded rows, a named lookup, or API meta */
  optionsFrom?: 'rows' | 'lookup:<name>' | 'meta';
  /** initial value (applied until the user changes it) */
  default?: unknown;
  /** keep in URL/state but do not render a control */
  hidden?: boolean;
  order?: number;
}

/** a filter's current value: text, values array, {min,max}, {from,to} or boolean */
export type TableFilterValue = string | unknown[] | { min?: number; max?: number } | { from?: string; to?: string } | boolean | null;

/** what the table emits and what the server receives (T6-30 contract) */
export interface TableQuery {
  page: number;
  perPage: number;
  sort: string;
  q: string;
  filters: Record<string, unknown>;
}

export function isFilterActive(value: TableFilterValue | undefined): boolean {
  if (value === undefined || value === null || value === '') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some((v) => v !== undefined && v !== null && v !== '');
  }
  if (typeof value === 'boolean') {
    return value !== null;
  }
  return true;
}

/** number of active filters (for the badge) */
export function activeFilterCount(filters: Record<string, TableFilterValue | undefined>, defs: TableFilterDef[]): number {
  return defs.filter((d) => !d.hidden && isFilterActive(filters[d.key])).length;
}

/** the default filter state from definitions */
export function defaultFilterValues(defs: TableFilterDef[]): Record<string, TableFilterValue | undefined> {
  const out: Record<string, TableFilterValue | undefined> = {};
  for (const def of defs) {
    out[def.key] = def.default as TableFilterValue | undefined;
  }
  return out;
}

/**
 * The generic static-mode filter engine: null-safe, dot-path aware,
 * locale-aware text compare. One implementation of contains / equals / in /
 * range / date-range / boolean for every static table.
 */
export function filterRows<T>(rows: readonly T[], filters: Record<string, TableFilterValue | undefined>, defs: readonly TableFilterDef[]): T[] {
  const active = defs.filter((d) => isFilterActive(filters[d.key]));
  if (active.length === 0) {
    return [...rows];
  }
  return rows.filter((row) => active.every((def) => rowMatches(row, filters[def.key], def)));
}

function rowMatches(row: unknown, value: TableFilterValue | undefined, def: TableFilterDef): boolean {
  const cell = fieldValue(row, def.field ?? def.key);
  switch (def.type) {
    case 'text':
      return textOf(cell).includes(String(value).trim().toLowerCase());
    case 'select':
    case 'lookup':
      return equalsLoose(cell, value);
    case 'multiselect':
      return Array.isArray(value) && value.some((v) => equalsLoose(cell, v));
    case 'boolean':
      return Boolean(cell) === Boolean(value);
    case 'number-range': {
      const range = value as { min?: number; max?: number } | undefined;
      const n = Number.parseFloat(String(cell ?? ''));
      if (!Number.isFinite(n)) {
        return false;
      }
      if (range?.min !== undefined && range.min !== null && n < range.min) {
        return false;
      }
      if (range?.max !== undefined && range.max !== null && n > range.max) {
        return false;
      }
      return true;
    }
    case 'date-range': {
      const range = value as { from?: string; to?: string } | undefined;
      const date = String(cell ?? '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }
      if (range?.from && date < range.from) {
        return false;
      }
      if (range?.to && date > range.to) {
        return false;
      }
      return true;
    }
    case 'month': {
      // W2 (round 6): a month is YYYY-MM. The cell is a full date (or a month); the value is a month,
      // or a range of months. Compared on the month alone — before, a full date was required of the
      // value, so a month filter removed every row.
      const month = String(cell ?? '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(month)) {
        return false;
      }
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        const range = value as { from?: string; to?: string };
        const from = range.from?.slice(0, 7);
        const to = range.to?.slice(0, 7);
        return (!from || month >= from) && (!to || month <= to);
      }
      return month === String(value ?? '').slice(0, 7);
    }
    default:
      return true;
  }
}

function textOf(value: unknown): string {
  if (value === null || value === undefined || typeof value === 'object') {
    return '';
  }
  return String(value).toLowerCase();
}

function equalsLoose(a: unknown, b: unknown): boolean {
  return String(a) === String(b);
}

/** dot-path lookup: "agent.name" → row.agent?.name */
export function fieldValue(row: unknown, field: string): unknown {
  return field.split('.').reduce<unknown>((acc, part) => {
    if (acc !== null && acc !== undefined && typeof acc === 'object') {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, row);
}

/** derive filter definitions from columns + row values (autoFilters, T6-30) */
export function deriveFilters(columns: readonly { field: string; header: string; sortable?: boolean; numeric?: boolean }[], rows: readonly unknown[]): TableFilterDef[] {
  const defs: TableFilterDef[] = [];
  for (const col of columns) {
    if (col.field === 'actions') {
      continue;
    }
    const values = rows.map((r) => fieldValue(r, col.field));
    const nonNull = values.filter((v) => v !== null && v !== undefined);
    if (nonNull.length === 0) {
      continue;
    }
    const allNumbers = nonNull.every((v) => typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(String(v)));
    const allDates = nonNull.every((v) => /^\d{4}-\d{2}-\d{2}/.test(String(v)));
    // a yes/no column is a yes/no filter. As a select of its values it offered "true"
    const allBooleans = nonNull.every((v) => typeof v === 'boolean');
    // W18 (round 6, F-098): a column whose every value is an { id, name } object used to
    // stringify into «[object Object]» options — it filters by id and shows the name
    const isIdName = (v: unknown): v is { id: string | number; name: string } =>
      typeof v === 'object' && v !== null && 'id' in (v as Record<string, unknown>) && 'name' in (v as Record<string, unknown>);
    const objects = nonNull.filter(isIdName);
    if (objects.length === nonNull.length && nonNull.length > 0) {
      const seen = new Map<string | number, string>();
      for (const v of objects) {
        if (!seen.has(v.id)) seen.set(v.id, v.name);
      }
      const options = [...seen.entries()].map(([id, name]) => ({ value: id, label: name }));
      if (options.length > 0 && options.length <= 12) {
        defs.push({ key: `${col.field}.id`, label: col.header, type: 'select', options, order: defs.length });
        continue;
      }
      defs.push({ key: col.field, label: col.header, type: 'text', order: defs.length });
      continue;
    }
    if (allBooleans) {
      defs.push({ key: col.field, label: col.header, type: 'boolean', order: defs.length });
    } else if (allNumbers && !allDates) {
      defs.push({ key: col.field, label: col.header, type: 'number-range', order: defs.length });
    } else if (allDates) {
      defs.push({ key: col.field, label: col.header, type: 'date-range', order: defs.length });
    } else {
      const distinct = [...new Set(nonNull.map((v) => String(v)))];
      if (distinct.length > 0 && distinct.length <= 12) {
        defs.push({
          key: col.field,
          label: col.header,
          type: 'select',
          options: distinct.sort((a, b) => a.localeCompare(b, 'ar')).map((v) => ({ value: v, label: v })),
          order: defs.length,
        });
      } else {
        defs.push({ key: col.field, label: col.header, type: 'text', order: defs.length });
      }
    }
  }
  return defs;
}

/**
 * meta.filters from the API → TableFilterDef[] (T7-07). The server is the
 * single source of truth: whatever allowlist the endpoint declares is what
 * the table renders. Unknown types degrade to a text filter, never break.
 */
export function apiFilterDefs(
  meta: { filters?: { key: string; label: string; type?: string; field?: string; options?: TableFilterOption[] }[] } | null | undefined,
): TableFilterDef[] {
  if (!meta?.filters) {
    return [];
  }
  const KNOWN: readonly TableFilterType[] = ['text', 'select', 'multiselect', 'boolean', 'number-range', 'date-range', 'month', 'lookup'];
  return meta.filters.map((def) => ({
    key: def.key,
    label: def.label,
    type: (KNOWN as readonly string[]).includes(def.type ?? '') ? (def.type as TableFilterType) : 'text',
    field: def.field,
    options: def.options,
  }));
}

/**
 * Serialize the active filter values as the `filter[key]=…` query params of
 * the T6-30/T7-07 server contract: scalars ride filter[key], ranges become
 * filter[key][min|max] / filter[key][from|to], arrays join with commas.
 * Empty values never reach the URL.
 */
export function filterParams(filters: Record<string, unknown> | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!filters) {
    return out;
  }
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    if (Array.isArray(value)) {
      const joined = value.filter((v) => v !== undefined && v !== null && v !== '').map(String).join(',');
      if (joined !== '') {
        out[`filter[${key}]`] = joined;
      }
      continue;
    }
    if (typeof value === 'object') {
      const bag = value as Record<string, unknown>;
      for (const part of ['min', 'max', 'from', 'to']) {
        if (bag[part] !== undefined && bag[part] !== null && bag[part] !== '') {
          out[`filter[${key}][${part}]`] = String(bag[part]);
        }
      }
      continue;
    }
    out[`filter[${key}]`] = String(value);
  }
  return out;
}

/** the keys of the address that say what a list shows: the search, the page, the page size and the sort */
const LIST_ADDRESS_KEYS: ReadonlySet<string> = new Set(['q', 'page', 'per_page', 'sort']);
/** the table's filters ride the address as filter[key] (and filter[key][part] for ranges) */
const FILTER_ADDRESS_PREFIX = 'filter[';

/** the list state as the address carries it (W2, round 6) */
export interface ListAddress {
  readonly q: string;
  /** 1 when the address names no page */
  readonly page: number;
  /** null when the address names no page size (the table's own default stands) */
  readonly perPage: number | null;
  /** '' when the address names no sort */
  readonly sort: string;
}

/** read the list state from a route's query params */
export function readListAddress(params: Record<string, unknown>): ListAddress {
  const q = typeof params.q === 'string' ? params.q : '';
  const page = Number.parseInt(String(params.page ?? ''), 10);
  const perPage = Number.parseInt(String(params.per_page ?? ''), 10);
  const sort = typeof params.sort === 'string' ? params.sort : '';
  return {
    q: q.trim(),
    page: Number.isFinite(page) && page > 1 ? page : 1,
    perPage: Number.isFinite(perPage) && perPage > 0 ? perPage : null,
    sort,
  };
}

/**
 * Rebuild the query params of a list's address (W2, round 6): the list's own keys — q, page, per_page,
 * sort and every filter[…] — are dropped from what the address has now and added back as the list
 * shows it, so a key that no longer applies LEAVES the address. Every other parameter stays.
 * The default page, the default page size and "no sort" are not written.
 */
export function rebuildListParams(
  current: Record<string, unknown>,
  list: { readonly q: string; readonly page: number; readonly perPage: number; readonly defaultPerPage: number; readonly sort: string; readonly filters: Record<string, unknown> },
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(current)) {
    if (LIST_ADDRESS_KEYS.has(key) || key.startsWith(FILTER_ADDRESS_PREFIX)) {
      continue;
    }
    out[key] = Array.isArray(value) ? value.join(',') : String(value);
  }
  if (list.q.trim() !== '') {
    out.q = list.q.trim();
  }
  if (list.page > 1) {
    out.page = String(list.page);
  }
  if (list.perPage !== list.defaultPerPage) {
    out.per_page = String(list.perPage);
  }
  if (list.sort !== '') {
    out.sort = list.sort;
  }
  return { ...out, ...filterParams(list.filters) };
}
