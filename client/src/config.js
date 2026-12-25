const env = import.meta.env

export default {
  ...env,
  VITE_TITLE: env.VITE_TITLE || 'Syncoop',
  // Can be a path of the website itself, such as /api
  VITE_API_BASE: new URL(env.VITE_API_BASE || 'http://localhost:4000', window.location.origin).href.replace(/\/$/, ''),
  VITE_DEFAULT_COUNTRY: env.VITE_DEFAULT_COUNTRY || 'FR'
}
