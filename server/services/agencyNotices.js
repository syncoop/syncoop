import { sendSiteAlerts } from './agencySite.js';
import db, { id } from '../db/connection.js';
import { statement, futureSlot } from './agency.js';
import { subscribed } from './subscriptions.js';
import { agencyEmails } from './notificationPreferences.js';

const records = db.get('agencyrecords');
const day = 86400000;

export async function hasAgencyNotices(user) {
  const reader = String(user);
  return !!await records.findOne({ $or: [{ reader }, { bookedBy: reader }] }, { projection: { _id: 1 } });
}

async function notify(container, hoa, entity, row, { settings, noticeStart }) {
  const { brand, greeting, activities, notices } = settings;
  const visit = row.kind === 'viewing';
  const events = [];
  if (visit) {
    if (!activities.includes('letting') || !futureSlot(row)) return;
    if (['confirmed', 'cancelled'].includes(row.stage)) events.push(['visits', row.stage === 'confirmed' ? 'Visite confirmée' : 'Visite annulée']);
    if (row.stage === 'confirmed' && !futureSlot(row, 24) && Date.now() - row.at > day) events.push(['reminders', 'Rappel de visite']);
  } else {
    if (row.report && !activities.includes('management')) return;
    events.push(row.report ? ['reports', 'Votre compte rendu de gestion est en pièce jointe.'] : ['messages', 'Un nouveau message vous attend sur votre espace client.']);
    if (row.requestFile && !row.upload && Date.now() - row.at >= 7 * day) events.push(['documents', 'Un justificatif est encore attendu sur votre espace client.']);
  }
  for (const [type, text] of events) {
    const event = visit ? type + row.stage : type;
    if (!notices.includes(type) || !(row.at >= noticeStart?.[type]) || row.sent?.[event] || row.skipped?.[event]) continue;
    const link = { hoa: hoa._id, condo: entity._id };
    const contact = row.contact && await records.findOne({ ...link, kind: 'contact', _id: id(row.contact) });
    const reader = row.bookedBy || contact?.reader;
    const account = reader && await container.get('user').getById(id(reader));
    const email = visit && row.emailVerified ? row.email : account?.state === 'active' && account.contact.email;
    if (!email) continue;
    const preference = account?.notifications?.[agencyEmails[type]];
    if (preference && (!preference.enabled || !preference.email)) {
      // Do not deliver old reminders when the recipient opts back in.
      await records.update({ _id: row._id, at: row.at }, { $set: { ['skipped.' + event]: true } });
      continue;
    }
    const files = [];
    if (row.report) {
      const pdf = await statement({ hoa, entities: [entity], reader: row.contact }, null, { key: row.report, month: row.month });
      files.push({ filename: 'gestion-' + row.month + '.pdf', content: pdf.content });
    }
    const field = 'sent.' + event;
    const claim = { _id: row._id, at: row.at, [field]: { $exists: false }, ['skipped.' + event]: { $exists: false }, ...(type === 'documents' && { upload: { $exists: false } }) };
    if (!(await records.update(claim, { $set: { [field]: new Date() } })).matched) continue;
    const detail = visit ? text + ' · ' + row.date + ' · ' + row.time : text;
    const message = [detail, settings.templates?.[type]].filter(Boolean).join(' ');
    if (!await container.get('externalcontact').sendAgencyNotice(email, { brand, greeting, message, portal: !visit }, files)) {
      await records.update({ _id: row._id }, { $unset: { [field]: '' } });
      throw new Error('Agency email delivery failed');
    }
  }
}

export async function processNotices(container) {
  await records.updateAll({ kind: 'candidate', 'application.expires': { $lte: new Date() } }, { $unset: { application: '', applicant: '' } });
  if (!container.get('externalcontact').sendAgencyNotice) return;
  const failures = [];
  try { await sendSiteAlerts(container); } catch (error) { failures.push(error); }
  for (const config of await db.get('agencysettings').find({ 'settings.notices.0': { $exists: true } })) {
    const hoa = await db.get('hoas').findOne({ _id: config._id, profile: 'professional' });
    if (!hoa || !await subscribed(hoa._id, true)) continue;
    for (const entity of await container.get('hoa').getAllCondominiums(hoa._id)) {
      if (entity.archived) continue;
      const rows = await records.find({ hoa: hoa._id, condo: entity._id, kind: { $in: ['message', 'viewing'] },
        incoming: { $ne: true }, $or: [{ kind: 'viewing', date: { $gte: new Date(Date.now() - day).toISOString().slice(0, 10) } },
          { kind: 'message', at: { $gte: new Date(Date.now() - 30 * day) } }] });
      for (const row of rows) {
        try { await notify(container, hoa, entity, row, config); } catch (error) { failures.push(error); }
      }
    }
  }
  if (failures.length) throw new AggregateError(failures, 'Agency notifications failed');
}
