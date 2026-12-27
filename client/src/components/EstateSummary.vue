<template>
  <div>
    <v-list lines="two">
      <v-list-subheader inset>{{ $t('estate.title') }}</v-list-subheader>

      <v-list-item>
        <template v-slot:prepend>
          <v-icon color="primary">mdi-label</v-icon>
        </template>

          <v-list-item-title>{{ $t('estate.num') }}</v-list-item-title>
          <v-list-item-subtitle>{{ estate.num }}</v-list-item-subtitle>
      </v-list-item>

      <v-divider></v-divider>

      <v-list-subheader inset>{{ $t('estate.contact') }}</v-list-subheader>

      <div v-if="estate.refs.owner !== undefined">
        <ContactSheet :contact="estate.refs.owner.contact" :username="estate.refs.owner.username" :ownerid="estate.refs.owner._id" :limited="estate.refs.owner.limited" />

        <v-divider></v-divider>
      </div>
      <div v-if="estate.refs.owner === undefined && !readOnly">
        <v-btn color="primary" @click="$router.push('/condominium/' + estate.condo + '/estate/' + estate._id + '/owner')">{{ $t('estate.changeowner') }}</v-btn>
      </div>

      <JointOwners v-if="!condoStore.isSCI" :estate="estate" :readOnly="readOnly" @change="$emit('change')" />

      <v-list-subheader v-if="estate.refs.account" inset>{{ $t('menu.accounting') }}</v-list-subheader>

      <v-list-item v-if="estate.refs.account">
        <template v-slot:prepend>
          <v-icon color="primary">mdi-bank</v-icon>
        </template>

          <v-list-item-title>{{ $t('accounting.balance.title') }}</v-list-item-title>
          <v-list-item-subtitle><MoneyValue :value="estate.refs.account?.balance.current" colored /></v-list-item-subtitle>
      </v-list-item>
    </v-list>
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import ContactSheet from './ContactSheet.vue'
import JointOwners from './JointOwners.vue'
import MoneyValue from './MoneyValue.vue'

export default {
  name: 'EstateSummary',
  props: ['estate', 'readOnly'],
  components: {
    ContactSheet,
    JointOwners,
    MoneyValue
  },
  emits: ['change'],
  computed: {
    ...mapStores(useCondoStore)
  }
}
</script>
