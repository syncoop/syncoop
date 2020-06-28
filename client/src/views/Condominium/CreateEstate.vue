<template>
  <div>
    <EstateForm :condoid="$route.params.condoid" />
  </div>
</template>

<script>
import EstateForm from '../../components/form/EstateForm.vue'

export default {
  name: 'CreateEstate',
  components: {
    EstateForm
  }
}
</script>
