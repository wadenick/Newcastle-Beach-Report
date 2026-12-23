const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const offsetFormat = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', timeZoneName: 'shortOffset' });
const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' });

export function observationTimestamp(text) {
  const match = text?.match(/(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)\s*[-·]\s*(\d{1,2})\s+([a-z]{3,})\s+(\d{4})/i);
  if (!match) return null;
  const [, hourText, minuteText, period, dayText, monthText, yearText] = match;
  const hour = Number(hourText);
  const minute = Number(minuteText ?? 0);
  const month = months.indexOf(monthText.slice(0, 3).toLowerCase());
  const day = Number(dayText);
  const year = Number(yearText);
  if (hour < 1 || hour > 12 || minute > 59 || month < 0 || day < 1 || day > 31) return null;
  const local = Date.UTC(year, month, day, hour % 12 + (period.toLowerCase() === 'pm' ? 12 : 0), minute);
  const calendarDate = new Date(local);
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month || calendarDate.getUTCDate() !== day) return null;
  const offsetName = offsetFormat.formatToParts(new Date(local)).find(part => part.type === 'timeZoneName')?.value;
  const offset = Number(offsetName?.match(/GMT([+-]\d+)/)?.[1]);
  if (!Number.isFinite(offset)) return null;
  const timestamp = local - offset * 3600000;
  return new Date(timestamp).toISOString();
}

export function observationAge(beach, now = Date.now()) {
  const timestamp = beach.observedAt || observationTimestamp(beach.lastUpdatedText);
  const time = Date.parse(timestamp);
  if (!Number.isFinite(time) || time > now + 60000) return null;
  return Math.max(0, Math.floor((now - time) / 60000));
}

export function formatObservationAge(minutes) {
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  if (minutes <= 90) return `${minutes} min ago`;
  const hours = Math.round(minutes / 30) / 2;
  return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
}

export function observationIsFresh(beach, now = Date.now()) {
  const timestamp = beach.observedAt || observationTimestamp(beach.lastUpdatedText);
  const time = Date.parse(timestamp);
  const age = observationAge(beach, now);
  return age !== null && age < 300 && dateFormat.format(new Date(time)) === dateFormat.format(new Date(now));
}
