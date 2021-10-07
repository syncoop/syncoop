<template>
  <div>
    <v-list subheader two-line>
      <v-subheader inset>{{ $t('estate.title') }}</v-subheader>

      <v-list-item>
        <v-list-item-avatar>
          <v-icon color="primary">label</v-icon>
        </v-list-item-avatar>

        <v-list-item-content>
          <v-list-item-title v-text="$t('estate.num')"></v-list-item-title>
          <v-list-item-subtitle v-text="estate.num"></v-list-item-subtitle>
        </v-list-item-content>
      </v-list-item>

      <v-divider></v-divider>

      <v-subheader inset>{{ $t('estate.contact') }}</v-subheader>

      <div v-if="estate.refs.owner !== undefined">
        <ContactSheet :contact="estate.refs.owner.contact" :username="estate.refs.owner.username" :ownerid="estate.refs.owner._id" />

        <v-divider></v-divider>
      </div>
      <div v-if="estate.refs.owner === undefined && !readOnly">
        <v-btn color="primary" @click="$router.push('/condominium/' + estate.condo + '/estate/' + estate._id + '/owner')">{{ $t('estate.changeowner') }}</v-btn>
      </div>

      <v-subheader inset>{{ $t('menu.accounting') }}</v-subheader>

      <v-list-item>
        <v-list-item-avatar>
          <v-icon color="primary">mdi-bank</v-icon>
        </v-list-item-avatar>

        <v-list-item-content>
          <v-list-item-title v-text="$t('accounting.balance.title')"></v-list-item-title>
          <v-list-item-subtitle v-text="estate.refs.account.balance.current"></v-list-item-subtitle>
        </v-list-item-content>
      </v-list-item>
    </v-list>
  </div>
</template>
<script>
import ContactSheet from './ContactSheet.vue'

export default {
  name: 'EstateSummary',
  props: ['estate', 'readOnly'],
  components: {
    ContactSheet
  }
}
</script>
