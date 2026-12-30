/**
 * W22 (round 6, F-164): one date format on screen (dd/mm/yy everywhere, the lists'
 * format, set as the PrimeNG translation default) and ISO on the wire — every page
 * that binds a `Date` model converts at its edge with this one helper.
 */
export function toIsoDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  // an ISO string already names its day — no timezone may move it
  if (typeof value === 'string' && ISO_DAY.test(value)) {
    return value.slice(0, 10);
  }
  const date = value instanceof Date ? value : new Date(value as string | number);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  // the picker answers with LOCAL midnight: through toISOString() that is the
  // day before, anywhere east of Greenwich
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${month}-${day}`;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;

/** one Date per day, for as long as the app lives */
const DATES = new Map<string, Date>();

/**
 * The picker's side of the edge: an ISO string (or empty) in, a Date (or null) out.
 *
 * Templates call this in a binding (`[ngModel]="isoToDate(…)"`), so the same day
 * must be the SAME object: a new Date on every change detection is a new model
 * value every time, and ngModel answered each with another round — the page froze.
 */
export function isoToDate(value: unknown): Date | null {
  const day = toIsoDate(value);
  if (day === null) {
    return null;
  }
  let date = DATES.get(day);
  if (!date) {
    const [year = 0, month = 1, dayOfMonth = 1] = day.split('-').map(Number);
    date = new Date(year, month - 1, dayOfMonth);
    DATES.set(day, date);
  }
  return date;
}
