<template>
  <div class="d-flex flex-column">
    <h3 class="text-display-small mb-5">{{ $t('condo.title') }} {{ $t('menu.dashboard') }}</h3>

    <GuideCard :condoid="$route.params.condoid" />
    <PayNow :condoid="$route.params.condoid" />
    <ContactSharing />
    <h4 class="text-headline-large mt-5 mb-5">{{ $t('condo.overview') }}</h4>
    <v-row justify="space-around">
      <v-col cols="9" sm="4">
        <v-card height="100%">
          <div class="d-flex align-stretch justify-space-between">
            <div>
              <v-card-title>{{ $t('accounting.balance.title') }} {{ $t('condo.title') }}</v-card-title>
              <v-card-subtitle>{{ $t('accounting.balance.description') }}</v-card-subtitle>
            </div>
            <div class="align-self-center">
              <v-avatar color="primary" size="60">
                <span><MoneyValue :value="condo.refs?.account?.balance?.current" colored /></span>
              </v-avatar>
            </div>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + $route.params.condoid + '/accounting/exercise/' + condo.refs?.account?.exercise + '/account/' + condo.refs?.account?._id)" variant="text">{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>

    <h4 class="text-headline-large mt-5 mb-5">{{ $t('estate.my') }}</h4>
    <v-row justify="space-around">
      <v-col cols="9" sm="4" v-for="estate in estates" :key="estate._id">
        <v-card height="100%">
          <div class="d-flex align-stretch justify-space-between">
            <div>
              <v-card-title>{{ $t('estate.title') }} #{{ estate.num }}</v-card-title>
              <v-card-subtitle>{{ $t('accounting.balance.description') }}</v-card-subtitle>
            </div>
            <div class="align-self-center">
              <v-avatar color="primary" size="60">
                <span><MoneyValue :value="estate.refs?.account?.balance?.current" colored /></span>
              </v-avatar>
            </div>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + $route.params.condoid + '/accounting/exercise/' + estate.refs?.account?.exercise + '/account/' + estate.refs?.account?._id)" variant="text">{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import MoneyValue from '@/components/MoneyValue.vue'
import GuideCard from '@/components/GuideCard.vue'
import PayNow from '@/components/PayNow.vue'
import ContactSharing from '@/components/ContactSharing.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoDashboard',
  components: {
    ContactSharing,
    GuideCard,
    MoneyValue,
    PayNow
  },
  data: () => ({
    condo: {},
    estates: [],
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore, useCondoStore)
  },
  mounted: function () {
    this.condo = this.condoStore.getCondo

    CondominiumService.getEstates(this.$route.params.condoid, undefined, true, this.authStore.user._id).then(
      (estates) => {
        this.estates = estates
        this.estates.forEach(e => {
          CondominiumService.getEstate(this.$route.params.condoid, e._id, true).then(
            (estate) => {
              e.refs = estate.refs
            }
          )
        })
      },
      UIService.showRestError
    )
  }
}
</script>
