<template>
  <div>
    <EstatesetForm :condoid="$route.params.condoid" />
  </div>
</template>

<script>
import EstatesetForm from '../../components/form/EstatesetForm.vue'

export default {
  name: 'CreateEstateset',
  components: {
    EstatesetForm
  }
}
</script>
