import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ConnectorService from './ConnectorService'

export function useOperations (root = '/operations') {
  const { t, te } = useI18n()
  const busy = ref(false)
  const error = ref('')
  const notice = ref('')
  async function request (path, method = 'get', data) {
    const response = await ConnectorService.api.request({ method, url: root + path, data })
    return response.data
  }
  async function run (task) {
    if (busy.value) return
    busy.value = true
    error.value = notice.value = ''
    try {
      await task()
    } catch (e) {
      const key = 'error.codes.' + e.data?.code
      error.value = te(key) ? t(key) : t(e.message === 'Unauthorized request' ? 'auditLog.denied' : 'ops.failed')
    } finally {
      busy.value = false
    }
  }
  return { busy, error, notice, request, run, t }
}

export const date = value => value ? new Date(value).toLocaleString() : '—'
