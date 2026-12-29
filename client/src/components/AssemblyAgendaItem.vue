<template>
<div class="card-expansion">
  <v-card>
    <v-card-title class="d-flex align-center">
      {{ section }} {{ agendaitem.label }}<template v-if="agendaitem.secondof">&nbsp;- {{ $t('meeting.assembly.secondvote') }}</template>
      <v-spacer></v-spacer>
      <v-chip v-if="agendaitem.amended" size="small" class="mr-2">{{ $t('meeting.assembly.amended') }}</v-chip>
      <v-chip v-if="withdrawn" size="small">{{ $t('meeting.assembly.withdrawn') }}</v-chip>
      <v-chip v-else-if="agendaitem.ended" size="small">{{ $t('meeting.assembly.ended') }}</v-chip>
      <v-chip v-else-if="result && (meetingstate === 'closed' || agendaitem.ballot?.closedAt)" :color="result.adopted ? 'success' : 'error'" size="small">{{ $t(result.adopted ? 'meeting.assembly.adopted' : 'meeting.assembly.rejected') }}</v-chip>
    </v-card-title>
    <v-card-subtitle>{{ $t('meeting.assembly.majority_' + agendaitem.majority) }}</v-card-subtitle>

    <v-card-actions v-if="canEdit">
      <v-btn v-if="meetingstate === 'opened' && votable && (!live || (live.phase === 'voting' && live.item === agendaitem._id))" @click="openVotes" color="primary" :disabled="sending" variant="elevated" prepend-icon="mdi-vote">
        {{ $t('meeting.assembly.recordvotes') }}
      </v-btn>
      <v-btn v-if="meetingstate === 'opened' && result?.secondvote" @click="showSecondDialog = true" :disabled="sending" variant="elevated" prepend-icon="mdi-numeric-2-circle">
        {{ $t('meeting.assembly.secondvote') }}
      </v-btn>
      <v-btn v-if="running" @click="openEdit(true)" :disabled="sending" variant="elevated" prepend-icon="mdi-text-box">
        {{ $t('meeting.assembly.addmention') }}
      </v-btn>
      <v-btn v-if="running && !agendaitem.ended && !agendaitem.ballot" @click="update({ state: withdrawn ? 'opened' : 'notapplicable' })" :disabled="sending" variant="text">
        {{ $t(withdrawn ? 'meeting.assembly.restore' : 'meeting.assembly.withdraw') }}
      </v-btn>
      <v-btn v-if="meetingstate === 'opened' && votable && correspondence && !agendaitem.ballot" @click="update({ amended: !agendaitem.amended })" :disabled="sending" :title="$t('meeting.assembly.amended_descr')" variant="text">
        {{ $t(agendaitem.amended ? 'meeting.assembly.amend_undo' : 'meeting.assembly.amend') }}
      </v-btn>
      <v-btn v-if="meetingstate === 'draft'" @click="openEdit(false)" :disabled="sending" variant="elevated" prepend-icon="mdi-pencil">
        {{ $t('form.edit') }}
      </v-btn>
    </v-card-actions>

    <v-card-text>
      <div class="agenda-description">{{ agendaitem.description }}</div>
      <AssemblyEstimate :estimate="agendaitem.estimate" />
      <p v-if="agendaitem.amended" class="mt-3">{{ $t('meeting.assembly.amended_descr') }}</p>
      <p v-if="agendaitem.mention" class="mt-3"><strong>{{ $t('meeting.assembly.mention') }}:</strong> {{ agendaitem.mention }}</p>
    </v-card-text>
  </v-card>

  <v-dialog v-model="showEditDialog" max-width="800">
    <v-card>
      <v-card-title>{{ $t(mentiononly ? 'meeting.assembly.addmention' : 'meeting.assembly.agenda_item') }}</v-card-title>
      <v-form @submit.prevent="$validated($event, save)">
        <v-card-text>
          <template v-if="!mentiononly">
            <v-text-field v-model="form.label" :disabled="sending" :label="$t('meeting.assembly.label')"
              :rules="$rules('required', $t('meeting.assembly.label'))" required></v-text-field>
            <v-select v-model="form.majority" :label="$t('meeting.assembly.majority')" :hint="$t('meeting.assembly.majority_' + form.majority + '_descr')" persistent-hint class="mb-4"
              :items="majorityTypes" item-title="label" item-value="value" :rules="$rules('required', $t('meeting.assembly.majority'))"></v-select>
            <v-checkbox v-if="condoStore.isSCI" v-model="form.profits" :disabled="sending" :label="$t('meeting.assembly.profits')" :hint="$t('meeting.assembly.profits_descr')" persistent-hint density="compact" class="mb-4"></v-checkbox>
            <v-textarea v-model="form.description" :disabled="sending" :label="$t('meeting.assembly.description')"
              :rules="$rules('required', $t('meeting.assembly.description'))" required></v-textarea>
          </template>
          <v-textarea v-else v-model="form.mention" :disabled="sending" maxlength="2096" :label="$t('meeting.assembly.mention')"></v-textarea>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="showEditDialog = false">{{ $t('form.cancel') }}</v-btn>
          <v-btn color="primary" variant="text" type="submit" :disabled="sending">{{ $t('form.save') }}</v-btn>
        </v-card-actions>
      </v-form>
    </v-card>
  </v-dialog>

  <v-dialog v-model="showSecondDialog" max-width="600">
    <v-card>
      <v-card-title>{{ $t('meeting.assembly.secondvote') }}</v-card-title>
      <v-card-text>{{ $t('meeting.assembly.secondvote_descr', { majority: $t('meeting.assembly.majority_' + (result?.secondvote || 'none')) }) }}</v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" @click="showSecondDialog = false">{{ $t('form.no') }}</v-btn>
        <v-btn color="primary" variant="text" :disabled="sending" @click="startSecondVote">{{ $t('form.yes') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog v-model="showVotesDialog" max-width="900" scrollable>
    <v-card>
      <v-card-title>{{ $t('meeting.assembly.recordvotes') }}: {{ agendaitem.label }}</v-card-title>
      <v-card-text>
        <p class="mb-4">{{ $t(live ? 'live.final' : 'meeting.assembly.recordvotes_descr') }}</p>
        <v-table density="compact">
          <tbody>
            <tr v-for="participant in participants" :key="participant.owner">
              <td>
                {{ getName(participant.refs?.owner) }} ({{ getWeight(participant) }})
                <div v-if="participant.procuration" class="text-medium-emphasis">{{ $t('meeting.assembly.representedby', { name: getName(participant.refs?.procuration) }) }}</div>
                <div v-else-if="participant.correspondence" class="text-medium-emphasis">{{ $t('meeting.assembly.correspondence_received', { date: $date(participant.correspondence + 'T00:00') }) }}</div>
              </td>
              <td class="text-right">
                <VoteChoice v-model="votes[participant.owner]" :disabled="sending || isConfirmed(participant, agendaitem) || !!(live && (participant.correspondence || participant.left || (participant.remoteRequested && !participant.attend)))" />
              </td>
            </tr>
          </tbody>
        </v-table>
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" @click="showVotesDialog = false">{{ $t('form.cancel') }}</v-btn>
        <v-btn color="primary" variant="text" :disabled="sending" @click="saveVotes">{{ $t('form.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</div>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import AssemblyEstimate from './AssemblyEstimate.vue'
import VoteChoice from '@/components/form/VoteChoice.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName, isConfirmed, isVotable } from '@/utils/assembly'

export default {
  props: ['live', 'section', 'agendaitem', 'meetingstate', 'canEdit', 'result', 'participants'],
  emits: ['changed'],
  components: {
    AssemblyEstimate,
    VoteChoice
  },
  data: () => ({
    showEditDialog: false,
    showVotesDialog: false,
    showSecondDialog: false,
    mentiononly: false,
    form: {},
    votes: {},
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    withdrawn () {
      return this.agendaitem.state === 'notapplicable'
    },
    votable () {
      return isVotable(this.agendaitem)
    },
    /** An amendment only matters for the votes given before the assembly. */
    correspondence () {
      return (this.participants || []).some(({ correspondence }) => correspondence)
    },
    running () {
      return this.meetingstate === 'published' || this.meetingstate === 'opened'
    },
    majorityTypes () {
      return ['none', 'simple', 'absolute', 'double', ...(this.condoStore.isSCI ? ['unanimity'] : [])].map(value => ({ label: this.$t('meeting.assembly.majority_' + value), value }))
    }
  },
  methods: {
    getName,
    isConfirmed,
    getWeight ({ weight, profitweight }) {
      return this.agendaitem.profits ? profitweight ?? weight : weight
    },
    startSecondVote () {
      return this.send(CondominiumService.startAssemblySecondVote(this.$route.params.condoid, this.$route.params.assemblyid, this.agendaitem._id))
    },
    openEdit (mentiononly) {
      this.mentiononly = mentiononly
      this.form = { ...this.agendaitem }
      this.showEditDialog = true
    },
    save () {
      return this.update(this.mentiononly ? { mention: this.form.mention || '' } : this.form)
    },
    update (values) {
      return this.send(CondominiumService.updateAssemblyAgendaItem(this.$route.params.condoid, this.$route.params.assemblyid, this.agendaitem._id, values))
    },
    openVotes () {
      this.votes = Object.fromEntries(this.participants.map(({ owner, votes }) => [owner, votes?.[this.agendaitem._id] || null]))
      this.showVotesDialog = true
    },
    saveVotes () {
      // Only the ones changed here: the other participants can vote at the same time
      const changes = this.participants
        .filter(p => !this.live || (!isConfirmed(p, this.agendaitem) && this.votes[p.owner]))
        .filter(({ owner, votes }) => (votes?.[this.agendaitem._id] || null) !== (this.votes[owner] || null))
        .map(({ owner }) => [owner, this.votes[owner] || null])
      return this.send(CondominiumService.updateAssemblyAgendaItemVotes(
        this.$route.params.condoid, this.$route.params.assemblyid, this.agendaitem._id, Object.fromEntries(changes)
      ))
    },
    async send (request) {
      this.sending = true
      try {
        await request
        this.showEditDialog = false
        this.showVotesDialog = false
        this.showSecondDialog = false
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
<style scoped>
.agenda-description {
  white-space: pre-line;
}
</style>
