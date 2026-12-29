<template>
  <div class="w-100">
    <v-alert v-if="invalid" type="warning" color="orange-darken-4" variant="tonal">{{ $t('error.codes.link_invalid') }}</v-alert>
    <v-card v-if="ballot">
      <v-card-title class="text-wrap">{{ $t('meeting.assembly.' + assembly.type) }}: {{ assembly.label }}</v-card-title>
      <v-card-subtitle class="text-wrap">{{ [ballot.condo, $datetime(assembly.date), assembly.place].filter(Boolean).join(' - ') }}</v-card-subtitle>
      <v-card-text>
        <AssemblyLive :assembly="assembly" :refresh="refresh" :token="token" @connection="connected = $event" />
      <p class="mb-4">{{ $t('meeting.assembly.link_welcome', { name: getName(ballot.representative) }) }}</p>
        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <SheetSignButton v-if="ballot.sheet" :name="getName(ballot.representative)" :save="signSheet" @signed="refresh" />
        <v-expansion-panels v-if="assembly.state === 'opened'" v-model="opened" :mandatory="ballot.participants.length === 1 && 'force'">
          <v-expansion-panel v-for="participant in ballot.participants" :key="participant.code" :value="participant.code">
            <v-expansion-panel-title>
              <v-icon class="mr-2" :color="participant.voted ? 'success' : undefined">{{ participant.voted ? 'mdi-check-circle' : 'mdi-vote' }}</v-icon>
              {{ getName(participant.refs.owner) }} - {{ $t('meeting.assembly.votecount', { count: participant.weight, total: assembly.totalweight }) }}
            </v-expansion-panel-title>
            <v-expansion-panel-text>
              <p v-if="participant.voted">{{ $t('meeting.assembly.voteconfirmed') }}</p>
              <AssemblyBallot v-else :token="token" :key="assembly.live?.item" :connected="connected" :assembly="assembly" :participant="participant" :sending="sending"
                @vote="(item, value) => send('setVote', participant.code, item._id, value)" @confirm="send('confirmVotes', participant.code)" />
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>

        <template v-else-if="assembly.state === 'published'">
          <v-alert type="info" variant="tonal" class="mb-4">{{ $t('meeting.assembly.vote_later', { date: $datetime(assembly.date) }) }}</v-alert>
          <h3 class="text-title-large mb-2">{{ $t('meeting.assembly.link_represented') }}</h3>
          <ul class="ml-6 mb-4">
            <li v-for="participant in ballot.participants" :key="participant.code">{{ getName(participant.refs.owner) }}</li>
          </ul>
          <h3 class="text-title-large mb-2">{{ $t('meeting.assembly.agenda') }}</h3>
          <div v-for="({ _id, label, description }, index) in assembly.agenda" :key="_id" class="mb-3">
            <strong>{{ sections[index] }} {{ label }}</strong>
            <p class="agenda-description">{{ description }}</p>
            <AssemblyAttachments :assembly="assembly" :item="assembly.agenda[index]" :token="token" />
          </div>
        </template>

        <v-alert v-else type="info" variant="tonal">{{ $t('meeting.assembly.link_ended') }}</v-alert>
      </v-card-text>
    </v-card>
  </div>
</template>

<script>
import AssemblyAttachments from '@/components/AssemblyAttachments.vue'
import AssemblyLive from '@/components/AssemblyLive.vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import AssemblyBallot from '@/components/AssemblyBallot.vue'
import SheetSignButton from '@/components/SheetSignButton.vue'
import SignatureService from '@/services/SignatureService'
import UIService from '@/services/UIService'
import VoteService from '@/services/VoteService'
import { getName, getSections } from '@/utils/assembly'

/** Page of a representative who is not a member: from the link of their email, or from a notification with only the assembly. */
export default {
  name: 'RepresentativeVote',
  components: {
    AssemblyAttachments,
    AssemblyLive,
    AssemblyBallot,
    SheetSignButton
  },
  data: () => ({
    connected: false,
    token: undefined,
    ballot: undefined,
    invalid: false,
    sending: false,
    opened: undefined
  }),
  computed: {
    ...mapStores(useAuthStore),
    assembly () {
      return this.ballot.assembly
    },
    sections () {
      return getSections(this.assembly.agenda)
    }
  },
  mounted: async function () {
    const { token } = this.$route.params
    if (/^[0-9a-f]{24}$/.test(token)) {
      if (!this.authStore.status.loggedIn) {
        this.$router.replace('/login')
        return
      }
      try {
        this.token = (await VoteService.getToken(token)).token
      } catch {
        this.invalid = true
        return
      }
    } else {
      this.token = token
    }
    await this.refresh()
    this.opened = this.ballot?.participants.find(({ voted }) => !voted)?.code
  },
  methods: {
    getName,
    signSheet (image) {
      return SignatureService.signSheet(this.token, image)
    },
    async refresh (live = false) {
      try {
        const ballot = await VoteService.getBallot(this.token)
        if (this.ballot?.assembly.live?.revision > ballot.assembly.live?.revision) return
        this.ballot = ballot
      } catch (error) {
        if (error?.data?.code === 'link_invalid') {
          this.ballot = undefined
          this.invalid = true
        } else if (live !== true) {
          UIService.showRestError(error)
        }
        return false
      }
    },
    async send (method, ...params) {
      this.sending = true
      try {
        await VoteService[method](this.token, ...params)
      } catch (error) {
        UIService.showRestError(error)
      }
      // Even after a failure: the assembly can be closed, or the procuration removed in the meantime
      await this.refresh()
      this.sending = false
    }
  }
}
</script>
<style scoped>
.agenda-description {
  white-space: pre-line;
}
</style>
