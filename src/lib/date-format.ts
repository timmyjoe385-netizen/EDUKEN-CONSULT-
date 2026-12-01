export type DateDisplayStyle = 'date' | 'datetime';

/** Format server timestamps in Nigeria time without changing their stored UTC value. */
export function formatNigeriaDate(value?: string | number | Date | null, style: DateDisplayStyle = 'datetime'): string {
  if (value === null || value === undefined || value === '') return '';
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const options: Intl.DateTimeFormatOptions = style === 'date'
    ? { day: 'numeric', month: 'long', year: 'numeric' }
    : { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true };
  return new Intl.DateTimeFormat('en-NG', { ...options, timeZone: 'Africa/Lagos' }).format(date);
}
