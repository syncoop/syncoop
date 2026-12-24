<template>
  <canvas ref="accountBar" />
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import { Chart, registerables } from 'chart.js'

export default {
  name: 'AccountChart',
  props: ['label', 'credit', 'debit'],
  computed: {
    ...mapStores(useCondoStore)
  },
  created () {
    Chart.register(...registerables)
  },
  // The chart is kept out of the reactive data: Chart.js doesn't support proxies
  mounted () {
    const ctx = this.$refs.accountBar.getContext('2d')
    this.data = {
      labels: [this.$t('accounting.credit'), this.$t('accounting.debit')],
      datasets: [{
        label: '',
        data: [this.credit, this.debit],
        barThickness: 50,
        backgroundColor: [
          'rgba(75, 192, 192, 0.2)',
          'rgba(255, 99, 132, 0.2)'
        ],
        borderColor: [
          'rgb(255, 99, 132)',
          'rgb(255, 159, 64)'
        ],
        borderWidth: 1
      }]
    }

    const locale = this.condoStore.locale
    this.chart = new Chart(ctx, {
      type: 'bar',
      data: this.data,
      options: {
        scales: {
          y: {
            ticks: {
              callback: function (value, index, values) {
                return value + ' ' + locale.unit_money_acronym
              }
            }
          }
        },
        plugins: {
          legend: {
            display: false
          }
        }
      }
    })
  },
  watch: {
    credit: function () {
      this.data.datasets[0].data[0] = this.credit
      this.chart.update()
    },
    debit: function () {
      this.data.datasets[0].data[1] = this.debit
      this.chart.update()
    }
  }
}
</script>
