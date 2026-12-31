<template>
  <div v-if="sheet">
    <p class="my-4">{{ $t('meeting.assembly.sheet_help') }}</p>
    <div class="d-flex align-center flex-wrap ga-2 mb-2">
      <v-chip :color="signed.length === expected.length ? 'success' : 'primary'">{{ $t('meeting.assembly.sheet_progress', { count: signed.length, total: expected.length }) }}</v-chip>
      <v-btn v-if="canWrite && signed.length === 0" size="small" variant="text" :disabled="sending" @click="stop">{{ $t('meeting.assembly.sheet_stop') }}</v-btn>
    </div>
    <ListFilter v-model="shown" :items="sheet.people" :texts="person => [person.name, ...person.owners]" scope="attendance" />
    <v-list>
      <v-list-item v-for="person in shown" :key="person.person" :prepend-icon="person.signature ? 'mdi-check-circle' : 'mdi-account'" :base-color="person.signature ? 'success' : undefined" class="px-0" lines="two">
        <v-list-item-title class="text-wrap">{{ person.name }} - {{ $t('meeting.assembly.votecount', { count: person.votes, total: assembly.totalweight }) }}</v-list-item-title>
        <v-list-item-subtitle v-if="person.owners.length > 0" class="text-wrap">{{ $t('meeting.assembly.sheet_for', { names: person.owners.join(', ') }) }}</v-list-item-subtitle>
        <v-list-item-subtitle v-if="person.signature" class="text-wrap">{{ $t('sign.signed_on', { date: $datetime(person.signature.date) }) }}</v-list-item-subtitle>
        <template v-slot:append>
          <v-btn v-if="person.signature && canChange" icon="mdi-delete" variant="text" size="small" :title="$t('form.remove')" @click="askRemoval(person)"></v-btn>
          <v-btn v-else-if="canChange && (assembly.state !== 'closed' || person.attends)" color="primary" prepend-icon="mdi-draw" @click="sign(person)">{{ $t('meeting.assembly.sheet_sign') }}</v-btn>
        </template>
      </v-list-item>
    </v-list>
    <template v-if="canChange">
      <p v-if="assembly.state !== 'closed'" class="mt-4">{{ $t('meeting.assembly.sheet_finish_later') }}</p>
      <template v-else>
        <v-alert v-if="missing" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="my-4">{{ $t('meeting.assembly.sheet_missing', { names: missing }) }}</v-alert>
        <v-btn color="primary" prepend-icon="mdi-certificate" @click="finish">{{ $t('meeting.assembly.sheet_finish') }}</v-btn>
      </template>
    </template>
    <v-btn v-else-if="sheet.document" color="primary" prepend-icon="mdi-file-document" @click="$router.push('/condominium/' + assembly.condo + '/document/' + sheet.document)">{{ $t('meeting.assembly.attendancesheet_view') }}</v-btn>
    <SignaturePadDialog ref="pad" />
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import FormDialog from '@/components/FormDialog.vue'
import SignaturePadDialog from '@/components/SignaturePadDialog.vue'
import ListFilter from './ListFilter.vue'
import SignatureService from '@/services/SignatureService'
import UIService from '@/services/UIService'

/** Attendance sheet signed on the device of a manager, at the door of the assembly. */
export default {
  name: 'AssemblySheet',
  components: {
    ListFilter,
    FormDialog,
    SignaturePadDialog
  },
  props: {
    assembly: { type: Object, required: true }
  },
  emits: ['changed'],
  data: () => ({
    sheet: undefined,
    shown: [],
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    canWrite () {
      return this.condoStore.hasWritePermission
    },
    canChange () {
      return this.canWrite && !this.sheet.document && ['published', 'opened', 'closed'].includes(this.assembly.state)
    },
    signed () {
      return this.sheet.people.filter(({ signature }) => signature)
    },
    /** After the assembly, the absent people are not expected anymore. */
    expected () {
      return this.assembly.state === 'closed' ? this.sheet.people.filter(({ attends, signature }) => attends || signature) : this.sheet.people
    },
    missing () {
      return this.sheet.people.filter(({ attends, signature }) => attends && !signature).map(({ name }) => name).join(', ')
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    call (method, path = '', data = undefined) {
      return SignatureService.callAssembly(this.assembly.condo, this.assembly._id, method, '/sheet' + path, data)
    },
    async refresh () {
      try {
        this.sheet = await this.call('get')
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    async changed () {
      await this.refresh()
      this.$emit('changed')
    },
    sign ({ person, name, owners }) {
      this.$refs.pad.open({
        title: name, name, text: this.$t('meeting.assembly.sheet_sign_help') + (owners.length > 0 ? ' ' + this.$t('meeting.assembly.sheet_for', { names: owners.join(', ') }) : ''), save: ({ image }) => this.call('post', '/sign', { person, image }), saved: () => this.changed()
      })
    },
    askRemoval ({ person, name }) {
      this.$refs.dialog.open({ title: name, text: this.$t('meeting.assembly.sheet_remove'), confirm: true, save: () => this.call('delete', '/' + person), saved: () => this.changed() })
    },
    async finish () {
      try {
        const { names } = await SignatureService.callAssembly(this.assembly.condo, this.assembly._id, 'get', '/names')
        this.$refs.pad.open({
          title: this.$t('meeting.assembly.sheet_finish'), text: this.$t('meeting.assembly.sheet_finish_help'), name: this.assembly.bureau?.president, names: names.filter(({ group }) => group === 'present').map(({ name }) => name), nameLabel: this.$t('meeting.assembly.president'),
          save: values => this.call('post', '/finish', values), saved: () => this.changed()
        })
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    async stop () {
      this.sending = true
      try {
        await this.call('put', '', { electronic: false })
        this.$emit('changed')
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
