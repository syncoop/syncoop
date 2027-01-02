<template>
  <v-form class="w-100" @submit.prevent="$validated($event, onSubmit)">
    <v-card>
      <v-card-title>{{ $t(titleKey) }}</v-card-title>
      <v-card-text>
        <v-alert v-if="isOwner" type="info" variant="tonal" density="compact" class="mb-4">{{ $t(professional ? 'office.landlordHelp' : 'sci.owner.help') }}</v-alert>
        <v-text-field v-model="form.name" :label="nameLabel" :rules="$rules('required', nameLabel)" :disabled="sending"></v-text-field>
        <template v-if="source">
          <v-alert v-if="sourceError" type="error">{{ $t('error.codes.link_refused') }}</v-alert>
          <v-progress-linear v-else-if="!mainLot" indeterminate />
          <template v-else>
            <p class="mb-3">{{ sourceName }} · {{ $t('sci.oneRental') }}</p>
            <v-select :model-value="mainLot" :items="lots" :label="$t('sci.mainLot')" :disabled="sending" @update:model-value="swapMain" />
            <v-select v-if="lots.length > 1" v-model="annexes" multiple chips closable-chips :disabled="sending"
              :items="lots.filter(item => item.value !== mainLot)" :label="$t('sci.annexes')" />
          </template>
        </template>
        <template v-if="isOwner">
          <v-radio-group v-model="form.company.micro" :label="$t('sci.regime')" :disabled="sending">
            <v-radio v-for="micro in [false, true]" :key="micro" :value="micro" :label="$t(micro ? 'sci.owner.micro' : 'sci.owner.real')"></v-radio>
          </v-radio-group>
          <p class="text-medium-emphasis mb-4">{{ $t('sci.owner.micro_help') }}</p>
        </template>
        <template v-else>
          <v-radio-group v-model="form.company.regime" :label="$t('sci.regime')" :disabled="sending">
            <v-radio v-for="regime in ['ir', 'is']" :key="regime" :value="regime" :label="$t('sci.regime_' + regime)"></v-radio>
          </v-radio-group>
          <v-alert type="info" variant="tonal" density="compact" class="mb-4">{{ $t('sci.regime_help') }}</v-alert>
        </template>
        <DateField v-model="form.exercise.fromdate" :label="$t('sci.fromdate')" :rules="$rules('required', $t('sci.fromdate'))" :disabled="sending"></DateField>
        <DateField v-if="form.company.regime === 'is'" v-model="form.exercise.todate" :label="$t('sci.todate')" :disabled="sending" clearable></DateField>
        <v-text-field v-if="!isOwner" v-model="form.company.capital" type="number" min="0" step="0.01" suffix="€" :label="$t('sci.capital')" :disabled="sending"></v-text-field>
        <v-text-field v-model="form.company.siren" :label="$t('sci.siren')" :hint="isOwner ? $t('sci.owner.siren_help') : undefined" :persistent-hint="isOwner" :class="{ 'mb-4': isOwner }" :disabled="sending" maxlength="9"></v-text-field>

        <PeopleFields v-model="form.associates" :label="$t(isOwner ? 'sci.owner.owners' : 'sci.associates')" :disabled="sending" :columns="columns">
          <template #actions="{ person }">
            <v-checkbox-btn v-if="!isOwner" :model-value="managerPerson === person" :label="$t('sci.manager')"
              :disabled="sending" @update:model-value="managerPerson = $event ? person : null" />
            <v-btn v-if="!professional && !person.email" type="button" variant="text" color="primary" size="small" prepend-icon="mdi-account-check-outline"
              :disabled="sending || loadingProfile" @click="useProfile(person)">{{ $t('sci.owner.me') }}</v-btn>
          </template>
        </PeopleFields>
        <p class="text-medium-emphasis mb-4">{{ $t(isOwner ? 'sci.owner.owners_help' : 'sci.associates_help') }}<template v-if="isOwner"> {{ $t('sci.joint.group') }}</template></p>
        <v-text-field v-if="isOwner" v-model="form.company.manager" :label="$t('sci.owner.manager')" :hint="$t('sci.owner.manager_help')" persistent-hint class="mb-4" :disabled="sending"></v-text-field>
        <v-text-field v-else-if="managerIndex < 0" v-model="form.company.manager" :label="$t('sci.manager')" :disabled="sending" />

        <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-2">
          <span class="text-medium-emphasis">{{ $t(isOwner && professional ? 'office.landlordAddress' : isOwner ? 'sci.owner.address' : 'sci.address') }}</span>
          <ProfileAddress v-if="!professional" :disabled="sending" @load="form.company.address = $event" />
        </div>
        <Address :address="form.company.address" :sending="sending" :optional="!!($route.params.hoaid || selected)" />
        <OrganisationTarget v-if="!$route.params.hoaid" ref="target" :agreement="$t(isOwner ? 'legal.accept_processing_owner' : 'legal.accept_processing_sci')"
          :disabled="sending" @ready="ready = true" @selected="selectTarget" />
        <v-switch v-if="!isOwner" v-model="reference" :label="$t('docs.after_articles')" hide-details density="compact" />
      </v-card-text>
      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
      <v-card-actions>
        <v-btn type="submit" color="primary" variant="text" :disabled="sending || !ready || !!source && !mainLot">{{ $t('form.create') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-form>
</template>

<script>
import Address from '@/components/form/Address.vue'
import PeopleFields from '@/components/form/PeopleFields.vue'
import ProfileAddress from '@/components/form/ProfileAddress.vue'
import OrganisationTarget from '@/components/form/OrganisationTarget.vue'
import SCIService from '@/services/SCIService'
import CondominiumService from '@/services/CondominiumService'
import { useAuthStore } from '@/store/auth'
import UserService from '@/services/UserService'
import UIService from '@/services/UIService'

export default {
  name: 'SCICreate',
  inject: { organisation: { default: null } },
  components: {
    Address,
    OrganisationTarget,
    PeopleFields,
    ProfileAddress
  },
  data: () => ({
    form: {
      name: null,
      company: { regime: 'ir', capital: null, siren: null, address: { country: 'FR' } },
      exercise: { fromdate: new Date().getFullYear() + '-01-01' },
      associates: [{}]
    },
    loadingProfile: false,
    managerPerson: null,
    source: null,
    sourceName: '',
    sourceError: false,
    lots: [],
    mainLot: null,
    annexes: [],
    ready: false,
    selected: undefined,
    targetProfile: null,
    reference: false,
    sending: false
  }),
  computed: {
    professional () {
      return (this.organisation?.profile || this.targetProfile) === 'professional'
    },
    titleKey () {
      if (this.professional) return this.isOwner ? 'office.landlordTitle' : 'office.companyTitle'
      return this.isOwner ? 'sci.owner.new.title' : 'sci.new.title'
    },
    managerIndex () {
      return this.form.associates.indexOf(this.managerPerson)
    },
    isOwner () {
      return !!this.$route.meta.owner
    },
    /** As in the leases, which are in French: "Camille Test et Alix Test". */
    ownerNames () {
      return new Intl.ListFormat('fr').format(this.form.associates.map(({ firstname, lastname }) => [firstname, lastname].filter(Boolean).join(' ').trim()).filter(Boolean))
    },
    nameLabel () {
      if (this.professional && this.isOwner) return this.$t('office.landlordName')
      return this.$t(this.isOwner ? 'sci.owner.name' : 'sci.name')
    },
    columns () {
      return [
        { key: 'firstname', label: this.$t('sci.firstname'), required: true },
        { key: 'lastname', label: this.$t('sci.lastname'), required: true },
        { key: 'email', label: this.$t('user.email'), type: 'email' },
        { key: 'shares', label: this.$t('sci.shares'), type: 'number', required: true }
      ]
    }
  },
  watch: {
    /** Follows the owners until it is changed by hand. */
    ownerNames (value, previous) {
      if (this.isOwner && (this.form.company.manager || '') === previous) {
        this.form.company.manager = value
      }
    }
  },
  created () {
    this.ready = !!this.$route.params.hoaid
    if (this.isOwner) {
      Object.assign(this.form.company, { regime: 'bic', micro: false })
      this.form.associates = [{ shares: 100 }]
      if (this.$route.query.source) this.loadLots()
    }
  },
  methods: {
    selectTarget (id, profile) {
      this.selected = id
      this.targetProfile = profile
    },
    async loadLots () {
      const { source, lots } = this.$route.query
      this.source = source
      try {
        if (typeof source !== 'string' || !/^[a-f0-9]{24}$/.test(source) || typeof lots !== 'string') throw new Error()
        const [condo, owned] = await Promise.all([
          CondominiumService.getCondo(source),
          CondominiumService.getEstates(source, undefined, false, useAuthStore().user._id)
        ])
        const ids = lots.split(',')
        const selected = owned.filter(lot => ids.includes(lot._id)).sort((a, b) => a.num - b.num)
        if (condo.archived || condo.type === 'sci' || selected.length !== ids.length) throw new Error()
        this.sourceName = condo.name
        this.lots = selected.map(lot => ({
          value: lot._id,
          title: this.$t('estate.numbered', { numbers: lot.num }, 1) + (lot.type ? ' · ' + this.$t('estate.type_' + lot.type) : '')
        }))
        this.mainLot = (selected.find(lot => lot.type === 'appartment') || selected[0])._id
        this.annexes = ids.filter(key => key !== this.mainLot)
        if (!this.form.name) this.form.name = this.rentalName()
      } catch {
        this.sourceError = true
      }
    },
    rentalName () {
      return this.sourceName + ' – ' + this.lots.find(item => item.value === this.mainLot).title
    },
    swapMain (value) {
      const automatic = this.form.name === this.rentalName()
      this.annexes = [this.mainLot, ...this.annexes].filter(key => key !== value)
      this.mainLot = value
      if (automatic) this.form.name = this.rentalName()
    },
    async useProfile (person) {
      this.loadingProfile = true
      try {
        const { firstname, lastname, email } = (await UserService.getProfile()).contact
        if (this.form.associates.some(row => row.email?.trim().toLowerCase() === email.toLowerCase())) {
          return UIService.showError(this.$t('error.codes.associate_linked'))
        }
        Object.assign(person, { firstname, lastname, email })
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.loadingProfile = false
      }
    },
    async onSubmit () {
      if (!this.ready || this.sending || this.loadingProfile || (this.source && !this.mainLot)) return
      this.sending = true
      try {
        const { address, ...company } = this.form.company
        const hoaid = this.$route.params.hoaid || await this.$refs.target.resolve(this.form.name, address)
        const rentalLots = this.source ? { condo: this.source, ids: [this.mainLot, ...this.annexes] } : undefined
        const managerIndex = !this.isOwner && this.managerIndex >= 0 ? this.managerIndex : undefined
        const { _id } = await SCIService.create(hoaid, { ...this.form, managerIndex, rentalLots, company: { ...company, ...(address.street && { address }) } })
        this.$router.push('/condominium/' + _id + '/dashboard' + (this.reference ? '?reference=articles_of_association' : ''))
      } catch (error) {
        UIService.showRestError(error, this.$t('error.creation'))
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
