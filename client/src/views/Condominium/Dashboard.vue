<template>
  <div class="d-flex flex-column">
    <h3 class="text-headline-large mb-5">{{ condoStore.getCondo?.name }}</h3>

    <GuideCard ref="guide" :condoid="$route.params.condoid" />
    <PayNow :condoid="$route.params.condoid" />
    <ContactSharing />
    <h4 class="text-headline-small mt-8 mb-4">{{ $t('condo.overview') }}</h4>
    <div class="card-grid">
      <LinkCard :title="$t('accounting.balance.title') + ' ' + $t('condo.title')" icon="mdi-bank" :to="'/condominium/' + $route.params.condoid + '/accounting/exercise/' + condo.refs?.account?.exercise + '/account/' + condo.refs?.account?._id">
        <div class="mb-3">{{ $t('accounting.balance.description') }}</div>
        <MoneyValue class="text-headline-small text-no-wrap" :value="money" colored />
      </LinkCard>
    </div>

    <template v-if="estates.length > 0">
      <h4 class="text-headline-small mt-8 mb-4">{{ $t('estate.my') }}</h4>
      <div class="card-grid">
        <LinkCard v-for="estate in estates" :key="estate._id" :title="$t('estate.title') + ' #' + estate.num" icon="mdi-door" :to="'/condominium/' + $route.params.condoid + '/accounting/exercise/' + estate.refs?.account?.exercise + '/account/' + estate.refs?.account?._id">
          <div class="mb-3">{{ $t('accounting.balance.description') }}</div>
          <MoneyValue class="text-headline-small text-no-wrap" :value="estate.refs?.account?.balance?.current" colored />
        </LinkCard>
      </div>
    </template>
    <ReferenceDocuments v-if="!condoStore.isOwner" @uploaded="$refs.guide.refresh()" />
  </div>
</template>

<script>
import LinkCard from '@/components/LinkCard.vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import { useUIStore } from '@/store/ui'
import MoneyValue from '@/components/MoneyValue.vue'
import GuideCard from '@/components/GuideCard.vue'
import PayNow from '@/components/PayNow.vue'
import ContactSharing from '@/components/ContactSharing.vue'
import ReferenceDocuments from '@/components/ReferenceDocuments.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoDashboard',
  components: {
    ReferenceDocuments,
    LinkCard,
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
    ...mapStores(useAuthStore, useCondoStore, useUIStore),
    /** The money on the bank account is a debit. */
    money () {
      return -(this.condo.refs?.account?.balance?.current || 0)
    }
  },
  mounted: function () {
    this.condo = this.condoStore.getCondo
    if (this.condoStore.hasWritePermission) {
      CondominiumService.getTasks(this.$route.params.condoid).then(this.uiStore.showWork, UIService.showRestError)
    }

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
