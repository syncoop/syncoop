<template>
  <div>
    <h2 class="text-title-large mt-4 mb-2">{{ $t('sale.statement') }}</h2>
    <p class="mb-4">{{ $t('sale.help') }}</p>
    <v-list v-if="sales.length > 0">
      <v-list-item v-for="sale in sales" :key="sale._id" :title="$date(sale.date)" :subtitle="sale.sellers.map(({ name }) => name).join(', ')">
        <template v-slot:append>
          <v-btn icon="mdi-eye" variant="text" :title="$t('legal.read')" :href="$router.resolve('/pdf/condominium/' + condoid + '/sale/' + sale._id).href" target="_blank"></v-btn>
          <v-btn icon="mdi-file-pdf-box" variant="text" :loading="sending === sale._id" :title="$t('sale.generate')" @click="generate(sale)"></v-btn>
        </template>
      </v-list-item>
    </v-list>
    <div class="d-flex flex-wrap ga-2">
      <v-btn color="primary" @click="create">{{ $t('sale.create') }}</v-btn>
      <v-btn variant="outlined" @click="$router.push('/condominium/' + condoid + '/estate/' + estateid + '/owner')">{{ $t('estate.changeowner') }}</v-btn>
    </div>
    <FormDialog ref="dialog" />
    <v-snackbar v-model="generated">{{ $t('sale.generated') }}</v-snackbar>
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import FundingService from '@/services/FundingService'
import UIService from '@/services/UIService'

/** Statements which the notary asks for when an estate is sold. */
export default {
  name: 'EstateSales',
  components: {
    FormDialog
  },
  props: {
    condoid: { type: String, required: true },
    estateid: { type: String, required: true }
  },
  data: () => ({
    sales: [],
    sending: undefined,
    generated: false
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    refresh () {
      return FundingService.getSales(this.condoid, this.estateid).then((sales) => {
        this.sales = sales
      }, UIService.showRestError)
    },
    create () {
      const amounts = ['deferred', 'guarantee', 'accelerated']
      this.$refs.dialog.open({
        title: this.$t('sale.create'),
        fields: [
          { key: 'date', label: this.$t('sale.date'), type: 'date', required: true },
          ...amounts.map(key => ({ key, label: this.$t('sale.' + key), type: 'money' })),
          { key: 'litigation', label: this.$t('sale.litigation'), type: 'textarea' }
        ],
        values: { date: new Date().toISOString() },
        save: ({ date, litigation, ...values }) => FundingService.createSale(this.condoid, this.estateid, {
          date, litigation: litigation || undefined, ...Object.fromEntries(amounts.filter(key => Number(values[key]) > 0).map(key => [key, Number(values[key])]))
        }),
        saved: () => this.refresh()
      })
    },
    async generate ({ _id }) {
      this.sending = _id
      try {
        await FundingService.generateSale(this.condoid, _id)
        this.generated = true
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = undefined
    }
  }
}
</script>
