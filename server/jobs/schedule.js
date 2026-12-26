import config from '../config.js';

/** Jobs of this server, with the hours between two runs. */
export const getSchedule = () => [
  { name: 'fundraisings', hours: 12 },
  { name: 'mail', hours: 1 },
  { name: 'payments', hours: 0.25 },
  { name: 'einvoices', hours: 1 },
  { name: 'retention', hours: 24 },
  { name: 'sci', hours: 12 },
  { name: 'legalrates', hours: 24 },
  // The banks accept a few readings a day
  ...(config.bankSync.application ? [{ name: 'bank', hours: 8 }] : []),
  ...(config.backup.directory ? [{ name: 'backup', hours: 24 }] : [])
];
