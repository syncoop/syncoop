<template>
  <div>
    <v-text-field v-if="overview && (items.length > 1 || search)" v-model="search" :label="$t('form.search')"
      prepend-inner-icon="mdi-magnify" density="compact" hide-details clearable class="mb-2" />
    <p v-if="!visible.length" class="my-4">{{ $t('form.nodata') }}</p>
    <v-list v-else>
      <v-list-item v-for="item in visible" :key="item._id" :title="item.name">
        <v-list-item-subtitle v-if="overview" class="text-wrap">{{ source(item) }}</v-list-item-subtitle>
        <v-list-item-subtitle class="text-wrap">{{ category(item) }} &middot; {{ $date(item.created) }} &middot; {{ item.filetype.toUpperCase() }}</v-list-item-subtitle>
        <template #append>
          <v-btn icon="mdi-download" size="small" variant="text" :loading="busy === item._id"
            :title="$t('docs.private.download', { name: item.name })" @click="saveFile(item)" />
          <v-btn v-if="editable" icon="mdi-delete-outline" size="small" variant="text" color="error"
            :title="$t('form.remove') + ' ' + item.name" @click="remove(item)" />
        </template>
      </v-list-item>
    </v-list>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'
import { download } from '@/utils/download'
import { matches } from '@/utils/filter'

export default {
  name: 'PrivateFileList',
  components: { FormDialog },
  props: {
    condoid: { type: String, required: true },
    items: { type: Array, required: true },
    overview: Boolean,
    editable: Boolean
  },
  emits: ['change'],
  data: () => ({ busy: undefined, search: '' }),
  computed: {
    visible () {
      return this.search ? this.items.filter(item => matches([item.name, this.category(item), this.source(item), item.filetype], this.search)) : this.items
    }
  },
  methods: {
    category (item) {
      return this.$t('docs.private.' + item.category)
    },
    source (item) {
      return this.$t('sci.' + item.kind) + ' - ' + item.targetLabel
    },
    path (item) {
      return '/private-files/' + item.kind + '/' + item.target + '/' + item._id
    },
    async saveFile (item) {
      this.busy = item._id
      try {
        const blob = await SCIService.getFile(this.condoid, this.path(item))
        const name = item.name.replace(/[\\/]/g, '-')
        download(name.toLowerCase().endsWith('.' + item.filetype) ? name : name + '.' + item.filetype, blob, blob.type)
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.busy = undefined
      }
    },
    remove (item) {
      this.$refs.dialog.open({
        title: this.$t('form.delete.title'), text: this.$t('sci.removal', { name: item.name }), confirm: true,
        save: () => SCIService.remove(this.condoid, this.path(item)),
        saved: () => this.$emit('change')
      })
    }
  }
}
</script>
