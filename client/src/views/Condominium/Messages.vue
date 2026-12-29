<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('menu.messages') }}</h3>

    <div v-if="manager" class="mb-4">
      <v-btn color="primary" prepend-icon="mdi-email-outline" @click="$refs.managerDialog.showDialog()">{{ $t('message.manager') }}</v-btn>
      <SendMessageDialog ref="managerDialog" :condoid="$route.params.condoid" :userid="manager" />
    </div>
    <v-tabs v-model="tab">
      <v-tab value="global">
        {{ $t('message.global') }}
      </v-tab>
      <v-tab value="private">
        {{ $t('message.private') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="global">
        <div v-if="condoStore.canBroadcast" class="d-flex justify-center ma-5">
          <v-btn color="primary" @click="$refs.sendDialog.showDialog()">{{ $t('message.sendcondo') }}</v-btn>
        </div>
        <SendMessageDialog ref="sendDialog" :condoid="$route.params.condoid" />

        <Messages v-if="globalmsgs && globalmsgs.length > 0" :messages="globalmsgs" />
      </v-tabs-window-item>
      <v-tabs-window-item value="private">
        <Messages v-if="privatemsgs && privatemsgs.length > 0" :messages="privatemsgs" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import Messages from '../../components/Messages.vue'
import SendMessageDialog from '../../components/form/SendMessageDialog.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoMessages',
  components: {
    Messages,
    SendMessageDialog
  },
  computed: {
    ...mapStores(useCondoStore),
    manager () {
      return this.condoStore.properties.refs?.manager
    }
  },
  data: () => ({
    tab: 'global',
    globalmsgs: [],
    privatemsgs: [],
    showSendDialog: false
  }),
  mounted: function () {
    CondominiumService.getGlobalMessages(this.$route.params.condoid, true).then(
      (messages) => {
        this.globalmsgs = messages
      },
      UIService.showRestError
    )
    CondominiumService.getPrivateMessages(this.$route.params.condoid, true).then(
      (messages) => {
        this.privatemsgs = messages
      },
      UIService.showRestError
    )
  }
}
</script>
