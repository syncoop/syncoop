<template>
  <div>
      <Fundraisings :condoid="$route.params.condoid" :readOnly="!condoStore.hasWritePermission" />
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import Fundraisings from '@/components/Fundraisings.vue'

export default {
  components: {
    Fundraisings
  },
  computed: {
    ...mapStores(useCondoStore)
  }
}
</script>
