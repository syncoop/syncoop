<template>
  <div class="card-expansion">
    <v-card>
      <v-card-title>{{ $t('meeting.assembly.' + assembly.type) }}: {{ assembly.label }}</v-card-title>
      <v-card-subtitle v-if="assembly.participants">{{ assembly.participants[assembly.refs.participant].refs.owner.contact.firstname }} {{ assembly.participants[assembly.refs.participant].refs.owner.contact.lastname }}</v-card-subtitle>

      <v-card-text>
        <v-stepper v-model="steppos">
          <v-stepper-step :complete="steppos > 1" step="1">
            {{ $t('meeting.assembly.attendance') }}
          </v-stepper-step>
          <v-stepper-content step="1">
            <UserOrGuestSelection :title="$t('meeting.assembly.attendance')" :btn_update="$t('form.continue')" :selfchoice="$t('meeting.assembly.selfparticipate')" :sending="sending" @onSubmitConfirmed="onAttendanceSubmit" />
          </v-stepper-content>
          <v-stepper-step :complete="steppos > 2" step="2">
            {{ $t('meeting.assembly.vote') }}
          </v-stepper-step>
          <v-stepper-content step="2">
            <ValidationObserver tag="form" ref="obs_second" @submit.prevent="votediag = true">
              <AssemblyAgenda :assembly="assembly" readOnly="true" canVote="true" />
              <br />
              <v-btn type="submit" primary :disabled="assembly.state !== 'opened'">{{ $t('form.continue') }}</v-btn>
            </ValidationObserver>
            <v-dialog v-model="votediag" width="80vh">
              <v-card>
                <v-card-title>
                  <span class="headline">{{ $t('meeting.assembly.vote') }}</span>
                </v-card-title>
                <v-card-text>
                  <p v-html="$t('meeting.assembly.voteconfirm')"></p>
                </v-card-text>
                <v-card-actions>
                  <v-spacer></v-spacer>
                  <v-btn color="darken-1" text @click="votediag = false">
                    {{ $t('form.no') }}
                  </v-btn>
                  <v-btn color="primary" text @click="setDone()">
                    {{ $t('form.yes') }}
                  </v-btn>
                </v-card-actions>
              </v-card>
            </v-dialog>
          </v-stepper-content>
          <v-stepper-step :complete="steppos > 3" step="3">
            {{ $t('meeting.assembly.stats') }}
          </v-stepper-step>
          <v-stepper-content step="3">
            <ValidationObserver tag="form" ref="obs_last" @submit.prevent="setDone()">
              <label>Statistics will be available here.</label>
            </ValidationObserver>
          </v-stepper-content>
        </v-stepper>
      </v-card-text>

      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
    </v-card>
  </div>
</template>

<script>
import UserOrGuestSelection from '../../components/form/UserOrGuestSelection.vue'
import AssemblyAgenda from '../../components/AssemblyAgenda.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'AssemblyVote',
  components: {
    UserOrGuestSelection,
    AssemblyAgenda
  },
  data: () => ({
    assembly: {
      refs: {}
    },
    sending: false,
    votediag: false,
    steppos: 1
  }),
  mounted: function () {
    CondominiumService.getAssemblyByParticipant(this.$route.params.condoid, this.$route.params.assemblyid, this.$route.params.code, true).then(
      (assembly) => {
        this.assembly = assembly
        if (assembly.participants[assembly.refs.participant].procuration || assembly.participants[assembly.refs.participant].attend) {
          this.steppos = 2
        }
        if (assembly.participants[assembly.refs.participant].voted || assembly.state === 'failed' || assembly.state === 'closed') {
          this.steppos = 3
        }
      },
      UIService.showRestError
    )
  },
  methods: {
    async setDone (id, index) {
      if (this.steppos === 2) {
        this.votediag = false
        this.showSuccess = false
        this.sending = true

        CondominiumService.setAssemblyParticipantVote(this.$route.params.condoid, this.$route.params.assemblyid, this.$route.params.code, true).then(
          (condo) => {
            this.sending = false
            this.steppos++
          },
          error => {
            UIService.showRestError(error)
            this.sending = false
          }
        )
      } else {
        this.steppos++
      }
    },
    onAttendanceSubmit (form) {
      this.showSuccess = false
      this.sending = true

      CondominiumService.setAssemblyParticipantAttendance(this.$route.params.condoid, this.$route.params.assemblyid, this.$route.params.code, form).then(
        (assembly) => {
          this.sending = false
          this.setDone()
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
