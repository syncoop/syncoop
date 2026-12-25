<template>
  <span>
    <span v-if="address">
    {{ address.street }}<label v-if="address.city">, {{ address.city }}</label><label v-if="full && address.country">, {{ address.country }}</label>
    </span>
  </span>
</template>
<script>
export default {
  props: ['address', 'full']
}
</script>
