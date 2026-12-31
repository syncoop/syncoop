import config from './config'
import axios from 'axios'

export const profile = location.pathname.match(/^\/demo\/(copropriete|sci|location|agence)\/?$/)?.[1]
export const demo = { pages: [] }
export const demoHome = '/fr/'
export const exampleBase = () => '/condominium/' + demo.id + '/'

export async function startDemo () {
  const response = await fetch(config.VITE_API_BASE + '/demo/' + profile, { credentials: 'omit' })
  if (!response.ok) throw new Error('Demo unavailable')
  const { id, pages, data, duration, categories, files, agency } = await response.json()
  if (agency) {
    demo.office = agency.office
    data['/hoa/' + id + '/office/agency'] = agency.workspace
  }
  const key = 'syncoop-demo-expiry'
  const saved = Number(sessionStorage.getItem(key))
  const now = Date.now()
  const expires = saved > now ? Math.min(saved, now + duration * 1000) : now + duration * 1000
  sessionStorage.setItem(key, String(expires))
  const owner = Object.keys(data).find(k => k.includes('&owner='))
  const user = { _id: owner ? new URLSearchParams(owner.split('?')[1]).get('owner') : id, roles: [], contact: { firstname: 'Visiteur', lastname: 'Démo' } }
  const properties = data['/condominium/' + id + '/properties?withRefs=true']
  data['/expense/categories?region=' + properties.region] = categories
  demo.year = new Date(properties.created).getUTCFullYear()
  Object.assign(demo, { id, pages, data, expires, user, files })
  setTimeout(() => location.replace(demoHome), expires - now)
}

// Never forward a missing example, a write or the visitor's real credentials to an API.
export async function readExample (request) {
  if (request.method !== 'get' || Date.now() >= demo.expires) throw new Error('Démonstration en lecture seule')
  const url = new URL(axios.getUri(request), location.origin)
  const base = new URL(config.VITE_API_BASE)
  const prefix = base.pathname.replace(/\/$/, '')
  let key = url.pathname.slice(prefix.length) + url.search
  const filter = url.searchParams.get('state')
  if (key.startsWith(exampleBase() + 'sci/operations?') && ['draft', 'confirmed'].includes(filter)) {
    key = key.replace('state=' + filter, 'state=all')
    if (demo.data[key]) return { status: 200, config: request, headers: {}, data: demo.data[key].filter(row => row.state === filter).map(row => structuredClone(row)) }
  }
  if (url.origin === base.origin && url.pathname.startsWith(prefix + '/') && Object.hasOwn(demo.files, key)) {
    const bytes = Uint8Array.from(atob(demo.files[key]), char => char.charCodeAt(0))
    return { status: 200, config: request, headers: {}, data: bytes.buffer }
  }
  if (url.origin !== base.origin || !url.pathname.startsWith(prefix + '/') || !Object.hasOwn(demo.data, key)) {
    throw new Error('Cette opération ne fait pas partie de la démonstration.')
  }
  return { status: 200, config: request, headers: {}, data: structuredClone(demo.data[key]) }
}
