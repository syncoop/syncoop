/** Nine digits, whose last one checks the others (Luhn). */
export function isSiren(value) {
  return /^\d{9}$/.test(value) && Number(value) > 0 && [...value].reduce((sum, digit, index) => {
    const number = Number(digit) * (index % 2 ? 2 : 1);
    return sum + (number > 9 ? number - 9 : number);
  }, 0) % 10 === 0;
}

/** Legal notices may contain a registry label, a SIREN or a full SIRET. */
export function registrationSiren(registration) {
  const digits = registration?.replace(/\D/g, '');
  if (digits?.length !== 9 && digits?.length !== 14) return undefined;
  const siren = digits.slice(0, 9);
  return isSiren(siren) ? siren : undefined;
}
