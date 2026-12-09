/**
 * Day keys ("YYYY-MM-DD") in the phone's own time zone. A day starts at the kid's local
 * midnight, not at midnight UTC (toISOString), which would split the day hours off for
 * anyone outside UTC.
 */
export function localDayKey(date: Date | number = new Date()): string {
  const d = new Date(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "YYYY-MM" of the local month. */
export function localMonthKey(date: Date | number = new Date()): string {
  return localDayKey(date).slice(0, 7);
}
