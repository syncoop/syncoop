import { onMounted, ref, shallowRef } from 'vue'
import axios from 'axios'
import config from '@/config'
import { profile } from '@/demo'

const api = config.VITE_API_BASE + '/plan/'
const catalog = shallowRef()
const unavailable = ref(false)
let loading

async function load () {
  if (loading) return loading
  unavailable.value = false
  loading = axios.get(api + 'pricing').then(({ data }) => {
    if (typeof data?.enabled !== 'boolean') throw new Error('Invalid pricing response')
    catalog.value = data
  }).catch(() => { unavailable.value = true }).finally(() => { loading = null })
  return loading
}

export function usePricing () {
  onMounted(() => { if (!profile && !catalog.value) load() })
  return { catalog, unavailable, load }
}

export const estimate = (body, signal) => axios.post(api + 'estimate', body, { signal })
