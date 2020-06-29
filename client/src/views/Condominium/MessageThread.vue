<template>
  <div>
    <div class="md-title">
      {{ $t('menu.messages') }}
      <span v-if="messages.length > 0">- {{ messages[0].subject }}</span>
    </div>

    <Messages v-if="messages && messages.length > 0" :messages="messages" showText="true" />
    <NoData v-if="!messages || messages.length === 0" />

    <div class="md-layout md-alignment-center-center">
      <md-button class="md-layout-item md-primary md-size-25 md-raised" @click="$refs.sendDialog.showDialog()">{{ $t('message.sendnew') }}</md-button>
    </div>
    <SendMessageDialog ref="sendDialog" :condoid="$route.params.condoid" :thread="$route.params.thread" />

    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>
<script>
import Messages from '../../components/Messages.vue'
import SendMessageDialog from '../../components/form/SendMessageDialog.vue'
import NoData from '../../components/NoData.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'MessageThread',
  components: {
    Messages,
    SendMessageDialog,
    NoData
  },
  data: () => ({
    messages: [],
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getMessages(this.$route.params.condoid, true, this.$route.params.thread).then(
      (messages) => {
        if (messages && messages.length > 0) {
          this.$refs.sendDialog.setSubject('RE: ' + messages[0].subject)
          this.$refs.sendDialog.userid = messages[0].foruser
        }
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
