import { RuleError } from './errors.js';

export function prepareBic(value) {
  const bic = String(value ?? '').replace(/\s+/g, '').toUpperCase() || undefined;
  if (bic && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic)) {
    throw new RuleError('bic', 'The BIC is not valid.');
  }
  return bic;
}
