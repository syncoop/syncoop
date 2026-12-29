<template>
  <template v-if="allowed || personal">
    <v-btn variant="text" color="primary" size="small" prepend-icon="mdi-lock-outline"
      :aria-label="title" @click="shown = true">
      {{ $t('docs.private.title') }} <span v-if="allowed" class="ms-1">({{ items.length }})</span>
    </v-btn>
    <v-dialog v-model="shown" scrollable max-width="620">
      <v-card>
        <v-card-title class="text-wrap">{{ title }}</v-card-title>
        <v-card-text v-if="!allowed">
          <p>{{ $t('docs.private.' + reason) }}</p>
          <v-btn v-if="reason === 'ownerAccess' || reason === 'loanAccess'" class="mt-4" variant="outlined" @click="shown = false; $emit('owners')">
            {{ $t('sci.owner.owners') }}
          </v-btn>
        </v-card-text>
        <v-card-text v-else>
          <v-alert type="info" variant="tonal" density="compact" class="mb-3">{{ $t('docs.private.help') }}</v-alert>
          <p v-if="!items.length" class="my-4">{{ $t('docs.private.' + kind) }}</p>
          <PrivateFileList v-else :condoid="target.condo" :items="items" :editable="editable" @change="$emit('change')" />
        </v-card-text>
        <v-card-actions class="flex-wrap">
          <v-btn variant="text" @click="shown = false">{{ $t('form.close') }}</v-btn>
          <v-spacer />
          <v-btn v-if="editable" color="primary" prepend-icon="mdi-paperclip" @click="add">{{ $t('docs.private.add') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <FormDialog ref="dialog" />
  </template>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import SCIService from '@/services/SCIService'
import PrivateFileList from './PrivateFileList.vue'
import { useCondoStore } from '@/store/condo'

export default {
  name: 'PrivateFiles',
  components: { FormDialog, PrivateFileList },
  props: {
    files: Object,
    kind: { type: String, required: true },
    target: { type: Object, required: true }
  },
  emits: ['change', 'owners'],
  data: () => ({ shown: false }),
  computed: {
    personal () {
      return useCondoStore().isOwner
    },
    allowed () {
      return !!this.files?.[this.kind]?.includes(this.target._id)
    },
    reason () {
      if (!this.files) return 'unavailable'
      if (this.kind === 'loan') return 'loanAccess'
      return this.target.link ? 'lotAccess' : 'ownerAccess'
    },
    editable () {
      return this.allowed && useCondoStore().canParticipate
    },
    items () {
      return this.files.items.filter(item => item.kind === this.kind && item.target === this.target._id)
    },
    path () {
      return '/private-files/' + this.kind + '/' + this.target._id
    },
    title () {
      return this.$t('docs.private.title') + ' · ' + this.target.label
    }
  },
  methods: {
    category (key) {
      return this.$t('docs.private.' + key)
    },
    add () {
      const categories = this.kind === 'property' ? ['deed', 'energy', 'other'] : ['contract', 'schedule', 'other']
      this.$refs.dialog.open({
        title: this.$t('docs.private.add'),
        fields: [
          { type: 'select', key: 'category', label: this.$t('docs.category'), items: categories.map(value => ({ value, label: this.category(value) })), required: true },
          { type: 'file', key: 'file', label: this.$t('docs.file'), accept: '.pdf,.docx,.xlsx,.odt,.ods,image/jpeg,image/png', hint: this.$t('docs.formats'), required: true },
          { key: 'name', label: this.$t('docs.name'), hint: this.$t('docs.private.filename') }
        ],
        values: { category: categories[0] },
        save: ({ file, category, name }) => {
          const selected = Array.isArray(file) ? file[0] : file
          const body = new FormData()
          body.append('file', selected)
          body.append('category', category)
          body.append('name', name?.trim() || selected.name.replace(/\.[^.]+$/, '').slice(0, 150))
          return SCIService.post(this.target.condo, this.path, body)
        },
        saved: () => this.$emit('change')
      })
    }
  }
}
</script>
