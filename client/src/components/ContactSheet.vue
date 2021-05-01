<template>
  <div>
    <v-list-item>
      <v-list-item-avatar>
        <v-avatar color="primary" size="56">
          {{ contact.firstname[0] }}{{ contact.lastname[0] }}
        </v-avatar>
      </v-list-item-avatar>

      <v-list-item-content>
        <v-list-item-title v-text="$t('user.name')"></v-list-item-title>
        <v-list-item-subtitle v-text="contact.firstname + ' ' + contact.lastname"></v-list-item-subtitle>
      </v-list-item-content>

      <v-list-item-action>
        <v-btn @click="$refs.sendDialog.showDialog()" icon>
          <v-icon color="grey lighten-1">mdi-message</v-icon>
        </v-btn>
        <SendMessageDialog ref="sendDialog" :condoid="$route.params.condoid" :userid="ownerid" />
      </v-list-item-action>
    </v-list-item>

    <v-list-item>
      <v-list-item-avatar>
        <v-icon color="primary">mdi-phone</v-icon>
      </v-list-item-avatar>

      <v-list-item-content>
        <v-list-item-title v-text="$t('user.mobile')"></v-list-item-title>
        <v-list-item-subtitle v-text="contact.mobile"></v-list-item-subtitle>
      </v-list-item-content>
    </v-list-item>

    <v-list-item>
      <v-list-item-avatar>
        <v-icon color="primary">mdi-email</v-icon>
      </v-list-item-avatar>

      <v-list-item-content>
        <v-list-item-title v-text="$t('user.email')"></v-list-item-title>
        <v-list-item-subtitle v-text="contact.email"></v-list-item-subtitle>
      </v-list-item-content>
    </v-list-item>

    <v-list-item>
      <v-list-item-avatar>
        <v-icon color="primary">mdi-map-marker-radius</v-icon>
      </v-list-item-avatar>

      <v-list-item-content>
        <v-list-item-title v-text="$t('address.title')"></v-list-item-title>
        <v-list-item-subtitle><Address :address="contact.address" full="true" /></v-list-item-subtitle>
      </v-list-item-content>
    </v-list-item>
  </div>
</template>
<script>
import Address from './Address.vue'
import SendMessageDialog from '@/components/form/SendMessageDialog.vue'

export default {
  name: 'ContactSheet',
  props: ['contact', 'username', 'ownerid'],
  components: {
    Address,
    SendMessageDialog
  }
}
</script>
