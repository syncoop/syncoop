<template>
  <div>
    <h3 class="text-display-small mb-5">{{ $t('hoa.title') }} {{ $t('menu.dashboard') }}</h3>
    <Overview :hoaid="$route.params.hoaid" />
    <Condominiums :hoaid='$route.params.hoaid' />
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
