<template>
  <div>
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)" enctype="multipart/form-data">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('docs.upload_title') }}</div>
          </md-card-header>

          <md-card-content>
            <ValidationProvider :name="$t('docs.name')" rules="required" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <label for="name">{{ $t('docs.name') }}</label>
                <md-input name="name" id="name" v-model="form.name" :disabled="sending" />
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>

            <ValidationProvider :name="$t('docs.file')" rules="required" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <label for="file">{{ $t('docs.file') }}</label>
                <md-file name="file" id="file" accept=".pdf" v-model="form.file" @md-change="handleFileSelection" :disabled="sending" />
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>

            <ValidationProvider :name="$t('docs.category')" rules="required" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <label for="type">{{ $t('docs.category') }}</label>
                <md-select name="type" id="type" v-model="form.category">
                  <md-option v-for="category in categories" :key="category" :value="category">{{ $t('docs.categories.' + category) }}</md-option>
                  <md-option value="misc">{{ $t('docs.categories.misc') }}</md-option>
                </md-select>
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>
          </md-card-content>

          <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />

          <md-card-actions>
            <md-button type="submit" class="md-primary" :disabled="sending">{{ $t('docs.upload') }}</md-button>
          </md-card-actions>
        </md-card>

        <md-snackbar :md-active.sync="showSuccess">{{ $t('form.updated') }}</md-snackbar>
        <md-snackbar :md-active.sync="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</md-snackbar>
      </form>
    </ValidationObserver>
  </div>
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
    sending: false
  }),
  mounted: function () {
    CondominiumService.getDocumentsCategories(this.condoid).then(
      (categories) => {
        this.categories = categories
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    handleFileSelection (files) {
      if (files.length > 0) {
        this.file = files[0]
        if (!this.form.name) {
          this.form.name = this.file.name
        }
      } else {
        this.file = null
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
