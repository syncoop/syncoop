<template>
  <div>
    <h3 class="text-display-small mb-5">{{ $t('hoa.title') }} {{ $t('menu.dashboard') }}</h3>
    <Condominiums :hoaid='$route.params.hoaid' />
  </div>
</template>
<script>
import Condominiums from '../../components/Condominiums.vue'

export default {
  components: {
    Condominiums
  }
}
</script>
