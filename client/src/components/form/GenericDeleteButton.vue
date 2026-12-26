<template>
  <div>
    <div class="d-flex justify-end ma-5">
      <v-btn color="error" @click="deldiag = true" :disabled="disabled">{{ label || $t('form.delete.button') }}</v-btn>
    </div>
    <v-dialog v-model="deldiag" max-width="600">
      <v-card>
        <v-card-title>
          <span class="text-headline-small">{{ label || $t('form.delete.title') }}</span>
        </v-card-title>
        <v-card-text>
          <p v-if="text">{{ text }}</p>
          <p v-else v-html="$t('form.delete.description')"></p>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="deldiag = false">
            {{ $t('form.no') }}
          </v-btn>
          <v-btn color="red" variant="text" @click="onDelete">
            {{ $t('form.yes') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
<script>
export default {
  // With another label and text, for what is not really a removal
  props: ['disabled', 'label', 'text'],
  emits: ['delete'],
  data: () => ({
    deldiag: false
  }),
  methods: {
    onDelete () {
      this.deldiag = false
      this.$emit('delete')
    }
  }
}
</script>
