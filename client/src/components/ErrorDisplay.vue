<template>
  <div>
    {{ error.title }}
    <v-snackbar v-model="error.show">
      <div v-if="error.title">{{ error.title }}</div>
      {{ error.message }}
      <v-btn text dark @click="close">{{ $t('form.close') }}</v-btn>
    </v-snackbar>
  </div>
</template>

<script>
export default {
  computed: {
    error () {
      return this.$store.state.ui.error
    }
  },
  methods: {
    close () {
      this.$store.dispatch('ui/closeError')
    }
  }
}
</script>
