<template>
  <div v-if="ready">
    <v-select v-if="personalEnabled" v-model="selected" :label="$t('hoa.title')" :items="choices" :disabled="disabled"
      :hint="hint" :persistent-hint="!!hint" class="mb-3" />
    <LegalAcceptance v-if="!selected" v-model="processing" name="processing" :label="agreement" :links="['processing']" :disabled="disabled" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'
import LegalAcceptance from '@/components/LegalAcceptance.vue'

/** Only used when starting from the user's dashboard. Opening a form never creates an organisation. */
export default {
  components: { LegalAcceptance },
  props: { agreement: String, disabled: Boolean, condominium: Boolean },
  emits: ['ready', 'selected'],
  data: () => ({
    ready: false,
    personalEnabled: false,
    owned: [],
    selected: '',
    processing: undefined,
    created: undefined
  }),
  computed: {
    ...mapStores(useAuthStore),
    personal () {
      return this.owned.find(hoa => hoa.personal)
    },
    choices () {
      const first = { title: this.$t('hoa.personal') + (this.personal ? ' · ' + this.personal.name : ''), value: this.personal?._id || '' }
      return [first, ...this.owned.filter(hoa => !hoa.personal).map(hoa => ({ title: hoa.name, value: hoa._id }))]
    },
    hint () {
      if (!this.selected) return this.$t('hoa.personal_help')
      const hoa = this.owned.find(item => item._id === this.selected)
      return hoa?.users?.length || hoa?.accountants?.length ? this.$t('hoa.shared_help') : ''
    }
  },
  watch: {
    selected (id) {
      this.$emit('selected', id, this.owned.find(item => item._id === id)?.profile)
    }
  },
  async mounted () {
    try {
      const { hoas, personalEnabled } = await HOAService.getHOAs()
      if (this.condominium && !personalEnabled) {
        this.$router.replace('/user/dashboard')
        return
      }
      this.personalEnabled = personalEnabled
      if (personalEnabled) {
        this.owned = hoas.filter(hoa => hoa.owner === this.authStore.user._id)
        this.selected = this.personal?._id || ''
      }
      this.ready = true
      this.$emit('ready')
    } catch (error) {
      UIService.showRestError(error)
    }
  },
  methods: {
    async resolve (name, address) {
      if (this.selected) return this.selected
      // Retain the legacy destination too if the following entity creation fails.
      if (!this.created) {
        const hoa = this.personalEnabled
          ? await HOAService.ensurePersonal(address, this.processing)
          : await HOAService.createHOA({ name, address, processing: this.processing })
        this.created = hoa._id
      }
      return this.created
    }
  }
}
</script>
