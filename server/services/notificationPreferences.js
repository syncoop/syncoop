// Keep the original three categories for old profiles and for unclassified notifications.
const topics = {
  document: ['notif.newdoc'],
  message: ['notif.newmsg'],
  signature: ['notif.signature_signed', 'notif.signature_ended'],
  assembly: ['notif.newassembly', 'notif.representative'],
  vote: ['notif.secondvote', 'notif.voteopened', 'notif.voteclosed'],
  event: ['notif.event'],
  poll: ['notif.poll'],
  matter: ['notif.matter_new', 'notif.matter_shared', 'notif.matter_state'],
  comment: ['notif.matter_comment'],
  call: ['notif.newcall'],
  rent: ['notif.laterent'],
  aid: ['notif.aidarrears', 'notif.aidurgent'],
  review: ['notif.invoiceReview', 'notif.invoiceDecision'],
  invoice: ['notif.einvoice_received', 'notif.einvoice_refused'],
  payment: ['notif.payment', 'notif.refund'],
  paymentError: ['notif.payment_error'],
  bank: ['notif.bankended'],
  plan: ['notif.plan_paid', 'notif.plan_refunded', 'notif.plan_end', 'notif.plan_error'],
  rates: ['notif.legalrate', 'notif.legalrate_missing'],
  calendar: ['notif.calendar'],
  drive: ['notif.drive'],
  meter: ['notif.meterlink_ended'],
  mail: ['notif.mail'],
  support: ['ops.support'],
  other: []
};
export const agencyEmails = {
  messages: 'agencyMessages', documents: 'agencyDocuments', reports: 'agencyReports',
  visits: 'agencyVisits', reminders: 'agencyReminders'
};
export const notificationKeys = [...Object.keys(topics), ...Object.values(agencyEmails)];
const byTitle = new Map(Object.entries(topics).flatMap(([key, titles]) => titles.map(title => [title, key])));

function preference(settings, key) {
  // Agency notices were previously sent whenever the organisation enabled them.
  if (Object.values(agencyEmails).includes(key)) return settings?.[key] ?? { enabled: true, email: true };
  const parent = ['call', 'signature'].includes(key) ? 'document' : key;
  return settings?.[key] ?? settings?.[parent] ?? settings?.other ?? { enabled: true, email: !settings };
}

export function notificationPreference(settings, { title, category }) {
  return preference(settings, byTitle.get(title) ?? (['document', 'message'].includes(category) ? category : 'other'));
}

export function withPreferences(user, linked) {
  if (!user) return user;
  const keys = linked ? notificationKeys : Object.keys(topics);
  const notifications = Object.fromEntries(keys.map(key => [key, preference(user.notifications, key)]));
  return { ...user, notifications };
}
