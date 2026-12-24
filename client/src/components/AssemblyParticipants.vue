<template>
  <div>
    <v-data-table :headers="headers" :items="rows" :sort-by="[{ key: 'fullname' }]">
      <template v-slot:item.attendance="{ item }">
        {{ item.attendance }}
        <v-icon v-if="item.participant.voted" color="success" size="small" :title="$t('meeting.assembly.voteconfirmed')">mdi-check-circle</v-icon>
      </template>
      <template v-slot:item.actions="{ item: { participant } }">
        <template v-if="canAttend(participant)">
          <v-btn v-if="!participant.attend" color="primary" size="small" class="ma-1" :disabled="sending" @click="attend(participant, { type: 'self' })">{{ $t('meeting.assembly.attend') }}</v-btn>
          <v-btn size="small" class="ma-1" :disabled="sending" @click="showProcurationDialog(participant)">{{ $t('meeting.assembly.procuration_define') }}</v-btn>
          <v-btn v-if="participant.attend || participant.procuration" size="small" class="ma-1" :disabled="sending" @click="attend(participant, { type: 'absent' })">{{ $t('meeting.assembly.absent') }}</v-btn>
        </template>
        <v-btn v-if="assembly.state === 'opened' && participant.canvote && participant.code" color="primary" @click="$router.push(getVoteLink(participant))" :title="$t('meeting.assembly.vote')" icon variant="text">
          <v-icon>mdi-vote</v-icon>
        </v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>

    <v-dialog v-model="showProcurationDialogFlag" max-width="800" scrollable>
      <UserOrGuestSelection :title="$t('meeting.assembly.procuration')" :btn_update="$t('form.save')" :sending="sending" @onSubmitConfirmed="attend(participant, $event)" />
    </v-dialog>
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import UserOrGuestSelection from '@/components/form/UserOrGuestSelection.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName } from '@/utils/assembly'

export default {
  components: {
    UserOrGuestSelection
  },
  props: ['assembly'],
  emits: ['changed'],
  data: () => ({
    showProcurationDialogFlag: false,
    participant: undefined,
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
        weight: participant.weight < participant.fraction ? participant.weight + ' (' + participant.fraction + ')' : participant.weight,
        attendance: this.getAttendance(participant)
      }))
    }
  },
  methods: {
    getAttendance (participant) {
      if (participant.procuration) {
        return this.$t('meeting.assembly.representedby', { name: getName(participant.refs?.procuration) })
      }
      return participant.attend ? this.$t('meeting.assembly.present') : ''
    },
    canAttend (participant) {
      return ['published', 'opened'].includes(this.assembly.state) && participant.code && !participant.confirmed?.length &&
        (this.condoStore.hasWritePermission || participant.owner === this.authStore.user._id)
    },
    getVoteLink (participant) {
      return '/condominium/' + this.assembly.condo + '/meeting/' + this.assembly._id + '/participant/' + encodeURIComponent(participant.code) + '/vote'
    },
    showProcurationDialog (participant) {
      this.participant = participant
      this.showProcurationDialogFlag = true
    },
    async attend (participant, form) {
      this.sending = true
      try {
        await CondominiumService.setAssemblyParticipantAttendance(this.$route.params.condoid, this.$route.params.assemblyid, participant.code, form)
        this.showProcurationDialogFlag = false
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
