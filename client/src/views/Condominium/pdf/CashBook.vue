<template>
  <div v-if="book" id="cashbook" class="bg-white pa-6">
    <h1 class="text-headline-medium mb-1">{{ $t('cashbook.title') }}</h1>
    <p class="mb-6">
      <strong>{{ condoStore.properties.name }}</strong><br />
      {{ $t('accounting.fromdate') }} {{ $date(book.exercise.fromdate) }} {{ $t('accounting.todate') }} {{ $date(book.exercise.todate) }}
      <template v-if="book.exercise.state !== 'closed'"><br />{{ $t('books.preview') }}</template>
    </p>
    <CashBook :book="book" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CashBook from '@/components/books/CashBook.vue'
import FundingService from '@/services/FundingService'
import UIService from '@/services/UIService'

export default {
  name: 'CashBookPDF',
  components: {
    CashBook
  },
  data: () => ({
    book: undefined
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    FundingService.getCashBook(this.$route.params.condoid, this.$route.params.exerciseid).then((book) => {
      this.book = book
    }, UIService.showRestError)
  }
}
</script>
