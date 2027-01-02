import CondominiumService from './CondominiumService'
import VoteService from './VoteService'

export async function assemblyEvents (url, signal) {
  const guest = url.startsWith('token:')
  const service = guest ? VoteService : CondominiumService
  const { data } = await service.api.get(guest ? '/live/events' : url, {
    adapter: 'fetch',
    responseType: 'stream',
    signal,
    headers: { Accept: 'text/event-stream', ...(guest && { 'Vote-Token': url.slice(6) }) }
  })
  return data
}
