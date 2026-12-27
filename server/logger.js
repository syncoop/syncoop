const isSilent = process.env.NODE_ENV === 'test';

/** On the console, which the hosting keeps: the errors and the warnings on its error output. An error is shown with its stack. */
const log = (level) => (message, ...details) => {
  if (!isSilent) {
    console[level](new Date().toISOString(), level.toUpperCase(), message, ...details.filter((detail) => detail !== undefined));
  }
};

export default { debug: log('debug'), info: log('info'), warn: log('warn'), error: log('error') };
