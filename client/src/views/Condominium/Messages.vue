<template>
  <div>
    <div class="md-title">{{ $t('menu.messages') }}</div>

    <div class="md-layout  md-alignment-center-center">
      <md-button class="md-layout-item md-primary md-size-25 md-raised" @click="$refs.sendDialog.showDialog()">{{ $t('message.sendcondo') }}</md-button>
    </div>

    <SendMessageDialog ref="sendDialog" :condoid="$route.params.condoid" />

    <Messages v-if="messages && messages.length > 0" :messages="messages" />
    <NoData v-if="!messages || messages.length === 0" />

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
    messages: [],
    showSendDialog: false,
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getMessages(this.$route.params.condoid, true).then(
      (messages) => {
        this.messages = messages
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
