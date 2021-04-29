<template>
  <div class="md-layout">
    <md-card class="md-layout-item md-size-100">
      <md-card-header>
        <div class="md-title">{{ $t('meeting.assembly.' + assembly.type) }}: {{ assembly.label }}</div>
        <div class="md-subhead">{{ assembly.refs.participant.contact.firstname }} {{ assembly.refs.participant.contact.lastname }}</div>
      </md-card-header>

      <md-card-content>
        <md-steppers :md-active-step.sync="steppers.active" md-linear>
          <md-step id="first" :md-label="$t('meeting.assembly.attendance')" :md-editable="false" :md-done.sync="steppers.first">
            <UserOrGuestSelection :title="$t('meeting.assembly.attendance')" :btn_update="$t('form.continue')" :selfchoice="$t('meeting.assembly.selfparticipate')" :sending="sending" @onSubmitConfirmed="onAttendanceSubmit" />
          </md-step>
          <md-step id="second" :md-label="$t('meeting.assembly.vote')" :md-editable="false" :md-done.sync="steppers.second">
            <ValidationObserver tag="form" ref="obs_second" @submit.prevent="setDone('second', 'last')">
              <AssemblyAgenda :assembly="assembly" readOnly="true" />
              <md-button type="submit" class="md-raised md-primary" :disabled="assembly.state === 'open'">{{ $t('form.continue') }}</md-button>
            </ValidationObserver>
          </md-step>
          <md-step id="last" :md-label="$t('meeting.assembly.stats')" :md-editable="false" :md-done.sync="steppers.last">
            <ValidationObserver tag="form" ref="obs_last" @submit.prevent="setDone('last')">
              <label>Statistics will be available here.</label>
            </ValidationObserver>
          </md-step>
        </md-steppers>
      </md-card-content>

      <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />
    </md-card>

    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>

<script>
import UserOrGuestSelection from '../../components/form/UserOrGuestSelection.vue'
import AssemblyAgenda from '../../components/AssemblyAgenda.vue'
import CondominiumService from '@/services/CondominiumService'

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
    steppers: {
      active: 'first',
      first: false,
      second: false,
      last: false
    },
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getAssemblyByParticipant(this.$route.params.condoid, this.$route.params.assemblyid, this.$route.params.code, true).then(
      (assembly) => {
        this.assembly = assembly
        if (assembly.refs.participant.attend || assembly.refs.participant.procuration) {
          this.steppers.first = true
          this.steppers.active = 'second'
        }
        if (assembly.refs.participant.voted) {
          this.steppers.second = true
        }
        if (assembly.state === 'failed' || assembly.state === 'closed') {
          this.steppers.active = 'last'
        }
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    async setDone (id, index) {
      this.steppers[id] = true
      if (index) {
        this.steppers.active = index
      }

      if (id === 'second') {
        this.showSuccess = false
        this.showError = false
        this.sending = true

        CondominiumService.setAssemblyParticipantVote(this.$route.params.condoid, this.$route.params.assemblyid, this.$route.params.code, true).then(
          (condo) => {
            this.sending = false
          },
          error => {
            this.showError = true
            this.latestError = error
            this.sending = false
          }
        )
      }
    },
    onAttendanceSubmit (form) {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.setAssemblyParticipantAttendance(this.$route.params.condoid, this.$route.params.assemblyid, this.$route.params.code, form).then(
        (assembly) => {
          this.sending = false
          this.setDone('first', 'second')
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    }
  }
}
</script>
