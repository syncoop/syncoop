<template>
  <v-card v-if="enabled || applications.length > 0">
    <v-card-title>{{ $t(all ? 'assistant.all' : 'assistant.title') }}</v-card-title>
    <v-card-text>
      <p class="mb-4">{{ $t(all ? 'assistant.all_help' : 'assistant.help') }}</p>
      <p v-if="!enabled" class="mb-4">{{ $t('assistant.off') }}</p>
      <p v-else class="mb-4">{{ $t('assistant.address') }} <code>{{ address }}</code></p>
      <v-table v-if="applications.length > 0" density="compact">
        <thead><tr><th v-if="all">{{ $t('assistant.user') }}</th><th>{{ $t('assistant.application') }}</th><th>{{ $t('assistant.rights') }}</th><th>{{ $t('assistant.since') }}</th><th>{{ $t('assistant.used') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="item in applications" :key="item._id">
            <td v-if="all">{{ item.user?.name }}<div class="text-medium-emphasis">{{ item.user?.email }}</div></td>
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

/** Assistants connected to the account of the user, or to `all` of them for an administrator. Nothing is shown when there is none and this server does not allow them. */
export default {
  name: 'Applications',
  props: {
    all: Boolean
  },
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
      Object.assign(this, await UserService.getApplications(this.all))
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
      await UserService.removeApplication(_id, this.all)
      await this.load()
    }
  }
}
</script>
