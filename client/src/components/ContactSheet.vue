<template>
  <div>
    <v-list-item>
      <template v-slot:prepend>
        <v-avatar color="primary" size="56">
          {{ contact.firstname?.[0] }}{{ contact.lastname?.[0] }}
        </v-avatar>
      </template>

        <v-list-item-title>{{ $t('user.name') }}</v-list-item-title>
        <v-list-item-subtitle>{{ contact.firstname + ' ' + contact.lastname }}</v-list-item-subtitle>

      <template v-slot:append>
        <v-btn v-if="condoStore.canParticipate" @click="$refs.sendDialog.showDialog()" icon variant="text">
          <v-icon color="grey-lighten-1">mdi-message</v-icon>
        </v-btn>
        <SendMessageDialog ref="sendDialog" :condoid="$route.params.condoid" :userid="ownerid" />
      </template>
    </v-list-item>

    <v-list-item>
      <template v-slot:prepend>
        <v-icon color="primary">mdi-phone</v-icon>
      </template>

        <v-list-item-title>{{ $t('user.mobile') }}</v-list-item-title>
        <v-list-item-subtitle>{{ contact.mobile }}</v-list-item-subtitle>
    </v-list-item>

    <v-list-item>
      <template v-slot:prepend>
        <v-icon color="primary">mdi-email</v-icon>
      </template>

        <v-list-item-title>{{ $t('user.email') }}</v-list-item-title>
        <v-list-item-subtitle>{{ contact.email }}</v-list-item-subtitle>
    </v-list-item>

    <v-list-item>
      <template v-slot:prepend>
        <v-icon color="primary">mdi-map-marker-radius</v-icon>
      </template>

        <v-list-item-title>{{ $t('address.title') }}</v-list-item-title>
        <v-list-item-subtitle><Address :address="contact.address" full="true" /></v-list-item-subtitle>
    </v-list-item>
    <v-list-item v-if="limited" :subtitle="$t('sharing.limited')"></v-list-item>
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import Address from './Address.vue'
import SendMessageDialog from '@/components/form/SendMessageDialog.vue'

export default {
  name: 'ContactSheet',
  props: ['contact', 'username', 'ownerid', 'limited'],
  components: {
    Address,
    SendMessageDialog
  },
  computed: {
    ...mapStores(useCondoStore)
  }
}
</script>
