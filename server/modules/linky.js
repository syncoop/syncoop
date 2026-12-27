/** What the services which give the data of Enedis have in common: the numbers and the answers are the same. */
export function readPrm(value) {
  const number = String(value ?? '').replace(/[\s.-]/g, '');
  return /^\d{14}$/.test(number) ? number : undefined;
}

/** What was used each day in kWh, or undefined for another answer. A day without value is not given. */
export function readDays(answer) {
  const measure = answer?.grandeur?.find?.(({ grandeurMetier, grandeurPhysique }) => grandeurMetier === 'CONS' && grandeurPhysique === 'EA');
  if (!Array.isArray(measure?.points) || !['Wh', 'kWh'].includes(measure.unite)) {
    return undefined;
  }
  return measure.points.filter(({ v, d }) => v !== null && v !== '' && Number(v) >= 0 && /^\d{4}-\d{2}-\d{2}/.test(d)).map(({ v, d }) => ({ date: d.slice(0, 10), value: Number(v) / (measure.unite === 'Wh' ? 1000 : 1) }));
}
