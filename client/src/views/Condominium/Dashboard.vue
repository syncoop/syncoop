<template>
  <div class="d-flex flex-column">
    <h3 class="v-heading text-h3 mb-5">{{ $t('condo.title') }} {{ $t('menu.dashboard') }}</h3>

    <h4 class="v-heading text-h4 mt-5 mb-5">{{ $t('condo.overview') }}</h4>
    <v-layout row wrap child-flex justify-space-around>
      <v-flex xs9 sm4 class="ma-5">
        <v-card height="100%">
          <div class="d-flex align-stretch justify-space-between">
            <div>
              <v-card-title>{{ $t('accounting.balance.title') }} {{ $t('condo.title') }}</v-card-title>
              <v-card-subtitle>{{ $t('accounting.balance.description') }}</v-card-subtitle>
            </div>
            <div class="align-self-center">
              <v-avatar color="primary" size="60">
                <span><MoneyValue :value="condo.refs.account.balance.current" colored=true /></span>
              </v-avatar>
            </div>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + $route.params.condoid + '/accounting/exercise/' + condo.refs.account.exercise + '/account/' + condo.refs.account._id)" text>{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
    </v-layout>

    <h4 class="v-heading text-h4 mt-5 mb-5">{{ $t('estate.my') }}</h4>
    <v-layout row wrap child-flex justify-space-around>
      <v-flex v-for="estate in estates" :key="estate._id" xs9 sm4 class="ma-5">
        <v-card height="100%">
          <div class="d-flex align-stretch justify-space-between">
            <div>
              <v-card-title>{{ $t('estate.title') }} #{{ estate.num }}</v-card-title>
              <v-card-subtitle>{{ $t('accounting.balance.description') }}</v-card-subtitle>
            </div>
            <div class="align-self-center">
              <v-avatar color="primary" size="60">
                <span><MoneyValue :value="estate.refs.account.balance.current" colored=true /></span>
              </v-avatar>
            </div>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + $route.params.condoid + '/accounting/exercise/' + estate.refs.account.exercise + '/account/' + estate.refs.account._id)" text>{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
    </v-layout>
  </div>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Condo Dashboard',
  components: {
    MoneyValue
  },
  data: () => ({
    condo: {},
    estates: [],
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    CondominiumService.getCondo(this.$route.params.condoid, true).then(
      (condo) => {
        this.condo = condo
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )

    CondominiumService.getEstates(this.$route.params.condoid, undefined, true, this.$store.state.auth.user._id).then(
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
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
