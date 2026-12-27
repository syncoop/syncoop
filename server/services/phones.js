import libphonenumber from 'google-libphonenumber';

const { PhoneNumberFormat, PhoneNumberType, PhoneNumberUtil } = libphonenumber;
const util = PhoneNumberUtil.getInstance();
const MOBILES = [PhoneNumberType.MOBILE, PhoneNumberType.FIXED_LINE_OR_MOBILE];
/** The overseas departments have their own country code, and the address only says France. */
const OVERSEAS = { 971: 'GP', 972: 'MQ', 973: 'GF', 974: 'RE', 976: 'YT', 987: 'PF', 988: 'NC' };

const getRegion = ({ country, postalcode } = {}) => ((country || 'FR') === 'FR' && OVERSEAS[String(postalcode ?? '').slice(0, 3)]) || country || 'FR';

/** The number as the providers expect it (+33612345678), only when it is the one of a mobile phone. The address tells the country of a local number. */
export function getMobile(value, address = undefined) {
  try {
    const number = util.parseAndKeepRawInput(String(value ?? '').trim(), getRegion(address ?? undefined));
    return util.isValidNumber(number) && MOBILES.includes(util.getNumberType(number)) ? util.format(number, PhoneNumberFormat.E164) : undefined;
  } catch {
    return undefined;
  }
}

/** To recognise a number without giving it. */
export const maskMobile = (mobile) => mobile.slice(0, 3) + ' ••• ' + mobile.slice(-2);
