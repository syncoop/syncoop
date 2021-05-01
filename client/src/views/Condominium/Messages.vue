<template>
  <div>
    <h3 class="v-heading text-h3 mb-5">{{ $t('menu.messages') }}</h3>

    <v-tabs>
      <v-tab href="#global">
        {{ $t('message.global') }}
      </v-tab>
      <v-tab-item id="global" key="global">
        <div class="d-flex justify-center ma-5">
          <v-btn color="primary" @click="$refs.sendDialog.showDialog()">{{ $t('message.sendcondo') }}</v-btn>
        </div>
        <SendMessageDialog ref="sendDialog" :condoid="$route.params.condoid" />

        <Messages v-if="globalmsgs && globalmsgs.length > 0" :messages="globalmsgs" />
      </v-tab-item>

      <v-tab href="#private">
        {{ $t('message.private') }}
      </v-tab>
      <v-tab-item id="private" key="private">
        <Messages v-if="privatemsgs && privatemsgs.length > 0" :messages="privatemsgs" />
      </v-tab-item>
    </v-tabs>

    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </div>
</template>
<script>
import Messages from '../../components/Messages.vue'
import SendMessageDialog from '../../components/form/SendMessageDialog.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'CondoMessages',
  components: {
    Messages,
    SendMessageDialog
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
