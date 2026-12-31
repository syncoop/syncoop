<template>
  <div class="w-100">
    <div class="d-flex align-center ga-2 mb-5">
      <v-tabs v-model="tab" color="primary" data-tour="spaces">
        <v-tab value="structures">{{ $t('home.entities') }}</v-tab>
        <v-tab value="assets">{{ $t('home.assets') }}</v-tab>
      </v-tabs>
      <GuidedTour v-if="ready" tour="user" />
    </div>
    <UserFirstSteps v-if="ready" :portfolio-size="portfolioSize" :personal-enabled="personalEnabled" />
    <Condominiums v-show="tab === 'structures'" :personal-enabled="personalEnabled" @portfolio="(size, list) => { portfolioSize = size; structures = list }" />
    <UserProperties v-if="tab === 'assets' && portfolioSize !== null" :structures="structures" />
    <h3 class="text-headline-large mt-8 mb-5">{{ $t('hoa.title') }}</h3>
    <Hoas :hoas="hoas" />
    <OrganisationTransfer v-if="hoas.length" :organisations="hoas" />
    <h3 data-tour="account" class="text-headline-large mt-8 mb-5">{{ $t('user.account') }}</h3>
    <div class="card-grid">
      <LinkCard data-tour="profile" :title="$t('user.profile.title')" :text="$t('user.profile.description')" icon="mdi-account" to="/user/profile" :action="$t('form.edit')" />
      <LinkCard data-tour="security" :title="$t('user.security.title')" :text="$t('user.security.description')" icon="mdi-security" to="/user/security" :action="$t('form.setup')" />
      <LinkCard data-tour="data" :title="$t('privacy.title')" :text="$t('privacy.description')" icon="mdi-account-lock" to="/user/data" :action="$t('form.view')" />
      <LinkCard data-tour="drive" :title="$t('drive.title')" :text="$t('drive.description')" icon="mdi-cloud-upload" to="/user/drive" :action="$t('form.setup')" />
      <LinkCard data-tour="calendar" :title="$t('agenda.title')" :text="$t('agenda.description')" icon="mdi-calendar-sync" to="/user/calendar" :action="$t('form.setup')" />
      <LinkCard data-tour="support" :title="$t('ops.support')" :text="$t('ops.supportHelp')" icon="mdi-lifebuoy" to="/user/support" :action="$t('form.view')" />
    </div>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import GuidedTour from '@/components/GuidedTour.vue'
import UserProperties from '@/components/UserProperties.vue'
import UserFirstSteps from '@/components/UserFirstSteps.vue'
import OrganisationTransfer from '@/components/OrganisationTransfer.vue'
import LinkCard from '@/components/LinkCard.vue'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'
import Hoas from '../../components/HOAs.vue'
import Condominiums from '../../components/Condominiums.vue'

export default {
  data: () => ({ tab: 'structures', structures: [], loaded: false, portfolioSize: null, hoas: [], personalEnabled: false }),
  computed: {
    ...mapStores(useAuthStore),
    ready () {
      return this.loaded && !!this.authStore.user
    }
  },
  async mounted () {
    try {
      const { hoas, personalEnabled } = await HOAService.getHOAs()
      this.hoas = hoas
      this.personalEnabled = personalEnabled
      this.loaded = true
    } catch (error) {
      UIService.showRestError(error, this.$t('error.dataloading'))
    }
  },
  components: {
    GuidedTour,
    UserProperties,
    UserFirstSteps,
    OrganisationTransfer,
    LinkCard,
    Hoas,
    Condominiums
  }
}
</script>
