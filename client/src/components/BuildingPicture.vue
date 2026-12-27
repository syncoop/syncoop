<template>
  <div v-if="picture || canWrite" class="building-picture">
    <template v-if="picture && url">
      <v-img :src="url" :alt="$t('picture.title')" :height="height" cover></v-img>
      <p v-if="picture.credit" class="text-body-small px-4 pt-1">
        <a v-if="picture.link" :href="picture.link" target="_blank" rel="noopener noreferrer">{{ picture.credit }}</a><template v-else>{{ picture.credit }}</template><template v-if="picture.license"> - {{ picture.license }}</template><template v-if="picture.taken"> - {{ $date(picture.taken) }}</template>
      </p>
    </template>
    <div v-if="canWrite" class="px-2 pt-1">
      <v-btn size="small" variant="text" prepend-icon="mdi-camera" :disabled="sending" @click="upload">{{ $t(picture ? 'picture.replace' : 'picture.add') }}</v-btn>
      <v-btn v-if="search" size="small" variant="text" prepend-icon="mdi-magnify" :loading="sending" @click="find">{{ $t(picture ? 'picture.other' : 'picture.search') }}</v-btn>
      <v-btn v-if="picture" size="small" variant="text" prepend-icon="mdi-delete" :disabled="sending" @click="remove">{{ $t('form.remove') }}</v-btn>
    </div>
    <FormDialog v-if="canWrite" ref="dialog" />
    <v-snackbar v-model="showNone">{{ $t('picture.none') }}</v-snackbar>
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import BankService from '@/services/BankService'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

/** Picture of a building or of a property, with its author. The managers can add, replace or remove it. `change` asks to read the list again. */
export default {
  name: 'BuildingPicture',
  components: {
    FormDialog
  },
  props: {
    condoid: { type: String, required: true },
    target: { type: String, required: true },
    picture: { type: Object, default: undefined },
    search: Boolean,
    canWrite: Boolean,
    height: { type: Number, default: 180 }
  },
  emits: ['change'],
  data: () => ({
    url: undefined,
    sending: false,
    showNone: false
  }),
  computed: {
    path () {
      return '/picture/' + this.target
    },
    version () {
      return this.picture && this.target + this.picture.checked
    }
  },
  watch: {
    version: {
      immediate: true,
      handler: 'load'
    }
  },
  unmounted: function () {
    this.clear()
  },
  methods: {
    clear () {
      URL.revokeObjectURL(this.url)
      this.url = undefined
    },
    async load () {
      const { version } = this
      this.clear()
      if (version) {
        try {
          const content = await ConnectorService.getFile(this.condoid, this.path)
          if (version === this.version) {
            this.url = URL.createObjectURL(content)
          }
        } catch {
          // The page is complete without it
        }
      }
    },
    upload () {
      this.$refs.dialog.open({
        title: this.$t('picture.title'), text: this.$t('picture.upload_help'), fields: [{ key: 'file', type: 'file', label: this.$t('picture.file'), accept: 'image/jpeg,image/png', required: true }],
        save: ({ file }) => BankService.upload(this.condoid, this.path, file, {}, 'put'), saved: () => this.$emit('change')
      })
    },
    async find () {
      this.sending = true
      try {
        const { state } = await ConnectorService.call(this.condoid, 'post', this.path + '/search')
        this.showNone = state === 'none'
        this.$emit('change')
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    },
    async remove () {
      try {
        await ConnectorService.call(this.condoid, 'delete', this.path)
        this.$emit('change')
      } catch (error) {
        UIService.showRestError(error)
      }
    }
  }
}
</script>
