<template>
  <div>
    <h3 class="text-headline-large mb-5">
      {{ $t('menu.messages') }}
      <span v-if="messages.length > 0">- {{ messages[0].subject }}</span>
    </h3>

    <Messages v-if="messages && messages.length > 0" :messages="messages" showText="true" />

    <div class="d-flex justify-center">
      <v-btn v-if="messages.length && (foruser ? condoStore.canParticipate : condoStore.canBroadcast)" color="primary" @click="$refs.sendDialog.showDialog()">{{ $t('message.sendnew') }}</v-btn>
    </div>
    <SendMessageDialog ref="sendDialog" :condoid="$route.params.condoid" :thread="$route.params.thread" :userid="foruser" />
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import { useAuthStore } from '@/store/auth'
import Messages from '../../components/Messages.vue'
import SendMessageDialog from '../../components/form/SendMessageDialog.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'MessageThread',
  components: {
    Messages,
    SendMessageDialog
  },
  computed: {
    ...mapStores(useCondoStore)
  },
  data: () => ({
    messages: [],
    foruser: ''
  }),
  mounted: function () {
    CondominiumService.getMessages(this.$route.params.condoid, true, this.$route.params.thread).then(
      (messages) => {
        if (messages && messages.length > 0) {
          this.$refs.sendDialog.setSubject('RE: ' + messages[0].subject)
          const { fromuser, foruser } = messages[0]
          this.foruser = foruser === useAuthStore().user._id ? fromuser : foruser
        }
        this.messages = messages
      },
      UIService.showRestError
    )
  }
}
</script>
