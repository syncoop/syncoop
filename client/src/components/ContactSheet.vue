<template>
  <div>
    <md-list-item>
      <md-icon class="md-primary">person</md-icon>

      <div class="md-list-item-text">
        <span>{{ contact.firstname }} {{ contact.lastname }}</span>
        <span>{{ $t('user.name') }}</span>
      </div>

      <div v-if="username" class="md-list-action">
        <md-avatar class="md-avatar-icon">
          <md-ripple>{{ contact.firstname[0] }}{{ contact.lastname[0] }}</md-ripple>
        </md-avatar>
        <md-button class="md-icon-button" @click="$refs.sendDialog.showDialog()">
          <md-icon>message</md-icon>
        </md-button>
        <SendMessageDialog ref="sendDialog" :condoid="$route.params.condoid" :userid="ownerid" />
      </div>
    </md-list-item>

    <md-list-item>
      <md-icon class="md-primary">phone</md-icon>

      <div class="md-list-item-text">
        <span>{{ contact.mobile }}</span>
        <span>{{ $t('user.mobile') }}</span>
      </div>
    </md-list-item>

    <md-list-item>
      <md-icon class="md-primary">email</md-icon>

      <div class="md-list-item-text">
        <span>{{ contact.email }}</span>
        <span>{{ $t('user.email') }}</span>
      </div>
    </md-list-item>

    <md-list-item>
      <md-icon class="md-primary">location_on</md-icon>

      <div class="md-list-item-text">
        <Address :address="contact.address" full="true" />
        <span>{{ $t('address.title') }}</span>
      </div>
    </md-list-item>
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
