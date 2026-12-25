<template>
  <v-card v-if="enabled || applications.length > 0">
    <v-card-title>{{ $t('assistant.title') }}</v-card-title>
    <v-card-text>
      <p class="mb-4">{{ $t('assistant.help') }}</p>
      <p class="mb-4">{{ $t('assistant.address') }} <code>{{ address }}</code></p>
      <v-table v-if="applications.length > 0" density="compact">
        <thead><tr><th>{{ $t('assistant.application') }}</th><th>{{ $t('assistant.rights') }}</th><th>{{ $t('assistant.since') }}</th><th>{{ $t('assistant.used') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="item in applications" :key="item._id">
            <td>{{ item.name }}<div v-if="item.host" class="text-medium-emphasis">{{ item.host }}</div></td>
            <td>{{ $t(item.scopes.includes('write') ? 'assistant.writes' : 'assistant.reads') }}</td>
            <td>{{ formatDate(item.created) }}</td>
            <td>{{ formatDate(item.used) }}</td>
            <td class="text-right"><v-btn variant="text" :disabled="sending" @click="run(() => remove(item))">{{ $t('assistant.remove') }}</v-btn></td>
          </tr>
        </tbody>
      </v-table>
      <p v-else>{{ $t('assistant.none') }}</p>
    </v-card-text>
  </v-card>
</template>

<script>
import { formatDate } from '@/plugins/format'
import UIService from '@/services/UIService'
import UserService from '@/services/UserService'

/** Assistants connected to the account of the user. Nothing is shown when this server does not allow them. */
export default {
  name: 'Applications',
  data: () => ({
    enabled: false,
    address: undefined,
    applications: [],
    sending: false
  }),
  created () {
    this.run(this.load)
  },
  methods: {
    formatDate,
    async load () {
      Object.assign(this, await UserService.getApplications())
    },
    async run (action) {
      this.sending = true
      try {
        await action()
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    },
    async remove ({ _id }) {
      await UserService.removeApplication(_id)
      await this.load()
    }
  }
}
</script>
