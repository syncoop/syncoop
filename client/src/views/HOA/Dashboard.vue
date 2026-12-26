<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('hoa.title') }}</h3>
    <Overview :hoaid="$route.params.hoaid" />
    <Condominiums class="mt-6" :hoaid="$route.params.hoaid" />
  </div>
</template>
<script>
import Condominiums from '../../components/Condominiums.vue'
import Overview from '../../components/Overview.vue'

export default {
  components: {
    Condominiums,
    Overview
  }
}
</script>
