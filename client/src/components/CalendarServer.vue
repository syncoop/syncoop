<template>
  <v-card v-if="access" class="mb-8" :title="title">
    <v-card-text>
      <p class="mb-4">{{ $t(hoa ? 'agenda.server.contacts' : 'agenda.server.help') }}</p>
      <dl class="values mb-4">
        <dt>{{ $t('agenda.providers.caldav.url') }}</dt><dd>{{ access.address }}</dd>
        <dt>{{ $t('agenda.providers.caldav.username') }}</dt><dd>{{ access.username }}</dd>
        <dt>{{ $t('agenda.server.password') }}</dt>
        <dd v-if="password"><strong class="password">{{ password }}</strong></dd>
        <dd v-else>{{ access.created ? $t('agenda.server.created', { date: $date(access.created) }) : $t('agenda.server.missing') }}</dd>
      </dl>
      <v-alert v-if="password" type="info" variant="tonal" density="compact" class="mb-4">{{ $t('agenda.server.once') }}</v-alert>
      <p v-else-if="access.used" class="text-medium-emphasis mb-4">{{ $t('agenda.server.used', { date: $datetime(access.used) }) }}</p>
    </v-card-text>
    <v-card-actions>
      <v-btn color="primary" variant="text" @click="create">{{ $t(access.created ? 'agenda.server.replace' : 'agenda.server.create') }}</v-btn>
      <v-btn v-if="access.created" variant="text" @click="remove">{{ $t('form.remove') }}</v-btn>
    </v-card-actions>
    <FormDialog ref="dialog" />
  </v-card>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import UIService from '@/services/UIService'
import HOAService from '@/services/HOAService'
import UserService from '@/services/UserService'

const PATH = 'calendarserver'

/** Access of the calendar applications to the dates of the user. Nothing is shown when an administrator turned it off. */
export default {
  name: 'CalendarServer',
  props: { hoa: String },
  emits: ['client'],
  computed: {
    title () {
      return this.hoa ? 'CardDAV' : this.$t('agenda.server.title')
    }
  },
  components: {
    FormDialog
  },
  data: () => ({
    access: undefined,
    password: undefined
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        if (this.hoa) {
          const result = await HOAService.addressBook(this.hoa)
          this.access = result.access
          this.$emit('client', result.client)
        } else this.access = await UserService.call('get', PATH)
      } catch (error) {
        if (error.response?.status !== 404) {
          UIService.showRestError(error)
        }
      }
    },
    async save () {
      const { password } = this.hoa ? await HOAService.addressBook(this.hoa, 'create') : await UserService.call('post', PATH)
      this.password = password
      await this.refresh()
    },
    async create () {
      if (this.access.created) {
        this.$refs.dialog.open({ title: this.$t('agenda.server.replace'), text: this.$t('agenda.server.replace_help'), confirm: true, save: this.save })
        return
      }
      try {
        await this.save()
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    remove () {
      this.$refs.dialog.open({
        title: this.title, text: this.$t(this.hoa ? 'agenda.server.disconnect' : 'agenda.server.remove'), confirm: true, save: async () => {
          if (this.hoa) await HOAService.addressBook(this.hoa, 'remove')
          else await UserService.call('delete', PATH)
          this.password = undefined
          await this.refresh()
        }
      })
    }
  }
}
</script>

<style scoped>
.values {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px 24px;
}
.values dd {
  overflow-wrap: anywhere;
}
.password {
  font-family: monospace;
  font-size: 1.1rem;
}
</style>
