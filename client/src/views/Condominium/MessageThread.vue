<template>
  <div>
    <h3 class="v-heading text-h3 mb-5">
      {{ $t('menu.messages') }}
      <span v-if="messages.length > 0">- {{ messages[0].subject }}</span>
    </h3>

    <Messages v-if="messages && messages.length > 0" :messages="messages" showText="true" />

    <div class="d-flex justify-center">
      <v-btn color="primary" @click="$refs.sendDialog.showDialog()">{{ $t('message.sendnew') }}</v-btn>
    </div>
    <SendMessageDialog ref="sendDialog" :condoid="$route.params.condoid" :thread="$route.params.thread" :userid="foruser" />

    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </div>
</template>
<script>
import Messages from '../../components/Messages.vue'
import SendMessageDialog from '../../components/form/SendMessageDialog.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'MessageThread',
  components: {
    Messages,
    SendMessageDialog
  },
  data: () => ({
    messages: [],
    showError: false,
    latestError: null,
    foruser: ''
  }),
  mounted: function () {
    CondominiumService.getMessages(this.$route.params.condoid, true, this.$route.params.thread).then(
      (messages) => {
        if (messages && messages.length > 0) {
          this.$refs.sendDialog.setSubject('RE: ' + messages[0].subject)
          this.foruser = messages[0].foruser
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
