<template>
  <router-view></router-view>
  <TermsDialog />
</template>

<script>
import TermsDialog from '@/components/TermsDialog.vue'

export default {
  components: {
    TermsDialog
  }
}
</script>
