<template>
  <v-card>
    <v-card-title v-if="assembly.type">{{ $t('meeting.assembly.' + assembly.type) }}: {{ assembly.label }}</v-card-title>
    <v-card-subtitle v-if="participant">{{ getName(participant.refs.owner) }} - {{ $t('meeting.assembly.votecount', { count: participant.weight, total: assembly.totalweight }) }}</v-card-subtitle>

    <v-card-text v-if="participant">
      <AssemblyLive :assembly="assembly" :refresh="refresh" @connection="connected = $event" />
      <v-stepper-vertical :model-value="step" hide-actions>
        <v-stepper-vertical-item :value="1" :complete="step > 1" :title="$t('meeting.assembly.attendance')" hide-actions>
          <v-btn v-if="canAttend && assembly.conference && assembly.state === 'published'" class="mb-3" color="primary" :disabled="sending" @click="attend({ type: 'self', remote: true })">{{ $t('live.request') }}</v-btn>
          <UserOrGuestSelection v-if="canAttend" :btn_update="$t('form.continue')" :hint="$t('meeting.assembly.link_hint')" :selfchoice="$t('meeting.assembly.selfparticipate')" :sending="sending" @onSubmitConfirmed="attend" />
          <p v-else>{{ $t('meeting.assembly.attendance_closed') }}</p>
        </v-stepper-vertical-item>
        <v-stepper-vertical-item :value="2" :complete="step > 2" :title="$t('meeting.assembly.vote')" hide-actions>
          <p class="mb-4">
            {{ participant.remoteRequested ? $t("live.requested") : attendance }}
            <v-btn v-if="canAttend" variant="text" color="primary" size="small" :disabled="sending" @click="changing = true">{{ $t('meeting.assembly.attendance_change') }}</v-btn>
          </p>
          <p v-if="participant.correspondence && !participant.canvote">{{ $t('meeting.assembly.correspondence_owner') }}</p>
          <p v-else-if="assembly.state === 'published' && !participant.correspondence">{{ $t('meeting.assembly.vote_later', { date: $datetime(assembly.date) }) }}</p>
          <p v-else-if="!participant.canvote">{{ $t('meeting.assembly.vote_representative') }}</p>
          <AssemblyBallot v-else :key="assembly.live?.item" :connected="connected" :assembly="assembly" :participant="participant" :sending="sending" @vote="vote" @confirm="send('confirmAssemblyParticipantVotes')" />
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
  </v-card>
</template>

<script>
import AssemblyLive from '@/components/AssemblyLive.vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import UserOrGuestSelection from '../../components/form/UserOrGuestSelection.vue'
import AssemblyBallot from '../../components/AssemblyBallot.vue'
import AssemblyResults from '../../components/AssemblyResults.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName } from '@/utils/assembly'

export default {
  name: 'AssemblyVote',
  components: {
    AssemblyLive,
    UserOrGuestSelection,
    AssemblyBallot,
    AssemblyResults
  },
  data: () => ({
    connected: false,
    assembly: {},
    sending: false,
    changing: false
  }),
  computed: {
    ...mapStores(useAuthStore, useCondoStore),
    participant () {
      return this.assembly.participants?.[this.assembly.refs.participant]
    },
    canAttend () {
      return ['published', 'opened'].includes(this.assembly.state) && !this.participant.confirmed?.length &&
        (this.condoStore.hasWritePermission || (this.participant.owner === this.authStore.user._id && !this.participant.correspondence))
    },
    attendance () {
      const { procuration, correspondence, refs } = this.participant
      if (procuration) {
        return this.$t('meeting.assembly.representedby', { name: getName(refs.procuration) })
      }
      return correspondence
        ? this.$t('meeting.assembly.correspondence_received', { date: this.$date(correspondence + 'T00:00') })
        : this.$t('meeting.assembly.present')
    },
    step () {
      if (this.participant.voted || ['closed', 'failed', 'canceled'].includes(this.assembly.state)) {
        return 3
      }
      return (this.participant.remoteRequested || this.participant.attend || this.participant.procuration || this.participant.correspondence) && !this.changing ? 2 : 1
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    getName,
    refresh (live = false) {
      return CondominiumService.getAssemblyByParticipant(this.$route.params.condoid, this.$route.params.assemblyid, this.$route.params.code, true).then(
        (assembly) => {
          if (this.assembly.live?.revision > assembly.live?.revision) return
          this.assembly = assembly
        },
        error => {
          if (live !== true) UIService.showRestError(error)
          return false
        }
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
      return this.send('setAssemblyParticipantVote', value, item._id)
    }
  }
}
</script>
