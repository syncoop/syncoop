<template>
  <v-form class="w-100" @submit.prevent="$validated($event, onSubmit)">
    <v-card>
      <v-card-title>{{ $t('sci.new.title') }}</v-card-title>
      <v-card-text>
        <v-text-field v-model="form.name" :label="$t('sci.name')" :rules="$rules('required', $t('sci.name'))" :disabled="sending"></v-text-field>
        <v-radio-group v-model="form.company.regime" :label="$t('sci.regime')" :disabled="sending">
          <v-radio v-for="regime in ['ir', 'is']" :key="regime" :value="regime" :label="$t('sci.regime_' + regime)"></v-radio>
        </v-radio-group>
        <v-alert type="info" variant="tonal" density="compact" class="mb-4">{{ $t('sci.regime_help') }}</v-alert>
        <DateField v-model="form.exercise.fromdate" :label="$t('sci.fromdate')" :rules="$rules('required', $t('sci.fromdate'))" :disabled="sending"></DateField>
        <DateField v-if="form.company.regime === 'is'" v-model="form.exercise.todate" :label="$t('sci.todate')" :disabled="sending" clearable></DateField>
        <v-text-field v-model="form.company.capital" type="number" min="0" step="0.01" suffix="€" :label="$t('sci.capital')" :disabled="sending"></v-text-field>
        <v-text-field v-model="form.company.siren" :label="$t('sci.siren')" :disabled="sending" maxlength="9"></v-text-field>

        <PeopleFields v-model="form.associates" :label="$t('sci.associates')" :disabled="sending" :columns="columns" />
        <p class="text-medium-emphasis mb-4">{{ $t('sci.associates_help') }}</p>

        <v-list-subheader>{{ $t('sci.address') }}</v-list-subheader>
        <Address :address="form.company.address" :sending="sending" :optional="!!$route.params.hoaid" />
      </v-card-text>
      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
      <v-card-actions>
        <v-btn type="submit" color="primary" variant="text" :disabled="sending">{{ $t('form.create') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-form>
</template>

<script>
import Address from '@/components/form/Address.vue'
import PeopleFields from '@/components/form/PeopleFields.vue'
import HOAService from '@/services/HOAService'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'

/** Short setup. Without organisation yet, it is created with the same name and address. */
export default {
  name: 'SCICreate',
  components: {
    Address,
    PeopleFields
  },
  data: () => ({
    form: {
      name: null,
      company: { regime: 'ir', capital: null, siren: null, address: { country: 'FR' } },
      exercise: { fromdate: new Date().getFullYear() + '-01-01' },
      associates: [{}]
    },
    hoaid: undefined,
    sending: false
  }),
  computed: {
    columns () {
      return [
        { key: 'firstname', label: this.$t('sci.firstname'), required: true },
        { key: 'lastname', label: this.$t('sci.lastname'), required: true },
        { key: 'email', label: this.$t('user.email'), type: 'email' },
        { key: 'shares', label: this.$t('sci.shares'), type: 'number', required: true }
      ]
    }
  },
  methods: {
    async onSubmit () {
      this.sending = true
      try {
        const { address, ...company } = this.form.company
        // Kept when the SCI is refused, to not create the organisation again
        this.hoaid = this.$route.params.hoaid || this.hoaid || (await HOAService.createHOA({ name: this.form.name, address }))._id
        const { _id } = await SCIService.create(this.hoaid, { ...this.form, company: { ...company, ...(address.street && { address }) } })
        this.$router.push('/condominium/' + _id + '/dashboard')
      } catch (error) {
        UIService.showRestError(error, this.$t('error.creation'))
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
