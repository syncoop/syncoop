<template>
  <div>
      <Fundraisings :condoid="$route.params.condoid" />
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
