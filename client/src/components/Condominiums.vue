<template>
  <div class="w-100">
    <v-row justify="space-around">
      <v-col cols="12" sm="5" v-for="condo in condos" :key="condo._id">
        <v-card height="100%">
          <v-card-title>{{ condo.name }}</v-card-title>
          <v-card-subtitle>{{ $t(condo.type === 'sci' ? 'sci.short' : 'condo.title') }}</v-card-subtitle>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + condo._id)" variant="text">{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>

      <v-col cols="12" sm="5" v-if="isOwner">
        <v-card height="100%">
          <v-card-title>{{ $t('condo.new.title') }}</v-card-title>
          <v-card-text>
            {{ $t('condo.new.description') }}
          </v-card-text>
          <v-card-actions>
            <v-btn @click="$router.push('/hoa/' + hoaid + '/create')" variant="text">{{ $t('form.create') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>

      <v-col cols="12" sm="5" v-if="isOwner || !hoaid">
        <v-card height="100%">
          <v-card-title>{{ $t('sci.new.title') }}</v-card-title>
          <v-card-text>
            {{ $t('sci.new.description') }}
          </v-card-text>
          <v-card-actions>
            <v-btn @click="$router.push(hoaid ? '/hoa/' + hoaid + '/create-sci' : '/user/create/sci')" variant="text">{{ $t('form.create') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>

    <template v-if="archives.length > 0">
      <h4 class="text-headline-small mt-8 mb-2">{{ $t('books.archived') }}</h4>
      <v-list>
        <v-list-item v-for="condo in archives" :key="condo._id" :title="condo.name" :subtitle="$t(condo.type === 'sci' ? 'sci.short' : 'condo.title')">
          <template v-slot:append>
            <v-btn variant="text" color="primary" @click="restore(condo)">{{ $t('books.restore') }}</v-btn>
          </template>
        </v-list-item>
      </v-list>
    </template>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import HOAService from '../services/HOAService'
import CondominiumService from '../services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Condominiums',
  props: ['hoaid'],
  data: () => ({
    condos: [],
    archives: [],
    hoa: null
  }),
  computed: {
    ...mapStores(useAuthStore),
    // Only the owner of the association can add a condominium
    isOwner () {
      return !!this.hoa && this.hoa.owner === this.authStore.user?._id
    }
  },
  methods: {
    async loadArchives () {
      if (this.isOwner) {
        try {
          this.archives = await HOAService.getCondos(this.hoaid, true)
        } catch (error) {
          UIService.showRestError(error, this.$t('error.dataloading'))
        }
      }
    },
    async restore (condo) {
      try {
        await HOAService.restoreCondo(this.hoaid, condo._id)
        this.condos = await HOAService.getCondos(this.hoaid)
        await this.loadArchives()
      } catch (error) {
        UIService.showRestError(error)
      }
    }
  },
  mounted: function () {
    if (this.hoaid) {
      HOAService.getHOA(this.hoaid).then(
        (hoa) => {
          this.hoa = hoa
          this.loadArchives()
        },
        error => {
          UIService.showRestError(error, this.$t('error.dataloading'))
        }
      )
      HOAService.getCondos(this.hoaid).then(
        (condos) => {
          this.condos = condos
        },
        error => {
          UIService.showRestError(error, this.$t('error.dataloading'))
        }
      )
    } else {
      CondominiumService.getAll().then(
        (condos) => {
          this.condos = condos
        },
        error => {
          UIService.showRestError(error, this.$t('error.dataloading'))
        }
      )
    }
  }
}
</script>
