<template>
  <div>
    <v-data-table :headers="headers" :items="assembly.participants" sort-by="fullname">
      <template v-slot:item.fullname="{ item }">
        <label v-if="item.refs.owner">{{ item.refs.owner.contact.firstname }} {{ item.refs.owner.contact.lastname }}</label>
      </template>
      <template v-slot:item.v-procuration="{ item }">
        <span>
          <label v-if="item.refs.procuration">{{ item.refs.procuration.contact.firstname }} {{ item.refs.procuration.contact.lastname }}</label>
          <v-btn v-if="!item.refs.procuration && !item.attend" @click="showProcurationDialog(item)">{{ $t('meeting.assembly.procuration_define') }}</v-btn>
        </span>
      </template>
      <template v-slot:item.v-attend="{ item }">
        <span>
          <label v-if="item.attend">{{ $t('meeting.assembly.attend') }}</label>
          <v-btn color="primary" v-if="!item.attend && !item.refs.procuration" @click="attend(item.code)">{{ $t('meeting.assembly.attend') }}</v-btn>
        </span>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="$router.push('/condominium/' + assembly.condo + '/meeting/' + assembly._id + '/participant/' + item.code + '/vote')" icon>
          <v-icon class="mr-2">how_to_vote</v-icon>
        </v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>

    <v-dialog v-model="showProcurationDialogFlag" width="80vh">
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('meeting.assembly.procuration') }}</span>
        </v-card-title>
        <v-card-text>
          <UserOrGuestSelection :title="$t('meeting.assembly.attendance')" :btn_update="$t('form.update.button')" :sending="sending" @onSubmitConfirmed="onAttendanceSubmit" />
        </v-card-text>
      </v-card>
    </v-dialog>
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
    participant: undefined,
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('estate.owner'),
      value: 'fullname',
      sortable: true
    }, {
      text: this.$t('meeting.assembly.procuration'),
      value: 'v-procuration',
      sortable: true
    }, {
      text: this.$t('meeting.assembly.attend'),
      value: 'v-attend',
      sortable: true
    }, {
      text: this.$t('form.actions'),
      value: 'actions',
      sortable: false
    }]
  },
  methods: {
    showProcurationDialog (participant) {
      this.participant = participant
      this.showProcurationDialogFlag = true
    },
    attend (participant) {
      this.participant = participant
      this.onAttendanceSubmit({
        type: 'self'
      }).then(() => {
        this.participant.attend = true
      })
    },
    onAttendanceSubmit (form) {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.setAssemblyParticipantAttendance(this.$route.params.condoid, this.$route.params.assemblyid, this.participant.code, form).then(
        () => {
          this.sending = false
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
