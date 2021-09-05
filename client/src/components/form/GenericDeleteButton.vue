<template>
  <div>
    <div class="d-flex justify-end ma-5">
      <v-btn right="true" color="error" @click="deldiag = true" :disabled="disabled">{{ $t('form.delete.button') }}</v-btn>
    </div>
    <v-dialog v-model="deldiag" width="80vh">
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('form.delete.title') }}</span>
        </v-card-title>
        <v-card-text>
          <p v-html="$t('form.delete.description')"></p>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn color="darken-1" text @click="deldiag = false">
            {{ $t('form.no') }}
          </v-btn>
          <v-btn color="red" text @click="onDelete">
            {{ $t('form.yes') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
<script>
export default {
  props: ['disabled'],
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
