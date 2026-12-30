<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('letter.title') }}</h3>
    <p class="mb-4">{{ $t('letter.help') }}</p>
    <v-card>
      <v-form ref="form" @submit.prevent="$validated($event, create)">
        <v-card-text>
          <v-select v-model="model" :items="items" item-title="label" item-value="value" :label="$t('letter.model')" clearable :disabled="sending" @update:model-value="useModel"></v-select>
          <v-text-field v-model="letter.subject" :label="$t('letter.subject')" maxlength="200" :disabled="sending" :rules="$rules('required', $t('letter.subject'))"></v-text-field>
          <v-textarea v-model="letter.text" :label="$t('letter.text')" rows="10" auto-grow maxlength="10000" :disabled="sending" :rules="$rules('required', $t('letter.text'))" :hint="$t('letter.words', words)" persistent-hint></v-textarea>
          <v-select v-model="letter.people" class="mt-4" :items="people" item-title="label" item-value="key" :label="$t('letter.people')" multiple chips closable-chips :disabled="sending" :rules="$rules('required', $t('letter.people'))">
            <template v-slot:prepend-item><v-list-item :title="$t('letter.all')" prepend-icon="mdi-check-all" @click="letter.people = people.map(({ key }) => key)"></v-list-item></template>
          </v-select>
        </v-card-text>
        <v-progress-linear v-if="sending" indeterminate color="primary"></v-progress-linear>
        <v-card-actions class="flex-wrap">
          <v-btn variant="text" :disabled="sending || !letter.people.length || !letter.subject || !letter.text" @click="previewLetter">{{ $t(letter.people.length > 1 ? 'catalog.first' : 'poster.preview') }}</v-btn>
          <v-btn type="submit" color="primary" variant="text" :disabled="sending">{{ $t('letter.create') }}</v-btn>
          <v-btn variant="text" :disabled="sending || !letter.subject || !letter.text" @click="saveModel">{{ $t('letter.save_model') }}</v-btn>
          <v-btn v-if="own" color="error" variant="text" :disabled="sending" @click="removeModel">{{ $t('letter.remove_model') }}</v-btn>
        </v-card-actions>
      </v-form>
    </v-card>
    <v-dialog :model-value="!!preview" max-width="920" @update:model-value="clearPreview">
      <v-card>
        <iframe :src="preview" :title="letter.subject" style="border:0;width:100%;height:65vh" />
        <v-card-actions>
          <v-btn :href="preview" :download="letter.subject + '.pdf'">{{ $t('poster.download') }}</v-btn>
          <v-btn @click="clearPreview">{{ $t('poster.close') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-card v-if="created.length > 0" class="mt-6">
      <v-card-title>{{ $t('letter.created') }}</v-card-title>
      <Documents :documents="created" />
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import ConnectorService from '@/services/ConnectorService'
import Documents from '@/components/Documents.vue'
import FormDialog from '@/components/FormDialog.vue'
import CondominiumService from '@/services/CondominiumService'
import management from '@/utils/management'

/** Letters written from a template: they are documents, sent like the other ones. */
export default {
  name: 'Letters',
  emits: ['created'],
  beforeUnmount () {
    this.clearPreview()
  },
  mixins: [management],
  components: {
    Documents,
    FormDialog
  },
  data: () => ({
    options: { people: [], models: [], templates: [] },
    model: undefined,
    letter: { subject: '', text: '', people: [] },
    preview: '',
    created: []
  }),
  computed: {
    // The server knows them in both languages
    words () {
      const [name, place, entity] = this.$i18n.locale === 'fr' ? ['{nom}', '{lieu}', '{entite}'] : ['{name}', '{place}', '{entity}']
      return { name, place, entity, date: '{date}' }
    },
    items () {
      const { models, templates } = this.options
      return [...templates.map(({ _id, name }) => ({ value: _id, label: name })), ...models.map(({ key }) => ({ value: key, label: this.$t('letter.models.' + key) }))]
    },
    own () {
      return this.options.templates.find(({ _id }) => _id === this.model)
    },
    people () {
      return this.options.people.map(({ key, name, group }) => ({ key, label: name + ' (' + this.$t('mail.groups.' + group) + ')' }))
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.options = await this.call('get', '/letters')
      } catch (error) {
        this.showError(error)
      }
    },
    useModel (model) {
      const found = this.own || this.options.models.find(({ key }) => key === model)
      if (found) {
        Object.assign(this.letter, { subject: found.subject, text: found.text })
      }
    },
    clearPreview () {
      if (this.preview) URL.revokeObjectURL(this.preview)
      this.preview = ''
    },
    async previewLetter () {
      this.sending = true
      try {
        const file = await ConnectorService.previewDocument(this.condoid, '/generators/letters', { ...this.letter, people: this.letter.people.slice(0, 1) })
        this.preview = URL.createObjectURL(file)
      } catch (error) {
        this.showError(error)
      } finally {
        this.sending = false
      }
    },
    async create () {
      const result = await this.run(() => this.call('post', '/generators/letters/document', this.letter))
      if (result) {
        this.$emit('created')
        this.created = await Promise.all(result.documents.map(document => CondominiumService.getDocument(this.condoid, document)))
      }
    },
    saveModel () {
      const { subject, text } = this.letter
      this.openForm({
        title: this.$t('letter.save_model'), fields: [{ key: 'name', label: this.$t('letter.name'), required: true }], values: { name: this.own?.name },
        save: ({ name }) => this.call(this.own ? 'put' : 'post', '/letters/template' + (this.own ? '/' + this.own._id : ''), { name, subject, text })
      })
    },
    removeModel () {
      this.askDelete(this.own.name, '/letters/template/' + this.own._id, () => {
        this.model = undefined
        return this.refresh()
      })
    }
  }
}
</script>
