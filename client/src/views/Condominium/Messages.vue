<template>
  <div>
    <div class="md-title">{{ $t('menu.messages') }}</div>

    <md-tabs>
      <md-tab id="tab-globalmsg" :md-label="$t('message.global')">
        <div class="md-layout  md-alignment-center-center">
          <md-button class="md-layout-item md-primary md-size-25 md-raised" @click="$refs.sendDialog.showDialog()">{{ $t('message.sendcondo') }}</md-button>
        </div>
        <SendMessageDialog ref="sendDialog" :condoid="$route.params.condoid" />

        <Messages v-if="globalmsgs && globalmsgs.length > 0" :messages="globalmsgs" />
        <NoData v-if="!globalmsgs || globalmsgs.length === 0" />
      </md-tab>
      <md-tab id="tab-privatemsg" :md-label="$t('message.private')">
        <Messages v-if="privatemsgs && privatemsgs.length > 0" :messages="privatemsgs" />
        <NoData v-if="!privatemsgs || privatemsgs.length === 0" />
      </md-tab>
    </md-tabs>

    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>
<script>
import Messages from '../../components/Messages.vue'
import SendMessageDialog from '../../components/form/SendMessageDialog.vue'
import NoData from '../../components/NoData.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'CondoMessages',
  components: {
    Messages,
    SendMessageDialog,
    NoData
  },
  data: () => ({
    globalmsgs: [],
    privatemsgs: [],
    showSendDialog: false,
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getGlobalMessages(this.$route.params.condoid, true).then(
      (messages) => {
        this.globalmsgs = messages
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
    CondominiumService.getPrivateMessages(this.$route.params.condoid, true).then(
      (messages) => {
        this.privatemsgs = messages
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
