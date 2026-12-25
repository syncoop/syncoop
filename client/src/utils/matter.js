import BankService from '@/services/BankService'

/** Not `image/*`: a phone then converts its own format. */
export const MATTER_FILES = '.pdf,image/jpeg,image/png'
export const MATTER_TYPES = ['incident', 'works', 'claim']
export const MATTER_STATES = ['new', 'accepted', 'quotes', 'ordered', 'done', 'refused']
export const MATTER_ICONS = { incident: 'mdi-alert-circle-outline', works: 'mdi-hammer-wrench', claim: 'mdi-shield-home' }
export const MATTER_COLORS = { new: 'orange-darken-4', accepted: 'primary', quotes: 'primary', ordered: 'primary', done: 'green-darken-2' }

export const isOver = ({ state }) => ['done', 'refused'].includes(state)

/** What everybody can fill in, then what is for the managers. */
export function getMatterFields (page, manager) {
  const t = page.$t
  return [
    ...(manager ? [{ key: 'type', label: t('matter.type'), type: 'select', items: page.getItems(MATTER_TYPES, 'matter.types.'), required: true }] : []),
    { key: 'title', label: t('matter.what'), required: true },
    { key: 'description', label: t('manage.description'), type: 'textarea', rows: 3 },
    { key: 'place', label: t('matter.place'), hint: t('matter.place_help') },
    page.placeField(),
    { key: 'urgent', label: t('matter.urgent_long'), type: 'checkbox' },
    ...(manager ? [{ key: 'shared', label: t('matter.shared'), type: 'checkbox', hint: t('matter.shared_help') }] : [])
  ]
}

export async function uploadFiles (condoid, matterid, files, fields = {}) {
  // One at a time: each photo is prepared by the server
  while (files?.length > 0) {
    await BankService.upload(condoid, '/matters/' + matterid + '/file', files[0], { name: files[0].name, ...fields })
    files.shift()
  }
}
