<template>
  <v-card>
    <v-card-title v-if="assembly.type">{{ $t('meeting.assembly.' + assembly.type) }}: {{ assembly.label }}</v-card-title>
    <v-card-subtitle v-if="participant">{{ getName(participant.refs.owner) }} - {{ $t('meeting.assembly.votecount', { count: participant.weight, total: assembly.totalweight }) }}</v-card-subtitle>

    <v-card-text v-if="participant">
      <v-stepper-vertical :model-value="step" hide-actions>
        <v-stepper-vertical-item :value="1" :complete="step > 1" :title="$t('meeting.assembly.attendance')" hide-actions>
          <UserOrGuestSelection v-if="canAttend" :btn_update="$t('form.continue')" :selfchoice="$t('meeting.assembly.selfparticipate')" :sending="sending" @onSubmitConfirmed="attend" />
          <p v-else>{{ $t('meeting.assembly.attendance_closed') }}</p>
        </v-stepper-vertical-item>
        <v-stepper-vertical-item :value="2" :complete="step > 2" :title="$t('meeting.assembly.vote')" hide-actions>
          <p class="mb-4">
            {{ participant.procuration ? $t('meeting.assembly.representedby', { name: getName(participant.refs.procuration) }) : $t('meeting.assembly.present') }}
            <v-btn v-if="canAttend" variant="text" color="primary" size="small" :disabled="sending" @click="changing = true">{{ $t('meeting.assembly.attendance_change') }}</v-btn>
          </p>
          <p v-if="assembly.state === 'published'">{{ $t('meeting.assembly.vote_later', { date: $datetime(assembly.date) }) }}</p>
          <p v-else-if="!participant.canvote">{{ $t('meeting.assembly.vote_representative') }}</p>
          <template v-else>
            <p class="mb-4">{{ $t('meeting.assembly.vote_descr') }}</p>
            <v-card v-for="{ item, section } in items" :key="item._id" variant="outlined" class="mb-4">
              <v-card-title>{{ section }} {{ item.label }}<template v-if="item.secondof"> - {{ $t('meeting.assembly.secondvote') }}</template></v-card-title>
              <v-card-subtitle>{{ $t('meeting.assembly.majority_' + item.majority) }}</v-card-subtitle>
              <v-card-text>
                <p class="ballot-description mb-3">{{ item.description }}</p>
                <VoteChoice v-if="isVotable(item)" :model-value="participant.votes[item._id] || null" :disabled="sending || isConfirmed(participant, item)" @update:model-value="vote(item, $event)" />
                <span v-else class="text-medium-emphasis">{{ $t('meeting.assembly.novote_item') }}</span>
              </v-card-text>
            </v-card>
            <v-btn color="primary" :disabled="sending || missing > 0" @click="votediag = true">{{ $t('meeting.assembly.confirmvotes') }}</v-btn>
            <span v-if="missing > 0" class="ml-4">{{ $t('meeting.assembly.votes_missing', { count: missing }) }}</span>
          </template>
        </v-stepper-vertical-item>
        <v-stepper-vertical-item :value="3" :title="$t('meeting.assembly.stats')" hide-actions>
          <p v-if="participant.voted">{{ $t('meeting.assembly.voteconfirmed') }}</p>
          <AssemblyResults v-if="assembly.state === 'closed'" :assembly="assembly" />
          <p v-else-if="assembly.state === 'opened'">{{ $t('meeting.assembly.stats_later') }}</p>
          <p v-else>{{ $t('meeting.assembly.state.' + assembly.state) }}</p>
        </v-stepper-vertical-item>
      </v-stepper-vertical>
    </v-card-text>

    <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

    <v-card-actions>
      <v-btn variant="text" @click="$router.push('/condominium/' + $route.params.condoid + '/meeting/' + $route.params.assemblyid)">{{ $t('meeting.assembly.back') }}</v-btn>
    </v-card-actions>

    <v-dialog v-model="votediag" max-width="600">
      <v-card>
        <v-card-title>{{ $t('meeting.assembly.confirmvotes') }}</v-card-title>
        <v-card-text>{{ $t('meeting.assembly.voteconfirm') }}</v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="votediag = false">{{ $t('form.no') }}</v-btn>
          <v-btn color="primary" variant="text" @click="confirm">{{ $t('form.yes') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import UserOrGuestSelection from '../../components/form/UserOrGuestSelection.vue'
import VoteChoice from '../../components/form/VoteChoice.vue'
import AssemblyResults from '../../components/AssemblyResults.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName, getSections, isConfirmed, isVotable } from '@/utils/assembly'

export default {
  name: 'AssemblyVote',
  components: {
    UserOrGuestSelection,
    VoteChoice,
    AssemblyResults
  },
  data: () => ({
    assembly: {},
    sending: false,
    changing: false,
    votediag: false
  }),
  computed: {
    ...mapStores(useAuthStore, useCondoStore),
    participant () {
      return this.assembly.participants?.[this.assembly.refs.participant]
    },
    items () {
      const sections = getSections(this.assembly.agenda)
      return this.assembly.agenda.map((item, index) => ({ item, section: sections[index] })).filter(({ item }) => item.state === 'opened' && !item.ended)
    },
    missing () {
      return this.assembly.agenda.filter(item => isVotable(item) && !this.participant.votes[item._id]).length
    },
    canAttend () {
      return ['published', 'opened'].includes(this.assembly.state) && !this.participant.confirmed?.length &&
        (this.condoStore.hasWritePermission || this.participant.owner === this.authStore.user._id)
    },
    step () {
      if (this.participant.voted || ['closed', 'failed', 'canceled'].includes(this.assembly.state)) {
        return 3
      }
      return (this.participant.attend || this.participant.procuration) && !this.changing ? 2 : 1
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    getName,
    isConfirmed,
    isVotable,
    refresh () {
      return CondominiumService.getAssemblyByParticipant(this.$route.params.condoid, this.$route.params.assemblyid, this.$route.params.code, true).then(
        (assembly) => {
          this.assembly = assembly
        },
        UIService.showRestError
      )
    },
    async send (method, ...params) {
      const { condoid, assemblyid, code } = this.$route.params
      this.sending = true
      try {
        await CondominiumService[method](condoid, assemblyid, code, ...params)
        this.changing = false
      } catch (error) {
        UIService.showRestError(error)
      }
      // Even after a failure: the assembly can be closed in the meantime
      await this.refresh()
      this.sending = false
    },
    attend (form) {
      return this.send('setAssemblyParticipantAttendance', form)
    },
    vote (item, value) {
      // Selecting the same choice again keeps it
      return value ? this.send('setAssemblyParticipantVote', value, item._id) : undefined
    },
    confirm () {
      this.votediag = false
      return this.send('confirmAssemblyParticipantVotes')
    }
  }
}
</script>
<style scoped>
.ballot-description {
  white-space: pre-line;
}
</style>
