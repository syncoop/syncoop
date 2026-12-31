<template>
  <div>
    <div v-if="condoStore.hasWritePermission && assembly.state === 'published'" class="d-flex justify-end mt-2">
      <v-btn size="small" variant="tonal" prepend-icon="mdi-message-text" :disabled="sending" @click="askSms">{{ $t('sms.assembly') }}</v-btn>
    </div>
    <ListFilter v-model="shown" :items="rows" :texts="row => [row.fullname, row.attendance]" scope="participants" />
    <v-data-table :headers="headers" :items="shown" :sort-by="[{ key: 'fullname' }]">
      <template v-slot:item.attendance="{ item }">
        {{ item.attendance }}
        <v-chip size="small" v-if="item.participant.remote || (!item.participant.attend && item.participant.remoteRequested)">{{ $t(item.participant.remote ? 'live.remote' : 'live.requested') }}</v-chip>
        <v-icon v-if="item.participant.voted" color="success" size="small" :title="$t('meeting.assembly.voteconfirmed')">mdi-check-circle</v-icon>
      </template>
      <template v-slot:item.actions="{ item: { participant } }">
        <template v-if="canAttend(participant)">
          <v-btn v-if="assembly.conference && assembly.state === 'published'" size="small" class="ma-1" @click="attend(participant, { type: 'self', remote: true })">{{ $t('live.request') }}</v-btn>
          <v-btn v-if="!participant.attend || participant.remoteRequested" color="primary" size="small" class="ma-1" :disabled="sending" @click="attend(participant, { type: 'self' })">{{ $t('meeting.assembly.attend') }}</v-btn>
          <v-btn size="small" class="ma-1" :disabled="sending" @click="showProcurationDialog(participant)">{{ $t('meeting.assembly.procuration_define') }}</v-btn>
          <v-btn v-if="participant.attend || participant.procuration || participant.correspondence" size="small" class="ma-1" :disabled="sending" @click="attend(participant, { type: 'absent' })">{{ $t('meeting.assembly.absent') }}</v-btn>
          <v-btn v-if="condoStore.hasWritePermission && assembly.correspondencedeadline" size="small" class="ma-1" prepend-icon="mdi-email-check" :disabled="sending" @click="showCorrespondenceDialog(participant)">{{ $t('meeting.assembly.correspondence') }}</v-btn>
        </template>
        <template v-if="assembly.state === 'opened' && condoStore.hasWritePermission && participant.code">
          <v-btn v-if="assembly.conference && !participant.left && (participant.attend || participant.procuration || participant.remoteRequested)" size="small" class="ma-1" @click="presence(participant)">{{ $t(participant.remote ? 'live.physical' : 'live.verify') }}</v-btn>
          <v-btn v-if="participant.left || !isThere(participant)" size="small" class="ma-1" prepend-icon="mdi-login" @click="move(participant, 'arrival')">{{ $t('meeting.assembly.arrival') }}</v-btn>
          <v-btn v-else-if="!participant.correspondence" size="small" class="ma-1" prepend-icon="mdi-logout" @click="move(participant, 'departure')">{{ $t('meeting.assembly.departure') }}</v-btn>
        </template>
        <v-btn v-if="canSendLink(participant)" size="small" class="ma-1" prepend-icon="mdi-email-fast" :disabled="sending" @click="sendLink(participant)">{{ $t('meeting.assembly.link_send') }}</v-btn>
        <v-btn v-if="canVote(participant)" color="primary" @click="$router.push(getVoteLink(participant))" :title="$t('meeting.assembly.vote')" icon variant="text">
          <v-icon>mdi-vote</v-icon>
        </v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>

    <v-dialog v-model="showProcurationDialogFlag" max-width="800" scrollable>
      <UserOrGuestSelection :title="$t('meeting.assembly.procuration')" :hint="$t('meeting.assembly.link_hint')" :btn_update="$t('form.save')" :sending="sending" @onSubmitConfirmed="attend(participant, $event)" />
    </v-dialog>
    <v-dialog v-model="showCorrespondenceDialogFlag" max-width="600">
      <v-card>
        <v-card-title>{{ $t('meeting.assembly.correspondence') }}: {{ getName(participant?.refs?.owner) }}</v-card-title>
        <v-form @submit.prevent="$validated($event, saveCorrespondence)">
          <v-card-text>
            <p class="mb-4">{{ $t('meeting.assembly.correspondence_descr', { date: $date(assembly.correspondencedeadline + 'T00:00') }) }}</p>
            <DateField v-model="received" :disabled="sending" :label="$t('meeting.assembly.correspondence_date')" :rules="$rules('required', $t('meeting.assembly.correspondence_date'))" />
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" :disabled="sending" @click="showCorrespondenceDialogFlag = false">{{ $t('form.cancel') }}</v-btn>
            <v-btn color="primary" variant="text" type="submit" :disabled="sending">{{ $t('form.continue') }}</v-btn>
          </v-card-actions>
        </v-form>
      </v-card>
    </v-dialog>
    <FormDialog ref="dialog" />
    <v-snackbar v-model="showSent">{{ sentText }}</v-snackbar>
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import FormDialog from '@/components/FormDialog.vue'
import DateField from '@/components/form/DateField.vue'
import UserOrGuestSelection from '@/components/form/UserOrGuestSelection.vue'
import ConnectorService from '@/services/ConnectorService'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName } from '@/utils/assembly'
import ListFilter from './ListFilter.vue'

export default {
  components: {
    ListFilter,
    DateField,
    FormDialog,
    UserOrGuestSelection
  },
  props: ['assembly'],
  emits: ['changed'],
  data: () => ({
    shown: [],
    showProcurationDialogFlag: false,
    showCorrespondenceDialogFlag: false,
    received: undefined,
    participant: undefined,
    showSent: false,
    sentText: '',
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore, useCondoStore),
    headers () {
      return [
        { title: this.$t('estate.owner'), key: 'fullname' },
        { title: this.$t('meeting.assembly.votes'), key: 'weight' },
        { title: this.$t('meeting.assembly.attendance'), key: 'attendance' },
        { title: this.$t('form.actions'), key: 'actions', sortable: false }
      ]
    },
    rows () {
      return (this.assembly.participants || []).map(participant => ({
        participant,
        fullname: getName(participant.refs?.owner),
        weight: participant.profitweight !== undefined && participant.profitweight !== participant.weight ? participant.weight + ' (' + this.$t('meeting.assembly.profits') + ': ' + participant.profitweight + ')' : participant.weight < participant.fraction ? participant.weight + ' (' + participant.fraction + ')' : participant.weight,
        attendance: this.getAttendance(participant)
      }))
    }
  },
  methods: {
    getName,
    getAttendance (participant) {
      if (participant.left) {
        return this.$t('meeting.assembly.left')
      }
      if (participant.procuration) {
        return this.$t('meeting.assembly.representedby', { name: getName(participant.refs?.procuration) })
      }
      if (participant.correspondence) {
        return this.$t('meeting.assembly.correspondence_received', { date: this.$date(participant.correspondence + 'T00:00') })
      }
      return participant.attend ? this.$t('meeting.assembly.present') : ''
    },
    canAttend (participant) {
      return ['published', 'opened'].includes(this.assembly.state) && participant.code && (!participant.confirmed?.length || !!participant.correspondence) &&
        (this.condoStore.hasWritePermission || (participant.owner === this.authStore.user._id && !participant.correspondence))
    },
    isThere ({ attend, procuration, correspondence }) {
      return attend || !!procuration || !!correspondence
    },
    /** The minutes say who arrived or left, and before which vote. */
    async presence (participant) {
      try {
        await ConnectorService.call(this.assembly.condo, 'post', '/meeting/assembly/' + this.assembly._id + '/live', { action: 'presence', code: participant.code, remote: !participant.remote })
        this.$emit('changed')
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    move (participant, type) {
      const items = this.assembly.agenda.filter(({ majority, ended }) => majority !== 'none' && !ended).map(({ _id, label }) => ({ value: _id, label }))
      this.$refs.dialog.open({
        title: this.$t('meeting.assembly.' + type) + ': ' + getName(participant.refs?.owner), text: this.$t('meeting.assembly.' + type + '_help'),
        fields: [{ key: 'agendaitem', label: this.$t('meeting.assembly.movement_item'), type: 'select', items }], values: {},
        save: values => ConnectorService.call(this.assembly.condo, 'post', '/meeting/assembly/' + this.assembly._id + '/participant/' + encodeURIComponent(participant.code) + '/movement', { ...values, type }),
        saved: () => this.$emit('changed')
      })
    },
    /** The votes received by correspondence can be recorded before the assembly. */
    canVote ({ canvote, code, correspondence }) {
      return canvote && code && (this.assembly.state === 'opened' || (this.assembly.state === 'published' && !!correspondence))
    },
    /** The representatives who are not members vote with a link received by email. */
    canSendLink (participant) {
      const representative = participant.refs?.procuration
      return ['published', 'opened'].includes(this.assembly.state) && participant.code && !participant.voted &&
        representative?.link && representative.contact?.email &&
        (this.condoStore.hasWritePermission || participant.owner === this.authStore.user._id)
    },
    showDone (text) {
      this.sentText = text
      this.showSent = true
    },
    async askSms () {
      const call = method => ConnectorService.call(this.assembly.condo, method, '/meeting/assembly/' + this.assembly._id + '/sms')
      this.sending = true
      try {
        const { provider, people } = await call('get')
        if (!provider || people.length === 0) {
          return this.showDone(this.$t(provider ? 'sms.nobody' : 'sms.connect'))
        }
        this.$refs.dialog.open({
          title: this.$t('sms.assembly'), text: this.$t('sms.assembly_help', { name: provider, names: people.map(({ name, mobile }) => name + ' (' + mobile + ')').join(', ') }), confirm: true,
          save: () => call('post'), saved: ({ sent }) => this.showDone(this.$t('sms.assembly_done', { count: sent }))
        })
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    },
    async sendLink ({ code }) {
      this.sending = true
      try {
        await CondominiumService.sendAssemblyLink(this.$route.params.condoid, this.$route.params.assemblyid, code)
        this.showDone(this.$t('meeting.assembly.link_sent'))
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    },
    getVoteLink (participant) {
      return '/condominium/' + this.assembly.condo + '/meeting/' + this.assembly._id + '/participant/' + encodeURIComponent(participant.code) + '/vote'
    },
    showProcurationDialog (participant) {
      this.participant = participant
      this.showProcurationDialogFlag = true
    },
    showCorrespondenceDialog (participant) {
      this.participant = participant
      this.received = participant.correspondence
      this.showCorrespondenceDialogFlag = true
    },
    /** Then the votes of the form are recorded in the page to vote. */
    async saveCorrespondence () {
      if (await this.attend(this.participant, { type: 'correspondence', date: this.received })) {
        this.$router.push(this.getVoteLink(this.participant))
      }
    },
    async attend (participant, form) {
      this.sending = true
      try {
        await CondominiumService.setAssemblyParticipantAttendance(this.$route.params.condoid, this.$route.params.assemblyid, participant.code, form)
        this.showProcurationDialogFlag = false
        this.showCorrespondenceDialogFlag = false
        this.$emit('changed')
        return true
      } catch (error) {
        UIService.showRestError(error)
        return false
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
