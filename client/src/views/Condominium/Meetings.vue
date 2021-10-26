<template>
  <div>
    <v-tabs>
      <v-tab href="#summary">
        {{ $t('meeting.assemblies') }}
      </v-tab>
      <v-tab-item id="summary" key="summary">
        <div class="text-center pt-2" v-if="$store.getters['condo/hasWritePermission']">
          <v-btn color="primary" @click="$router.push('/condominium/' + $route.params.condoid + '/meeting/create/ordinary')">{{ $t('meeting.assembly.createordinary') }}</v-btn>
          <v-btn>{{ $t('meeting.assembly.createextraordinary') }}</v-btn>
        </div>

        <v-data-table :headers="headers" :items="assemblies" sort-by="date">
          <template v-slot:item.v-date="{ item }">
            <label>{{ new Date(item.date).toLocaleString() }}</label>
          </template>
          <template v-slot:item.v-type="{ item }">
            <label>{{ $t('meeting.assembly.' + item.type) }}</label>
          </template>
          <template v-slot:item.actions="{ item }">
            <v-btn color="primary" @click="$router.push('/condominium/' + item.condo + '/meeting/' + item._id)" icon>
              <v-icon class="mr-2">mdi-book-open</v-icon>
            </v-btn>
            <v-btn color="primary" @click="$router.push('/condominium/' + item.condo + '/meeting/' + item._id + '/participant/' + getParticipantCodeForCurrentUser(item) + '/vote')" v-if="item.state == 'opened'" icon>
              <v-icon class="mr-2">how_to_vote</v-icon>
            </v-btn>
          </template>
          <template v-slot:no-data>
            <label>{{ $t('form.nodata') }}</label>
          </template>
        </v-data-table>
      </v-tab-item>
    </v-tabs>
  </div>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Meetings',
  data: () => ({
    assemblies: [],
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('meeting.assembly.label'),
      value: 'label',
      sortable: true
    }, {
      text: this.$t('meeting.assembly.date'),
      value: 'v-date',
      sortable: true
    }, {
      text: this.$t('meeting.assembly.date'),
      value: 'v-type',
      sortable: true
    }, {
      text: this.$t('meeting.assembly.state.title'),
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
      UIService.showRestError
    )
  },
  methods: {
    getParticipantCodeForCurrentUser (assembly) {
      const participant = assembly.participants.find(p => p.owner.toString() === this.$store.state.auth.user._id.toString())
      if (participant) {
        return participant.code
      }
      return undefined
    }
  }
}
</script>
