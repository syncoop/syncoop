<template>
  <div>
    <v-data-table :headers="headers" :items="entries" sort-by="date">
      <template v-slot:item.date="{ item }">
        <label>{{ new Date(item.created).toLocaleString() }}</label>
      </template>
      <template v-slot:item.v-procuration="{ item }">
        <span>
          <label v-if="item.refs.procuration">{{ item.refs.procuration.contact.firstname }} {{ item.refs.procuration.contact.lastname }}</label>
          <v-btn v-if="!item.refs.procuration && !item.attend" @click="showProcurationDialog(item.code)">{{ $t('meeting.assembly.procuration_define') }}</v-btn>
        </span>
      </template>
      <template v-slot:item.v-attend="{ item }">
        <span>
          <label v-if="item.attend">{{ $t('meeting.assembly.attend') }}</label>
          <v-btn color="primary" v-if="!item.attend && !item.refs.procuration" @click="attend(item.code)">{{ $t('meeting.assembly.attend') }}</v-btn>
        </span>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="$router.push('/condominium/' + assembly.condo + '/meeting/' + assembly._id + '/participant/' + item.code + '/vote')" icon>
          <v-icon class="mr-2">mdi-book-open</v-icon>
        </v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>
  </div>
</template>
<script>
import CondominiumService from '@/services/CondominiumService'

export default {
  data: () => ({
    showError: false,
    latestError: null,
    sending: false,
    headers: [],
    entries: []
  }),
  mounted: () => {
    this.headers = [{
      text: this.$t('accounting.label'),
      value: 'label',
      sortable: true
    }, {
      text: this.$t('accounting.date'),
      value: 'date',
      sortable: true
    }, {
      text: this.$t('docs.category'),
      value: 'fullcategory',
      sortable: true
    }, {
      text: this.$t('form.actions'),
      value: 'actions',
      sortable: false
    }]
    CondominiumService.getAccountingEntries(this.condoid).then(
      (estates) => {
        this.entries = entries
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {

  }
}
</script>
