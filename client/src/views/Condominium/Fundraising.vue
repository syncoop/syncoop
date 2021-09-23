<template>
  <div>
    <FundraisingForm :condoid="$route.params.condoid" :fundraisingid="$route.params.fundraisingid" />
  </div>
</template>

<script>
import FundraisingForm from '../../components/form/FundraisingForm.vue'

export default {
  name: 'Fundraising',
  components: {
    FundraisingForm
  }
}
</script>
