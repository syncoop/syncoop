<template>
  <span>
    {{ address.street }},
    {{ address.city }}
  </span>
</template>
<script>
export default {
  props: ['address']
}
</script>
