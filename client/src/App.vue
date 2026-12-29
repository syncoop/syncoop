<template>
  <router-view></router-view>
  <TermsDialog v-if="!isDemo" />
</template>

<script>
import { profile } from './demo'
import TermsDialog from '@/components/TermsDialog.vue'

export default {
  data: () => ({ isDemo: !!profile }),
  components: {
    TermsDialog
  }
}
</script>
