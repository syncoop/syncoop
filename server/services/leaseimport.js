import { readPages, usePDF } from './invoice/pdf.js';
import { prepareFile } from './files.js';

// Match labelled amounts only. Ambiguous values are left for manual entry.
const labels = {
  rent: /^(?:montant (?:du |de la )?)?loyer(?: de base)?(?: mensuel)?(?: hors charges| hc| \(hors charges\))?(?: mensuel)?\s*[:=–-]?\s*(?:de )?/,
  charges: /^(?:montant (?:des |de la )?)?(?:provisions?(?: mensuelles?)? (?:pour|sur) charges|charges(?: locatives)?(?: mensuelles?)?|forfait (?:de |pour )?charges)\s*[:=–-]?\s*/,
  deposit: /^(?:montant du )?depot de garantie\s*[:=–-]?\s*(?:de )?/
};
const amount = /^(\d{1,3}(?: \d{3})+|\d{1,7})(?:[,.](\d{1,2}))?\s*(?:€|euros?\b|eur\b)/;

export function readContract(text) {
  const found = new Map();
  function record(key, value) {
    if (!found.has(key)) found.set(key, new Set());
    found.get(key).add(value);
  }
  for (const raw of text.split('\n')) {
    const line = raw.slice(0, 500).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
      .replace(/\s+/g, ' ').trim().replace(/^(?:[-•]|\d+[.)])\s*/, '');
    for (const [key, label] of Object.entries(labels)) {
      const prefix = line.match(label);
      if (!prefix) continue;
      const match = line.slice(prefix[0].length).match(amount);
      if (!match || /charges comprises|charges incluses|\/ *m²|par an\b|annuel|par trimestre|\/ *an\b|trimestriel/.test(line)) continue;
      const value = Number(match[1].replaceAll(' ', '') + '.' + (match[2] || '0'));
      if (value > 0 || key !== 'rent') record(key, value);
    }
    const due = line.match(/(?:payable|exigible|a regler) (?:au plus tard )?le (\d{1,2})(?:er)? (?:de )?chaque mois\b/);
    if (due && Number(due[1]) >= 1 && Number(due[1]) <= 28) record('paymentday', Number(due[1]));
    const date = line.match(/^(?:date (?:de prise )?d['’]effet(?: du (?:bail|contrat))?|prise d['’]effet)\s*:?\s*(?:le )?(\d{2})[./-](\d{2})[./-](\d{4})\b/);
    if (date) {
      const iso = date[3] + '-' + date[2] + '-' + date[1];
      if (Number.isFinite(Date.parse(iso)) && new Date(iso).toISOString().startsWith(iso)) record('startdate', iso);
    }
  }
  return Object.fromEntries([...found].filter(([, values]) => values.size === 1).map(([key, values]) => [key, [...values][0]]));
}

export async function inspectContract(content) {
  await prepareFile(content, ['pdf']);
  return usePDF(content, async pdf => {
    try {
      return readContract(await readPages(pdf, 25));
    } catch {
      // Text extraction is optional for an otherwise readable PDF.
      return {};
    }
  });
}
