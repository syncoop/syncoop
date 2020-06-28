<template>
  <div>
    <md-list class="md-double-line">
      <md-subheader>{{ $t('estate.title') }}</md-subheader>

      <md-list-item>
        <md-icon class="md-primary">label</md-icon>

        <div class="md-list-item-text">
          <span>1</span>
          <span>{{ $t('estate.num') }}</span>
        </div>
      </md-list-item>

      <md-divider></md-divider>

      <md-subheader>{{ $t('estate.contact') }}</md-subheader>

      <div v-if="estate.refs.owner !== undefined">
        <ContactSheet :contact="estate.refs.owner.contact" :username="estate.refs.owner.username" :ownerid="estate.refs.owner._id" />

        <md-divider></md-divider>
      </div>
      <div v-if="estate.refs.owner === undefined">
        <md-list-item>
          <md-button class="md-primary md-raised" @click="$router.push('/condominium/' + estate.condo + '/estate/' + estate._id + '/owner')">{{ $t('estate.changeowner') }}</md-button>
        </md-list-item>
      </div>

      <md-subheader>{{ $t('menu.accounting') }}</md-subheader>

      <md-list-item>
        <md-icon class="md-primary">account_balance</md-icon>

        <div class="md-list-item-text">
          <span>{{ estate.refs.balance }} €</span>
          <span>{{ $t('accounting.balance') }}</span>
        </div>
      </md-list-item>
    </md-list>
  </div>
</template>
<script>
import ContactSheet from './ContactSheet.vue'

export default {
  name: 'EstateSummary',
  props: ['estate'],
  components: {
    ContactSheet
  }
}
</script>
