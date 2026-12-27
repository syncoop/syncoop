import { useUIStore } from '@/store/ui'

/** The requests of this axios instance are shown by the loading indicator of the page. */
export function showLoading (api) {
  const end = () => useUIStore().endRequest()
  api.interceptors.request.use(config => {
    useUIStore().startRequest()
    return config
  })
  api.interceptors.response.use(response => {
    end()
    return response
  }, error => {
    end()
    return Promise.reject(error)
  })
}
