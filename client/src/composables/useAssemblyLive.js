import { ref, watch } from 'vue'
import { assemblyEvents } from '@/services/AssemblyService'

// Fetch through the existing interceptors for session renewal and Vote-Token support.
export function useAssemblyLive (source, refresh) {
  const connected = ref(false)
  watch(source, (url, previous, cleanup) => {
    connected.value = false
    if (!url) return
    let stopped = false
    let retry
    let watchdog
    let controller
    let delay = 500
    async function listen () {
      controller = new AbortController()
      const reset = () => {
        clearTimeout(watchdog)
        watchdog = setTimeout(() => controller.abort(), 50000)
      }
      reset()
      try {
        const data = await assemblyEvents(url, controller.signal)
        const reader = data.pipeThrough(new TextDecoderStream()).getReader()
        let buffer = ''
        while (!stopped) {
          const { value, done } = await reader.read()
          if (done || stopped) break
          reset()
          buffer += value
          const frames = buffer.split('\n\n')
          buffer = frames.pop()
          if (frames.some(frame => frame.startsWith('event:'))) {
            if (await refresh() === false) break
            delay = 500
            if (!stopped) connected.value = true
          }
        }
      } catch (error) {
        // A meeting can end during a disconnect. Refresh once when the stream is gone.
        if (!stopped && error.message === 'Requested data cannot be found') await refresh()
      } finally {
        controller.abort()
        clearTimeout(watchdog)
        if (!stopped) {
          connected.value = false
          retry = setTimeout(listen, delay)
          delay = Math.min(delay * 2, 15000)
        }
      }
    }
    const offline = () => {
      connected.value = false
      controller.abort()
    }
    window.addEventListener('offline', offline)
    listen()
    cleanup(() => {
      window.removeEventListener('offline', offline)
      stopped = true
      clearTimeout(retry)
      clearTimeout(watchdog)
      controller.abort()
    })
  }, { immediate: true })
  return connected
}
