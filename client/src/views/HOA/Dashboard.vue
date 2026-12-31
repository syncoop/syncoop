<template>
  <div>
    <h3 class="text-headline-large text-break mb-5">{{ organisation.name }}</h3>
    <Overview :hoaid="$route.params.hoaid" />
    <Condominiums class="mt-6" :key="organisation._id" :hoa="organisation" />
  </div>
</template>
<script>
import Condominiums from '../../components/Condominiums.vue'
import Overview from '../../components/Overview.vue'

export default {
  inject: ['organisation'],
  components: {
    Condominiums,
    Overview
  }
}
</script>
