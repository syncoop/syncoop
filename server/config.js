const tokenSecret = process.env.TOKEN_SECRET;
if (!tokenSecret) {
  throw new Error('The TOKEN_SECRET environment variable is required, see .env.example.');
}

/** SMTP server used to send the emails, optional. */
export function getSmtpSettings(env) {
  if (!env.SMTP_HOST) {
    return undefined;
  }
  const port = Number(env.SMTP_PORT) || 587;
  const settings = { host: env.SMTP_HOST, port, secure: port === 465 };
  if (env.SMTP_USER) {
    settings.auth = { user: env.SMTP_USER, pass: env.SMTP_PASSWORD };
    // Never send the password on a connection which is not encrypted
    settings.requireTLS = true;
  }
  return settings;
}

export default {
  websiteRoot: process.env.WEBSITE_ROOT || 'http://localhost:8080',
  tokenSecret: tokenSecret,
  timeZone: process.env.TIME_ZONE || 'Europe/Paris', // Of the dates written in the emails
  email: {
    enabled: true,
    from: process.env.EMAIL_FROM || 'noreply@syncoop.org',
    smtp: getSmtpSettings(process.env)
  },
  upload: {
    directory: process.env.UPLOAD_DIRECTORY || 'uploads/',
    maxbytes: 10485760, // 10MB
    categories: ['contracts','condominium_rules','sketches','immatriculation','diagnostics', 'general_assemblies', 'fundraisings', 'rentals', 'taxes']
  },
  frontend: {
    pdf: {
      fundraising: '/pdf/condominium/:condoid/fundraising/:fundraisingid/:estateid?split=:splitindex',
      receipt: '/pdf/condominium/:condoid/receipt/:callid',
      taxsummary: '/pdf/condominium/:condoid/income/:year',
      ledger: '/pdf/condominium/:condoid/accounting/exercise/:exerciseid/ledger',
      balance: '/pdf/condominium/:condoid/accounting/exercise/:exerciseid/balance',
      minutes: '/pdf/condominium/:condoid/meeting/:assemblyid/minutes',
      convocation: '/pdf/condominium/:condoid/meeting/:assemblyid/convocation',
      attendancesheet: '/pdf/condominium/:condoid/meeting/:assemblyid/attendance'
    }
  }
}
