<template>
  <v-form ref="form" @submit.prevent="$validated($event, onSubmit)">
    <v-card>
      <v-card-title>{{ $t('docs.upload_title') }}</v-card-title>

      <v-card-text>
        <v-text-field v-model="form.name" :disabled="sending" :label="$t('docs.name')"
          :rules="$rules('required', $t('docs.name'))" required></v-text-field>

        <v-file-input v-model="form.file" accept=".pdf,.docx,.xlsx,.odt,.ods,image/jpeg,image/png" :label="$t('docs.file')" :disabled="sending"
          :hint="$t('docs.formats')" persistent-hint :rules="$rules('required', $t('docs.file'))" required @update:model-value="handleFileSelection"></v-file-input>

        <v-select v-model="form.category" :label="$t('docs.category')"
          :items="categoryOptions" item-title="label" item-value="value" :rules="$rules('required', $t('docs.category'))"
          @update:model-value="setCategory"></v-select>
        <v-combobox v-model="tags" :items="options" :return-object="false" multiple chips closable-chips
          :disabled="sending" :label="$t('docs.tags')" :hint="$t('docs.tags_help')" persistent-hint class="mb-3" />
        <DateField v-model="effective" :label="$t('docs.effective')" clearable :disabled="sending" />
        <v-checkbox v-model="limited" :label="$t('docs.readers_limited')" :disabled="sending" density="compact" hide-details></v-checkbox>
        <v-select v-if="limited" v-model="readers" :items="members" item-title="name" item-value="_id" :label="$t('docs.readers')" multiple chips :disabled="sending" :hint="$t('docs.readers_help')" persistent-hint></v-select>
      </v-card-text>

      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

      <v-card-actions>
        <v-btn v-if="initialTag" :disabled="sending" @click="$emit('cancel')">{{ $t('form.cancel') }}</v-btn>
        <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('docs.upload') }}</v-btn>
      </v-card-actions>
    </v-card>

    <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
  </v-form>
</template>

<script>
import BankService from '../../services/BankService'
import { useCondoStore } from '@/store/condo'
import { tagOptions, tagsOf } from '@/utils/documentTags'
import CondominiumService from '../../services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'UploadDocument',
  props: ['condoid', 'documents', 'initialTag'],
  emits: ['uploaded', 'cancel'],
  computed: {
    options () {
      return tagOptions(useCondoStore(), this.documents || [], this.$t)
    }
  },
  data: () => ({
    tags: [],
    effective: undefined,
    form: {
      name: null,
      file: null,
      category: 'misc'
    },
    categories: [],
    file: null,
    showSuccess: false,
    sending: false,
    limited: false,
    readers: [],
    members: [],
    categoryOptions: []
  }),
  watch: {
    tags (tags, previous) {
      if (tags.includes('shareholders_agreement') && !previous.includes('shareholders_agreement')) this.limited = true
    }
  },
  mounted: function () {
    if (this.initialTag) {
      this.tags = [this.initialTag]
      if (this.initialTag === 'condominium_rules') this.form.category = this.initialTag
    }
    BankService.call(this.condoid, 'get', '/document/readers').then(members => { this.members = members }, UIService.showRestError)
    CondominiumService.getDocumentsCategories(this.condoid).then(
      (categories) => {
        this.categories = categories
        categories.forEach((category) => {
          this.categoryOptions.push({ value: category, label: this.$t('docs.categories.' + category) })
        })
        // TODO: move server side?
        this.categoryOptions.push({ value: 'misc', label: this.$t('docs.categories.misc') })
      },
      UIService.showRestError
    )
  },
  methods: {
    setCategory (category) {
      this.tags = [...new Set([...this.tags, ...tagsOf({ category })])]
    },
    handleFileSelection (files) {
      this.file = (Array.isArray(files) ? files[0] : files) || null
      if (this.file && !this.form.name) {
        this.form.name = this.file.name
      }
    },
    clearForm () {
      this.tags = []
      this.form.category = 'misc'
      this.effective = undefined
      this.file = null
      this.form.name = null
      this.form.file = null
      this.limited = false
      this.readers = []
      // The empty fields are not errors
      this.$nextTick(() => this.$refs.form?.resetValidation())
    },
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      const formdata = new FormData()
      formdata.append('name', this.form.name)
      formdata.append('file', this.file)
      formdata.append('category', this.form.category)
      formdata.append('tags', JSON.stringify(this.tags))
      if (this.effective) formdata.append('effective', this.effective)
      if (this.limited) {
        formdata.append('readers', JSON.stringify(this.readers))
      }

      CondominiumService.uploadDocument(this.condoid, formdata).then(
        () => {
          this.showSuccess = true
          this.sending = false
          this.clearForm()
          this.$emit('uploaded')
        },
        error => {
          UIService.showRestError(error, this.$t('error.form.update'))
          this.sending = false
        }
      )
    }
  }
}
</script>
