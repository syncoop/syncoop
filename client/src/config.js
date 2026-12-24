const env = import.meta.env

export default {
  ...env,
  VITE_TITLE: env.VITE_TITLE || 'Syncoop',
  VITE_API_BASE: env.VITE_API_BASE || 'http://localhost:4000',
  VITE_DEFAULT_COUNTRY: env.VITE_DEFAULT_COUNTRY || 'FR'
}
