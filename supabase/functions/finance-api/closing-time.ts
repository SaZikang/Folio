/** All daily valuations use Malaysia time, independent of the viewing device. */
export function malaysiaDay(now: Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function closingTimestamp(day: string) {
  return Date.parse(`${day}T23:59:00+08:00`);
}
export function openingTimestamp(day: string) {
  return Date.parse(`${day}T00:00:00+08:00`);
}
