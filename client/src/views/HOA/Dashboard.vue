<template>
  <div>
    <h1>{{ $t('hoa.title') }} {{ $t('menu.dashboard') }}</h1>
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
