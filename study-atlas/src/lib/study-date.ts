// Date-fns calendar functions use local time. Construct the same civil date on UTC and IST hosts.
export function studyDate(instant = new Date()) {
  const key = new Date(instant.getTime() + 330 * 60000)
    .toISOString()
    .slice(0, 10);
  return new Date(key + "T00:00:00");
}
