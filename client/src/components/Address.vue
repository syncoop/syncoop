<template>
  <span>
    <span>
    {{ address.street }}, {{ address.city }}<label v-if="full">, {{ address.country }}</label>
    </span>
  </span>
</template>
<script>
export default {
  props: ['address', 'full']
}
</script>
