<template>
  <div class="w-100">
    <div class="d-flex align-center ga-2 mb-5">
      <v-tabs v-model="tab" color="primary" data-tour="spaces">
        <v-tab value="structures">{{ $t(professional ? 'office.files' : 'home.entities') }}</v-tab>
        <v-tab value="assets">{{ $t(professional ? 'office.managedAssets' : 'home.assets') }}</v-tab>
      </v-tabs>
      <slot name="tour" />
    </div>
    <slot name="intro" :size="loaded ? condos.length : null" />
    <v-progress-linear v-if="!loaded && !failed" indeterminate />
    <v-alert v-if="failed" type="warning">{{ $t('error.dataloading') }}</v-alert>
    <UserProperties v-if="tab === 'assets' && loaded" :structures="condos" :managed="!!hoaid" />
    <ListFilter v-if="loaded && tab === 'structures'" v-model="shown" :items="allStructures" :texts="structureTexts" :selects="typeFilter" :min="0" />
    <p v-if="loaded && tab === 'structures' && allStructures.length && !shown.length" class="mb-4">{{ $t('home.noMatchingStructures') }}</p>
    <div v-show="tab === 'structures'" class="card-grid">
      <LinkCard v-for="condo in visibleStructures" :key="condo._id" :title="condo.name" :text="entityLabel(condo)" :icon="getIcon(condo)" :to="'/condominium/' + condo._id">
        <template v-if="condo.cover" v-slot:media="{ to }"><BuildingPicture :to="to" :condoid="condo._id" :target="condo.cover.target" :picture="condo.cover" :height="140" /></template>
      </LinkCard>
      <LinkCard data-tour="new-condominium" v-if="isOwner || personalEnabled" :title="$t('condo.new.title')" :text="$t(professional ? 'office.buildingDescription' : 'condo.new.description', { rental: $t(professional ? 'office.landlordTitle' : 'sci.owner.new.title') })" icon="mdi-plus" :to="hoaid ? '/hoa/' + hoaid + '/create' : '/user/create/condominium'" :action="$t('form.create')" />
      <LinkCard data-tour="new-sci" v-if="isOwner || !hoaid" :title="$t(professional ? 'office.companyTitle' : 'sci.new.title')" :text="$t(professional ? 'office.companyDescription' : 'sci.new.description')" icon="mdi-plus" :to="hoaid ? '/hoa/' + hoaid + '/create-sci' : '/user/create/sci'" :action="$t('form.create')" />
      <LinkCard data-tour="new-owner" v-if="isOwner || !hoaid" :title="$t(professional ? 'office.landlordTitle' : 'sci.owner.new.title')" :text="$t(professional ? 'office.landlordDescription' : 'sci.owner.new.description')" icon="mdi-plus" :to="(hoaid ? '/hoa/' + hoaid + '/create-owner' : '/user/create/owner')" :action="$t('form.create')" />
    </div>

    <template v-if="tab === 'structures' && visibleArchives.length > 0">
      <h4 class="text-headline-small mt-8 mb-2">{{ $t('books.archived') }}</h4>
      <v-list>
        <v-list-item v-for="condo in visibleArchives" :key="condo._id" :title="condo.name" :subtitle="entityLabel(condo)">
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
import UserProperties from '@/components/UserProperties.vue'
import LinkCard from '@/components/LinkCard.vue'
import ListFilter from '@/components/ListFilter.vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import HOAService from '../services/HOAService'
import CondominiumService from '../services/CondominiumService'
import UIService from '@/services/UIService'
import { getEntityIcon, getEntityLabel } from '@/utils/sci'

export default {
  components: {
    UserProperties,
    ListFilter,
    BuildingPicture,
    LinkCard
  },
  name: 'Condominiums',
  props: { hoa: Object, personalEnabled: Boolean },
  data: () => ({
    tab: 'structures',
    loaded: false,
    failed: false,
    condos: [],
    shown: [],
    archives: []
  }),
  computed: {
    ...mapStores(useAuthStore),
    allStructures () {
      return [...this.condos, ...this.archives]
    },
    visibleStructures () {
      return this.shown.filter(c => !c.archived)
    },
    visibleArchives () {
      return this.shown.filter(c => c.archived)
    },
    typeFilter () {
      const types = [...new Set(this.allStructures.map(c => this.entityLabel(c)))]
      return types.length < 2 ? [] : [{
        key: 'type', label: this.$t('home.structureType'),
        items: types.map(label => ({ label, value: label })),
        test: (c, value) => this.entityLabel(c) === value
      }]
    },
    professional () { return this.hoa?.profile === 'professional' },
    hoaid () {
      return this.hoa?._id
    },
    // Only the owner of the association can add a condominium
    isOwner () {
      return !!this.hoa && this.hoa.owner === this.authStore.user?._id
    }
  },
  methods: {
    structureTexts (c) {
      return [c.name, this.entityLabel(c), c.siren, c.company?.siren, c.archived ? this.$t('books.archived') : '']
    },
    entityLabel (row) { return getEntityLabel(this.$t, row, this.professional) },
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
  async mounted () {
    if (this.hoaid) this.loadArchives()
    try {
      this.condos = await (this.hoaid ? HOAService.getCondos(this.hoaid) : CondominiumService.getAll())
      this.loaded = true
    } catch (error) {
      this.failed = true
      UIService.showRestError(error, this.$t('error.dataloading'))
    }
  }
}
</script>
