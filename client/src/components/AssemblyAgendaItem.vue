<template>
<div class="card-expansion">
  <v-card>
    <v-card-title>{{ section }} {{ agendaitem.label }}</v-card-title>
    <v-card-subtitle>{{ $t('meeting.assembly.majority_' + agendaitem.majority) }}</v-card-subtitle>

    <v-card-actions>
      <div>
        <v-btn color="primary" v-if="meetingstate === 'opened' && canVote" @click="showVoteDialog = true" :disabled="sending || voted">
          <v-icon>mdi-vote</v-icon>
          {{ $t('meeting.assembly.vote') }}
        </v-btn>
        <v-btn v-if="(meetingstate === 'draft' || meetingstate === 'published' || meetingstate === 'opened') && canEdit" @click="showMotionDialog = true" :disabled="sending">
          <v-icon>mdi-text-box</v-icon>
          {{ $t('meeting.assembly.addmention') }}
        </v-btn>
        <v-btn v-if="meetingstate === 'draft' && canEdit" @click="showEditDialog = true" :disabled="sending">
          <v-icon>mdi-pencil</v-icon>
          {{ $t('form.edit') }}
        </v-btn>
      </div>

      <v-dialog v-model="showVoteDialog" width="80vh">
        <v-card>
          <v-card-title>
            <span class="headline">{{ $t('meeting.assembly.vote') }}</span>
          </v-card-title>
          <v-card-text>
            <v-btn class="ma-2" @click="vote('voted')" color="primary" small>{{ $t('meeting.assembly.vote_voted') }}</v-btn>
            <v-btn class="ma-2" @click="vote('skipped')" small>{{ $t('meeting.assembly.vote_skipped') }}</v-btn>
            <v-btn class="ma-2" @click="vote('refused')" color="error" small>{{ $t('meeting.assembly.vote_refused') }}</v-btn>
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn color="primary" text @click="showVoteDialog = false">
              {{ $t('form.cancel') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <v-dialog v-model="showMotionDialog" width="80vh">
        <v-card>
          <v-card-title>
            <span class="headline">{{ $t('meeting.assembly.addmention') }}</span>
          </v-card-title>
          <v-card-text>
            <validation-observer>
              <validation-provider :name="$t('meeting.assembly.mention')" rules="required" v-slot="{ errors }">
                <v-text-field v-model="agendaitem.mention" :disabled="sending" max="2096" :label="$t('meeting.assembly.mention')"
                  :error-messages="errors" required></v-text-field>
              </validation-provider>
            </validation-observer>
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn color="primary" text @click="showMotionDialog = false">
              {{ $t('form.done') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <v-dialog v-model="showEditDialog" width="80vh">
        <v-card>
          <v-card-title>
            <span class="headline">{{ $t('meeting.assembly.agenda_item') }}</span>
          </v-card-title>
          <v-card-text>
            <validation-observer>
              <validation-provider :name="$t('meeting.assembly.label')" rules="required" v-slot="{ errors }">
                <v-text-field v-model="agendaitem.label" :disabled="sending" :label="$t('meeting.assembly.label')"
                :error-messages="errors" required></v-text-field>
              </validation-provider>
              <validation-provider :name="$t('meeting.assembly.majority')" rules="required" v-slot="{ errors }">
                <v-select v-model="agendaitem.majority" :label="$t('meeting.assembly.majority')"
                :items="majorityTypes" item-text="label" item-value="value" :error-messages="errors"></v-select>
              </validation-provider>
              <validation-provider :name="$t('meeting.assembly.description')" rules="required" v-slot="{ errors }">
                <v-textarea v-model="agendaitem.description" :disabled="sending" :label="$t('meeting.assembly.description')"
                :error-messages="errors" required></v-textarea>
              </validation-provider>
            </validation-observer>
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn color="primary" text @click="updateAgendaItem">
              {{ $t('form.update.button') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <v-spacer></v-spacer>

      <v-btn icon @click="showExpand = !showExpand">
        <v-icon>{{ showExpand ? 'mdi-chevron-up' : 'mdi-chevron-down' }}</v-icon>
      </v-btn>
    </v-card-actions>

    <v-expand-transition>
      <div v-show="showExpand">
        <v-divider></v-divider>
        <v-card-text>
          <div>{{ agendaitem.description }}</div>
          <v-subheader>{{ agendaitem.mention }}</v-subheader>
        </v-card-text>
      </div>
    </v-expand-transition>
  </v-card>
</div>
</template>
<script>
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  props: ['section', 'agendaitem', 'agendaindex', 'meetingstate', 'canEdit', 'canVote', 'voted'],
  data: () => ({
    showExpand: false,
    showVoteDialog: false,
    showEditDialog: false,
    showMotionDialog: false,
    majorityTypes: [],
    sending: false
  }),
  mounted: function () {
    this.majorityTypes = [
      { label: this.$t('meeting.assembly.majority_none'), value: 'none' },
      { label: this.$t('meeting.assembly.majority_simple'), value: 'simple' },
      { label: this.$t('meeting.assembly.majority_absolute'), value: 'absolute' }
    ]
  },
  methods: {
    updateAgendaItem () {
      this.sending = true

      CondominiumService.updateAssemblyAgendaItem(this.$route.params.condoid, this.$route.params.assemblyid, this.agendaitem._id, this.agendaitem).then(
        (updated) => {
          this.sending = false
          this.showEditDialog = false
        },
        error => {
          UIService.showRestError(error)
          this.sending = false
        }
      )
    },
    vote (vote) {
      CondominiumService.setAssemblyParticipantVote(this.$route.params.condoid, this.$route.params.assemblyid, this.$route.params.code, vote, this.agendaitem._id).then(
        (voted) => {
          this.sending = false
          this.showVoteDialog = false
          this.voted = voted
        },
        error => {
          UIService.showRestError(error)
          this.sending = false
        }
      )
    }
  }
}
</script>
