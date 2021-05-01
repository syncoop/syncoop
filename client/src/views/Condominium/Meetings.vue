<template>
  <div>
    <v-tabs>
      <v-tab href="#summary">
        {{ $t('meeting.assemblies') }}
      </v-tab>
      <v-tab-item id="summary" key="summary">
        <v-btn color="primary" @click="$router.push('/condominium/' + $route.params.condoid + '/meeting/create/ordinary')">{{ $t('meeting.assembly.createordinary') }}</v-btn>
        <v-btn>{{ $t('meeting.assembly.createextraordinary') }}</v-btn>

        <v-data-table :headers="headers" :items="assemblies" sort-by="date">
          <template v-slot:item.vdate="{ item }">
            <label>{{ new Date(item.date).toLocaleString() }}</label>
          </template>
          <template v-slot:item.vtype="{ item }">
            <label>{{ $t('meeting.assembly.' + item.type) }}</label>
          </template>
          <template v-slot:item.actions="{ item }">
            <v-btn color="primary" @click="$router.push('/condominium/' + item.condo + '/meeting/' + item._id)" icon>
              <v-icon class="mr-2">mdi-eye</v-icon>
            </v-btn>
          </template>
          <template v-slot:no-data>
            <label>{{ $t('form.nodata') }}</label>
          </template>
        </v-data-table>
        </md-table>
      </v-tab-item>
    </v-tabs>
    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </div>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Meetings',
  data: () => ({
    assemblies: [],
    showError: false,
    latestError: null,
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('meeting.assembly.label'),
      value: 'label',
      sortable: true
    }, {
      text: this.$t('meeting.assembly.date'),
      value: 'vdate',
      sortable: true
    }, {
      text: this.$t('meeting.assembly.date'),
      value: 'vtype',
      sortable: true
    }, {
      text: this.$t('meeting.assembly.state'),
      value: 'state',
      sortable: true
    }, {
      text: this.$t('form.actions'),
      value: 'actions',
      sortable: false
    }]
    CondominiumService.getAssemblies(this.$route.params.condoid).then(
      (assemblies) => {
        this.assemblies = assemblies
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
