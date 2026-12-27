import { randomBytes } from 'node:crypto';
import { MulterError } from 'multer';
import logger from '../logger.js';

const DUPLICATE_KEY = 11000;

/** Reason of a failure which can be given to the client, or undefined: the other ones could reveal how the server works, or the data. */
function getReason(error) {
  if (error?.isJoi) {
    // Its other properties contain what was sent, such as a password
    return { status: 400, message: error.message };
  }
  if (error instanceof MulterError) {
    return error.code === 'LIMIT_FILE_SIZE' ? { status: 413, message: 'The file is too large.', code: 'file_too_large' } : { status: 400, message: error.message };
  }
  if (error?.code === DUPLICATE_KEY) {
    return { status: 422, message: 'This value is already used.', code: error.keyPattern?.username || error.keyPattern?.['contact.email'] ? 'user_exists' : 'duplicate' };
  }
  if (error?.type === 'entity.too.large') {
    return { status: 413, message: 'The request is too large.' };
  }
  if (error?.type === 'entity.parse.failed') {
    return { status: 400, message: 'The request is not valid.' };
  }
  if (Number.isInteger(error?.status)) {
    const { status, code, field, estates, details } = error;
    return { status, message: error.message, code, field, estates, details };
  }
  return undefined;
}

/**
 * Send a failure to the client. The errors with their own status are expected ones: they are given with their message.
 */
export function sendError(res, error) {
  const reason = getReason(error);
  if (reason) {
    const { status, ...values } = reason;
    return res.status(status).json(values);
  }
  // The user can give the reference, to find the error in the logs. Only the pattern of the address: the values can be secrets
  const reference = randomBytes(4).toString('hex');
  logger.error('Unexpected error ' + reference, { reference, method: res.req?.method, route: res.req?.route?.path });
  logger.error(error);
  return res.status(500).json({ message: 'Unexpected error (' + reference + ').', reference });
}
