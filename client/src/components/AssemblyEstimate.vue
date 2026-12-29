<template>
  <details v-if="estimate" class="my-2 text-body-2 text-medium-emphasis">
    <summary class="cursor-pointer">{{ $t('ag.estimate') }} · {{ money.format(estimate.part) }}</summary>
    <div class="ms-4 mt-1">
      {{ estimate.label || $t('ag.generalShares') }} · {{ money.format(estimate.amount) }} ×
      {{ number.format(estimate.shares) }} / {{ number.format(estimate.total) }}
      <div class="text-caption">{{ $t('ag.gross') }}</div>
    </div>
  </details>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps({ estimate: Object })
const { locale } = useI18n()
const money = computed(() => new Intl.NumberFormat(locale.value, { style: 'currency', currency: 'EUR' }))
const number = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 10 }))
</script>
