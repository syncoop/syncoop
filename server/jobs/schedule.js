import config from '../config.js';

const HOUR = 3600000;
const FIRST = 60000; // The server starts first

/** Time before the next run, from { done, started }: the last success, or the first start of the server with this job. */
export function getDelay({ done, started } = {}, hours, now = Date.now()) {
  const last = done || started || new Date(now);
  return Math.min(Math.max(last.getTime() + hours * HOUR - now, FIRST), hours * HOUR);
}

/** Jobs of this server, with the hours between two runs. */
export const getSchedule = () => [
  { name: 'fundraisings', hours: 12 },
  { name: 'mail', hours: 1 },
  { name: 'payments', hours: 0.25 },
  { name: 'einvoices', hours: 1 },
  { name: 'retention', hours: 24 },
  { name: 'sci', hours: 12 },
  { name: 'legalrates', hours: 24 },
  // These ones do nothing without an active module. The banks accept a few readings a day
  { name: 'agencyNotices', hours: 15 / 60 },
  { name: 'social', hours: 5 / 60 },
  { name: 'pictures', hours: 1 },
  { name: 'bank', hours: 8 },
  { name: 'drives', hours: 1 },
  { name: 'calendars', hours: 1 },
  { name: 'meters', hours: 24 },
  ...(config.backup.directory ? [{ name: 'backup', hours: 24 }] : [])
];
