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
    hoa: null
  }),
  computed: {
    ...mapStores(useAuthStore),
    // Only the owner of the association can add a condominium
    isOwner () {
      return !!this.hoa && this.hoa.owner === this.authStore.user?._id
    }
  },
  mounted: function () {
    if (this.hoaid) {
      HOAService.getHOA(this.hoaid).then(
        (hoa) => {
          this.hoa = hoa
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
