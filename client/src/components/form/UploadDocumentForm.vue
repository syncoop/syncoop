<template>
  <validation-observer v-slot="{ handleSubmit }">
    <form @submit.prevent="handleSubmit(onSubmit)" enctype="multipart/form-data">
      <v-card>
        <v-card-title>{{ $t('docs.upload_title') }}</v-card-title>

        <v-card-text>
          <validation-provider :name="$t('docs.name')" rules="required" v-slot="{ errors }">
            <v-text-field v-model="form.name" :disabled="sending" :label="$t('docs.name')"
              :error-messages="errors" required></v-text-field>
          </validation-provider>

          <validation-provider :name="$t('docs.file')" rules="required" v-slot="{ errors }">
            <v-file-input v-model="form.file" accept=".pdf" :label="$t('docs.file')" :disabled="sending"
              :error-messages="errors" required @change="handleFileSelection"></v-file-input>
          </validation-provider>

          <validation-provider :name="$t('docs.category')" rules="required" v-slot="{ errors }">
            <v-select v-model="form.category" :label="$t('docs.category')"
              :items="categoryOptions" item-text="label" item-value="value" :error-messages="errors"></v-select>
          </validation-provider>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" text>{{ $t('docs.upload') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
      <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
    </form>
  </validation-observer>
</template>

<script>
import CondominiumService from '../../services/CondominiumService'

export default {
  name: 'UploadDocument',
  props: ['condoid'],
  data: () => ({
    form: {
      name: null,
      file: null,
      category: 'misc'
    },
    categories: [],
    file: null,
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    categoryOptions: []
  }),
  mounted: function () {
    CondominiumService.getDocumentsCategories(this.condoid).then(
      (categories) => {
        this.categories = categories
        categories.forEach((category) => {
          this.categoryOptions.push({ value: category, label: this.$t('docs.categories.' + category) })
        })
        // TODO: move server side?
        this.categoryOptions.push({ value: 'misc', label: this.$t('docs.categories.misc') })
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    handleFileSelection (files) {
      if (Array.isArray()) {
        if (files.length > 0) {
          this.file = files[0]
          if (!this.form.name) {
            this.form.name = this.file.name
          }
        } else {
          this.file = null
        }
      } else {
        this.file = files;
      }
    },
    clearForm () {
      this.file = null
      this.form.name = null
      this.form.file = null
    },
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      const formdata = new FormData()
      formdata.append('name', this.form.name)
      formdata.append('file', this.file)
      formdata.append('category', this.form.category)

      CondominiumService.uploadDocument(this.condoid, formdata).then(
        () => {
          this.showSuccess = true
          this.sending = false
          this.clearForm()
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    }
  }
}
</script>
