<template>
  <div>
    <h3 class="text-headline-large text-break mb-5">{{ organisation.name }}</h3>
    <Office v-if="organisation.profile === 'professional'" :key="$route.params.hoaid" :hoa="$route.params.hoaid" />
    <Overview :hoaid="$route.params.hoaid" />
    <Condominiums class="mt-6" :key="organisation._id" :hoa="organisation" />
  </div>
</template>
<script>
import Condominiums from '../../components/Condominiums.vue'
import Office from './Office.vue'
import Overview from '../../components/Overview.vue'

export default {
  inject: ['organisation'],
  components: {
    Office,
    Condominiums,
    Overview
  }
}
</script>
