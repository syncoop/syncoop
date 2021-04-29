<template>
  <div>
    <md-table v-model="assembly.participants" md-sort="owner" md-sort-order="asc" md-card>
      <md-table-row slot="md-table-row" slot-scope="{ item }">
        <md-table-cell :md-label="$t('estate.owner')" md-sort-by="owner"><label v-if="item.refs.owner">{{ item.refs.owner.contact.firstname }} {{ item.refs.owner.contact.lastname }}</label></md-table-cell>
        <md-table-cell :md-label="$t('meeting.assembly.procuration')" md-sort-by="procuration">
          <label v-if="item.refs.procuration">{{ item.refs.procuration.contact.firstname }} {{ item.refs.procuration.contact.lastname }}</label>
          <md-button class="md-raised" v-if="!item.refs.procuration && !item.attend" @click="showProcurationDialog(item.code)">{{ $t('meeting.assembly.procuration_define') }}</md-button>
        </md-table-cell>
        <md-table-cell :md-label="$t('meeting.assembly.attend')" md-sort-by="attend">
          <label v-if="item.attend">{{ $t('meeting.assembly.attend') }}</label>
          <md-button class="md-primary md-raised" v-if="!item.attend && !item.refs.procuration" @click="attend(item.code)">{{ $t('meeting.assembly.attend') }}</md-button>
        </md-table-cell>
        <md-table-cell :md-label="$t('form.actions')"><md-button class="md-icon-button md-primary" @click="$router.push('/condominium/' + assembly.condo + '/meeting/' + assembly._id + '/participant/' + item.code + '/vote')"><md-icon>open_in_new</md-icon></md-button></md-table-cell>
      </md-table-row>
    </md-table>

    <md-dialog :md-active.sync="showProcurationDialogFlag">
      <md-dialog-title>{{ $t('meeting.assembly.procuration') }}</md-dialog-title>
      <md-dialog-content>
        <UserOrGuestSelection :title="$t('meeting.assembly.attendance')" :btn_update="$t('form.update.button')" :sending="sending" @onSubmitConfirmed="onAttendanceSubmit" />
      </md-dialog-content>
    </md-dialog>
  </div>
</template>
<script>
import UserOrGuestSelection from '@/components/form/UserOrGuestSelection.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  components: {
    UserOrGuestSelection
  },
  props: ['assembly'],
  data: () => ({
    showProcurationDialogFlag: false,
    participantCode: undefined
  }),
  methods: {
    showProcurationDialog (code) {
      this.participantCode = code
      this.showProcurationDialogFlag = true
    },
    attend (code) {
      this.participantCode = code
      this.onAttendanceSubmit({
        type: 'self'
      })
    },
    onAttendanceSubmit (form) {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.setAssemblyParticipantAttendance(this.$route.params.condoid, this.$route.params.assemblyid, this.participantCode, form).then(
        (assembly) => {
          this.sending = false
          this.assembly = assembly
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )

      this.showProcurationDialogFlag = false
    }
  }
}
</script>
