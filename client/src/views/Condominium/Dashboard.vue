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
        <template v-for="lots in estateGroups" :key="lots[0]._id">
          <LinkCard v-if="lots.length === 1" :title="$t('estate.title') + ' #' + lots[0].num" icon="mdi-door" :to="accountLink(lots[0])">
            <div class="mb-3">{{ $t('accounting.balance.description') }}</div>
            <MoneyValue v-if="lots[0].refs?.account" class="text-headline-small text-no-wrap" :value="lots[0].refs.account.balance?.current" colored />
          </LinkCard>
          <LinkCard v-else :title="$t('estate.shares.group')" icon="mdi-link">
            <div class="mb-3">{{ $t('accounting.balance.description') }}</div>
            <div v-for="lot in lots" :key="lot._id" class="d-flex flex-wrap justify-space-between align-center ga-2 py-1">
              <router-link v-if="accountLink(lot)" :to="accountLink(lot)">{{ $t('estate.title') }} #{{ lot.num }}</router-link>
              <span v-else>{{ $t('estate.title') }} #{{ lot.num }}</span>
              <MoneyValue v-if="lot.refs?.account" :value="lot.refs.account.balance?.current" colored />
            </div>
          </LinkCard>
        </template>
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
    estateGroups () {
      const groups = new Map()
      for (const lot of [...this.estates].sort((a, b) => a.num - b.num)) {
        const key = lot.group || lot._id
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(lot)
      }
      return [...groups.values()]
    },
    /** The money on the bank account is a debit. */
    money () {
      return -(this.condo.refs?.account?.balance?.current || 0)
    }
  },
  methods: {
    accountLink (lot) {
      const account = lot.refs?.account
      if (account?.exercise && account._id) return '/condominium/' + this.$route.params.condoid + '/accounting/exercise/' + account.exercise + '/account/' + account._id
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
      },
      UIService.showRestError
    )
  }
}
</script>
