<template>
  <div>
    <template v-if="assembly.live">
      <AssemblyEstimate v-if="active?.estimate?.owner === participant.owner" :key="active?._id" :estimate="active?.estimate" />
      <template v-if="assembly.live.phase === 'voting' && active">
        <p v-if="isConfirmed(participant, active)">{{ $t('meeting.assembly.voteconfirmed') }}</p>
        <p v-else-if="participant.remoteRequested && !participant.attend">{{ $t('live.pending') }}</p>
        <template v-else-if="!participant.left && !participant.correspondence">
          <VoteChoice v-model="choice" :disabled="sending || !connected" />
          <v-btn class="mt-3" color="primary" :disabled="!connected || !choice || sending" @click="$emit('vote', active, choice)">{{ $t('live.confirm') }}</v-btn>
        </template>
      </template>
    </template>
    <template v-else>
    <p class="mb-4">{{ $t('meeting.assembly.vote_descr') }}</p>
    <v-card v-for="{ item, section } in items" :key="item._id" variant="outlined" class="mb-4">
      <v-card-title class="text-wrap">{{ section }} {{ item.label }}<template v-if="item.secondof"> - {{ $t('meeting.assembly.secondvote') }}</template></v-card-title>
      <v-card-subtitle>{{ $t('meeting.assembly.majority_' + item.majority) }}</v-card-subtitle>
      <v-card-text>
        <p class="ballot-description mb-3">{{ item.description }}</p>
        <AssemblyEstimate v-if="item.estimate?.owner === participant.owner" :estimate="item.estimate" />
        <AssemblyAttachments :assembly="assembly" :item="item" :token="token" />
        <VoteChoice v-if="isVotable(item)" :model-value="participant.votes[item._id] || null" :disabled="sending || isConfirmed(participant, item)" @update:model-value="vote(item, $event)" />
        <span v-else class="text-medium-emphasis">{{ $t('meeting.assembly.novote_item') }}</span>
      </v-card-text>
    </v-card>
    <v-btn color="primary" :disabled="sending || missing > 0" @click="votediag = true">{{ $t('meeting.assembly.confirmvotes') }}</v-btn>
    <span v-if="missing > 0" class="ml-4">{{ $t('meeting.assembly.votes_missing', { count: missing }) }}</span>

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
    </template>
  </div>
</template>

<script>
import AssemblyAttachments from './AssemblyAttachments.vue'
import AssemblyEstimate from './AssemblyEstimate.vue'
import VoteChoice from './form/VoteChoice.vue'
import { getSections, isConfirmed, isVotable } from '@/utils/assembly'

/** Votes of one participant. */
export default {
  name: 'AssemblyBallot',
  components: {
    AssemblyEstimate,
    AssemblyAttachments,
    VoteChoice
  },
  props: ['token', 'connected', 'assembly', 'participant', 'sending'],
  emits: ['vote', 'confirm'],
  data: () => ({
    choice: null,
    votediag: false
  }),
  computed: {
    active () {
      return this.assembly.agenda.find(item => item._id === this.assembly.live?.item)
    },
    items () {
      const sections = getSections(this.assembly.agenda)
      return this.assembly.agenda.map((item, index) => ({ item, section: sections[index] })).filter(({ item }) => item.state === 'opened' && !item.ended)
    },
    missing () {
      return this.assembly.agenda.filter(item => isVotable(item) && !this.participant.votes[item._id]).length
    }
  },
  methods: {
    isConfirmed,
    isVotable,
    vote (item, value) {
      // Selecting the same choice again keeps it
      if (value) {
        this.$emit('vote', item, value)
      }
    },
    confirm () {
      this.votediag = false
      this.$emit('confirm')
    }
  }
}
</script>
<style scoped>
.ballot-description {
  white-space: pre-line;
}
</style>
