<template>
  <div>
    <v-tabs v-model="tab">
      <v-tab value="summary">
        {{ $t('meeting.assemblies') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="summary">
        <div class="text-center pt-2" v-if="condoStore.hasWritePermission">
          <v-btn color="primary" @click="$router.push('/condominium/' + $route.params.condoid + '/meeting/create/ordinary')">{{ $t('meeting.assembly.createordinary') }}</v-btn>
          <v-btn @click="$router.push('/condominium/' + $route.params.condoid + '/meeting/create/extraordinary')">{{ $t('meeting.assembly.createextraordinary') }}</v-btn>
        </div>

        <v-data-table :headers="headers" :items="assemblies" :sort-by="[{ key: 'date', order: 'desc' }]">
          <template v-slot:item.date="{ item }">
            <label>{{ $datetime(item.date) }}</label>
          </template>
          <template v-slot:item.type="{ item }">
            <label>{{ $t('meeting.assembly.' + item.type) }}</label>
          </template>
          <template v-slot:item.state="{ item }">
            <label>{{ $t('meeting.assembly.state.' + item.state) }}</label>
          </template>
          <template v-slot:item.actions="{ item }">
            <v-btn color="primary" @click="$router.push('/condominium/' + item.condo + '/meeting/' + item._id)" icon variant="text">
              <v-icon class="mr-2">mdi-book-open</v-icon>
            </v-btn>
            <v-btn color="primary" @click="$router.push('/condominium/' + item.condo + '/meeting/' + item._id + '/participant/' + encodeURIComponent(getParticipantCodeForCurrentUser(item)) + '/vote')" v-if="item.state == 'opened' && getParticipantCodeForCurrentUser(item)" icon variant="text">
              <v-icon class="mr-2">mdi-vote</v-icon>
            </v-btn>
          </template>
          <template v-slot:no-data>
            <label>{{ $t('form.nodata') }}</label>
          </template>
        </v-data-table>
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Meetings',
  data: () => ({
    tab: 'summary',
    assemblies: [],
    headers: []
  }),
  computed: {
    ...mapStores(useAuthStore, useCondoStore)
  },
  mounted: function () {
    this.headers = [{
      title: this.$t('meeting.assembly.label'),
      key: 'label',
      sortable: true
    }, {
      title: this.$t('meeting.assembly.date'),
      key: 'date',
      sortable: true
    }, {
      title: this.$t('meeting.assembly.type'),
      key: 'type',
      sortable: true
    }, {
      title: this.$t('meeting.assembly.state.title'),
      key: 'state',
      sortable: true
    }, {
      title: this.$t('form.actions'),
      key: 'actions',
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
      const participant = assembly.participants.find(p => p.owner.toString() === this.authStore.user._id.toString())
      if (participant) {
        return participant.code
      }
      return undefined
    }
  }
}
</script>
