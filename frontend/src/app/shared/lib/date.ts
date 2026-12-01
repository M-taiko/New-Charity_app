/**
 * W22 (round 6, F-164): one date format on screen (dd/mm/yy everywhere, the lists'
 * format, set as the PrimeNG translation default) and ISO on the wire — every page
 * that binds a `Date` model converts at its edge with this one helper.
 */
export function toIsoDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value as string | number);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

/** the picker's side of the edge: an ISO string (or empty) in, a Date (or null) out */
export function isoToDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const date = new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? null : date;
}
