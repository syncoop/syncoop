<template>
  <div>
    <md-list-item>
      <md-icon class="md-primary">person</md-icon>

      <div class="md-list-item-text">
        <span>{{ contact.firstname }} {{ contact.lastname }}</span>
        <span>{{ $t('user.name') }}</span>
      </div>

      <md-button class="md-icon-button md-list-action">
        <md-icon>sms</md-icon>
      </md-button>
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

export default {
  name: 'ContactSheet',
  props: ['contact'],
  components: {
    Address
  }
}
</script>
