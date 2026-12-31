<template>
  <div class="w-100">
    <div class="card-grid">
      <LinkCard v-for="condo in condos" :key="condo._id" :title="condo.name" :text="getEntityLabel($t, condo)" :icon="getIcon(condo)" :to="'/condominium/' + condo._id">
        <template v-if="condo.cover" v-slot:media="{ to }"><BuildingPicture :to="to" :condoid="condo._id" :target="condo.cover.target" :picture="condo.cover" :height="140" /></template>
      </LinkCard>
      <LinkCard data-tour="new-condominium" v-if="isOwner || personalEnabled" :title="$t('condo.new.title')" :text="$t('condo.new.description', { rental: $t('sci.owner.new.title') })" icon="mdi-plus" :to="hoaid ? '/hoa/' + hoaid + '/create' : '/user/create/condominium'" :action="$t('form.create')" />
      <LinkCard data-tour="new-sci" v-if="isOwner || !hoaid" :title="$t('sci.new.title')" :text="$t('sci.new.description')" icon="mdi-plus" :to="hoaid ? '/hoa/' + hoaid + '/create-sci' : '/user/create/sci'" :action="$t('form.create')" />
      <LinkCard data-tour="new-owner" v-if="isOwner || !hoaid" :title="$t('sci.owner.new.title')" :text="$t('sci.owner.new.description')" icon="mdi-plus" :to="(hoaid ? '/hoa/' + hoaid + '/create-owner' : '/user/create/owner')" :action="$t('form.create')" />
    </div>

    <template v-if="archives.length > 0">
      <h4 class="text-headline-small mt-8 mb-2">{{ $t('books.archived') }}</h4>
      <v-list>
        <v-list-item v-for="condo in archives" :key="condo._id" :title="condo.name" :subtitle="getEntityLabel($t, condo)">
          <template v-slot:append>
            <v-btn v-if="authStore.status.isAdmin" variant="text" :to="'/condominium/' + condo._id">{{ $t('form.view') }}</v-btn>
            <v-btn v-if="isOwner" variant="text" color="primary" @click="restore(condo)">{{ $t('books.restore') }}</v-btn>
          </template>
        </v-list-item>
      </v-list>
    </template>
  </div>
</template>

<script>
import BuildingPicture from '@/components/BuildingPicture.vue'
import LinkCard from '@/components/LinkCard.vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import HOAService from '../services/HOAService'
import CondominiumService from '../services/CondominiumService'
import UIService from '@/services/UIService'
import { getEntityIcon, getEntityLabel } from '@/utils/sci'

export default {
  components: {
    BuildingPicture,
    LinkCard
  },
  name: 'Condominiums',
  emits: ['portfolio'],
  props: { hoa: Object, personalEnabled: Boolean },
  data: () => ({
    condos: [],
    archives: []
  }),
  computed: {
    ...mapStores(useAuthStore),
    hoaid () {
      return this.hoa?._id
    },
    // Only the owner of the association can add a condominium
    isOwner () {
      return !!this.hoa && this.hoa.owner === this.authStore.user?._id
    }
  },
  methods: {
    getEntityLabel,
    getIcon: getEntityIcon,
    async loadArchives () {
      if (this.isOwner || this.authStore.status.isAdmin) {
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
      this.loadArchives()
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
          this.$emit('portfolio', condos.length, condos)
        },
        error => {
          UIService.showRestError(error, this.$t('error.dataloading'))
        }
      )
    }
  }
}
</script>
