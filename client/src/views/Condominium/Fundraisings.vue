<template>
  <div>
      <Fundraisings :condoid="$route.params.condoid" :readOnly="!$store.getters['condo/hasWritePermission']" />
  </div>
</template>
<script>
import Fundraisings from '@/components/Fundraisings.vue'

export default {
  components: {
    Fundraisings
  }
}
</script>
