<template>
  <div>
    <AssemblyForm :condoid="$route.params.condoid" />
  </div>
</template>

<script>
import AssemblyForm from '../../components/form/AssemblyForm.vue'

export default {
  name: 'CreateAssembly',
  components: {
    AssemblyForm
  }
}
</script>
