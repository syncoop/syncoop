import { XMLBuilder } from 'fast-xml-parser';
import { createHash } from 'node:crypto';
import Joi from 'joi';
import { cleanIban, isIban } from './bankformats.js';
import { getAgent, toBasicText } from './SepaService.js';
import { ensure, validate } from './agencyRules.js';
import { getToday, toDay } from './scirules.js';

const iban = Joi.string().max(48).required();
const request = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d\d-\d\d$/).required(), iban,
  lines: Joi.array().items(Joi.object({
    reservation: Joi.string().pattern(/^[a-f0-9]{24}$/).required(), iban
  })).unique('reservation').min(1).max(500).required()
});

export function transferRequest(body) {
  const data = validate(request, body);
  const day = toDay(data.date);
  ensure(day >= getToday() && day.toISOString().startsWith(data.date), 'Date de virement invalide.');
  return data;
}

function account(value) {
  const IBAN = cleanIban(value);
  ensure(IBAN?.startsWith('FR') && isIban(IBAN), 'IBAN français invalide.');
  return { Id: { IBAN } };
}

// SCT pain.001.001.09. Re-exporting the same reservations keeps the same bank identifiers.
export function transferFile(name, data, lines) {
  const debtor = { Nm: toBasicText(name, 70) };
  const bank = account(data.iban);
  ensure(debtor.Nm);
  const cents = lines.reduce((sum, line) => sum + line.amount, 0);
  ensure(Number.isSafeInteger(cents));
  const counts = { NbOfTxs: lines.length, CtrlSum: (cents / 100).toFixed(2) };
  const reference = 'SCT' + createHash('sha256').update(lines.map(l => l.reservation).sort().join(',')).digest('hex').slice(0, 32);
  const payments = lines.map(line => {
    const creditor = account(line.iban);
    const Nm = toBasicText(line.name, 70);
    ensure(Nm && creditor.Id.IBAN !== bank.Id.IBAN && line.amount > 0 && line.amount <= 99999999999);
    return {
      PmtId: { EndToEndId: 'R' + line.reservation },
      Amt: { InstdAmt: { '@Ccy': 'EUR', '#text': (line.amount / 100).toFixed(2) } },
      Cdtr: { Nm }, CdtrAcct: creditor, RmtInf: { Ustrd: toBasicText('Mandat ' + line.label, 140) }
    };
  });
  const document = {
    '?xml': { '@version': '1.0', '@encoding': 'UTF-8' },
    Document: { '@xmlns': 'urn:iso:std:iso:20022:tech:xsd:pain.001.001.09', CstmrCdtTrfInitn: {
      GrpHdr: { MsgId: reference, CreDtTm: new Date().toISOString().slice(0, 19), ...counts, InitgPty: debtor },
      PmtInf: {
        PmtInfId: reference, PmtMtd: 'TRF', BtchBookg: 'false', ...counts, PmtTpInf: { SvcLvl: { Cd: 'SEPA' } },
        ReqdExctnDt: { Dt: data.date }, Dbtr: debtor, DbtrAcct: bank, DbtrAgt: getAgent(), ChrgBr: 'SLEV', CdtTrfTxInf: payments
      }
    } }
  };
  return new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: '@', format: true }).build(document);
}
