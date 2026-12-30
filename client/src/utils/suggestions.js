const VOTE = ({ target, code }) => code ? 'meeting/' + target + '/participant/' + encodeURIComponent(code) + '/vote' : 'meeting/' + target
const ASSEMBLY = ({ target }) => 'meeting/' + target
const LEASE = ({ target }) => 'lease/' + target

// Icon and page of the suggestions of the server
const TYPES = {
  vote: { icon: 'mdi-vote', link: VOTE },
  attendance: { icon: 'mdi-account-check', link: VOTE },
  estate_shares: { icon: 'mdi-chart-pie', link: () => 'details' },
  estate_owner: { icon: 'mdi-account-question', link: () => 'details' },
  estate_mandate: { icon: 'mdi-account-multiple', link: () => 'details' },
  exercise_open: { icon: 'mdi-calendar-plus', link: () => 'accounting' },
  exercise_close: { icon: 'mdi-calendar-check', link: () => 'accounting' },
  payment: { icon: 'mdi-cash-clock', link: () => 'accounting' },
  fundraising_publish: { icon: 'mdi-currency-eur', link: ({ target }) => 'fundraising/' + target },
  assembly_publish: { icon: 'mdi-gavel', link: ASSEMBLY },
  assembly_open: { icon: 'mdi-gavel', link: ASSEMBLY },
  assembly_close: { icon: 'mdi-gavel', link: ASSEMBLY },
  assembly_minutes: { icon: 'mdi-file-document-plus', link: ASSEMBLY },
  exercise_approve: { icon: 'mdi-check-decagram', link: () => 'accounting' },
  assembly_send: { icon: 'mdi-email-fast', link: ASSEMBLY },
  assembly_notify: { icon: 'mdi-email-fast', link: ASSEMBLY },
  late_before: { icon: 'mdi-cash-clock', link: () => 'late' },
  late_friendly: { icon: 'mdi-cash-clock', link: () => 'late' },
  late_formal: { icon: 'mdi-cash-remove', link: () => 'late' },
  late_legal: { icon: 'mdi-scale-balance', link: () => 'late' },
  matters: { icon: 'mdi-alert-circle-outline', link: () => 'matters' },
  contract: { icon: 'mdi-file-sign', link: () => 'suppliers' },
  supplier_insurance: { icon: 'mdi-shield-check', link: () => 'suppliers' },
  sale_opposition: { icon: 'mdi-gavel', link: ({ target }) => 'estate/' + target + '?tab=sale' },
  obligation: { icon: 'mdi-clipboard-check-outline', link: ({ target }) => 'obligations?key=' + encodeURIComponent(target) },
  log_expired: { icon: 'mdi-clipboard-alert', link: () => 'logbook' },
  log_planned: { icon: 'mdi-hammer-wrench', link: () => 'worksplan' },
  poll: { icon: 'mdi-poll', link: () => 'poll' },
  einvoices: { icon: 'mdi-receipt-text-outline', link: () => 'einvoices' },
  bank_transactions: { icon: 'mdi-bank-transfer', link: () => 'bank' },
  sci_return_2065: { icon: 'mdi-file-percent', link: () => 'result?tab=forms' },
  sci_return_2031: { icon: 'mdi-file-percent', link: () => 'result' },
  sci_cfe: { icon: 'mdi-cash-clock', link: () => 'deadlines' },
  sci_furnished: { icon: 'mdi-alert', link: () => 'result' },
  season_nights: { icon: 'mdi-weather-night', link: () => 'seasonal' },
  season_number: { icon: 'mdi-card-account-details-outline', link: () => 'seasonal' },
  season_vat: { icon: 'mdi-file-percent', link: () => 'seasonal' },
  season_commissions: { icon: 'mdi-file-percent', link: () => 'seasonal' },
  season_tax: { icon: 'mdi-cash-clock', link: () => 'seasonal' },
  sci_tax_balance: { icon: 'mdi-cash-clock', link: () => 'deadlines' },
  sci_tax_instalment: { icon: 'mdi-cash-clock', link: () => 'deadlines' },
  sci_vat_return: { icon: 'mdi-file-percent', link: () => 'result?tab=vat' },
  sci_occupation: { icon: 'mdi-home-search', link: () => 'deadlines' },
  sci_shares: { icon: 'mdi-chart-pie', link: () => 'details' },
  sci_property: { icon: 'mdi-home-plus', link: () => 'details?tab=properties' },
  sci_drafts: { icon: 'mdi-cash-check', link: () => 'operations' },
  sci_close: { icon: 'mdi-calendar-check', link: () => 'result?tab=accounts' },
  sci_return: { icon: 'mdi-file-percent', link: () => 'result' },
  sci_allocate: { icon: 'mdi-cash-multiple', link: () => 'result?tab=accounts' },
  rent_revision: { icon: 'mdi-trending-up', link: suggestion => LEASE(suggestion) + '?action=adjust' },
  rent_charges: { icon: 'mdi-calculator', link: suggestion => LEASE(suggestion) + '?action=settle' },
  aid_rent: { icon: 'mdi-home-heart', link: LEASE },
  aid_friendly: { icon: 'mdi-email-outline', link: LEASE },
  aid_contact: { icon: 'mdi-phone-outline', link: LEASE },
  aid_arrears: { icon: 'mdi-home-heart', link: LEASE },
  aid_settled: { icon: 'mdi-home-heart', link: LEASE },
  aid_departure: { icon: 'mdi-home-heart', link: LEASE },
  rent_deposit: { icon: 'mdi-cash-refund', link: LEASE }
}

// Good to do, but nothing goes wrong without them
const SECONDARY = ['attendance', 'estate_mandate', 'log_planned', 'poll', 'rent_charges']

export const isImportant = ({ type }) => !SECONDARY.includes(type)
export const getSuggestionIcon = ({ type }) => TYPES[type]?.icon || 'mdi-alert-circle-outline'
export const getSuggestionLink = (suggestion) => TYPES[suggestion.type]?.link(suggestion) || 'task'
