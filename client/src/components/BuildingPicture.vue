<template>
  <div v-if="picture || canWrite" class="building-picture">
    <div v-if="picture && url" class="photo" @keydown.esc="closeDetails">
      <component :is="to ? 'router-link' : 'div'" :to="to" class="photo-image">
        <v-img :src="url" :alt="$t('picture.title')" :height="height" :cover="!attributed || !!licenseUrl" />
      </component>
      <div v-if="attributed" class="photo-footer text-body-small" :class="{ 'photo-footer-overlay': licenseUrl }">
        <div class="photo-credit">
          <button v-if="picture.link" ref="toggle" type="button" class="photo-toggle"
            :aria-expanded="expanded" :aria-label="$t('picture.details')" :title="$t('picture.details')" @click="expanded = !expanded">
            <v-icon size="18">{{ expanded ? 'mdi-chevron-up' : 'mdi-information-outline' }}</v-icon>
          </button>
          <div>
            <a v-if="picture.link" :href="picture.link" target="_blank" rel="noopener noreferrer">{{ picture.credit || $t('picture.source') }}</a>
            <template v-else>{{ picture.credit }}</template>
            <template v-if="picture.license">
              <span v-if="picture.credit || picture.link"> · </span>
              <a v-if="licenseUrl" :href="licenseUrl" target="_blank" rel="noopener noreferrer">{{ picture.license }}</a>
              <template v-else>{{ picture.license }}</template>
            </template>
            <template v-if="shareAlike"> · {{ $t('picture.adapted') }}</template>
            <template v-if="picture.taken">{{ picture.credit || picture.link || picture.license ? ' · ' : '' }}{{ $date(picture.taken) }}</template>
          </div>
        </div>
        <v-expand-transition>
          <div v-if="expanded && picture.link" class="photo-details">
            <a :href="picture.link" target="_blank" rel="noopener noreferrer">{{ picture.link }} <v-icon size="14">mdi-open-in-new</v-icon></a>
          </div>
        </v-expand-transition>
      </div>
    </div>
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
    to: { type: [String, Object], default: undefined },
    condoid: { type: String, required: true },
    target: { type: String, required: true },
    picture: { type: Object, default: undefined },
    search: Boolean,
    canWrite: Boolean,
    height: { type: Number, default: 180 }
  },
  emits: ['change'],
  data: () => ({
    expanded: false,
    url: undefined,
    sending: false,
    showNone: false
  }),
  computed: {
    attributed () {
      return this.picture.credit || this.picture.license || this.picture.link || this.picture.taken
    },
    shareAlike () {
      return this.picture.license === 'CC BY-SA 4.0'
    },
    licenseUrl () {
      // Keep embedded attribution unobstructed for Street View and unknown providers.
      if (this.shareAlike) return 'https://creativecommons.org/licenses/by-sa/4.0/'
      if (this.picture.license === 'Licence Ouverte 2.0') return 'https://github.com/etalab/licence-ouverte/blob/master/LO.md'
      return null
    },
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
    closeDetails () {
      if (!this.expanded) return
      this.expanded = false
      this.$refs.toggle?.focus()
    },
    clear () {
      this.expanded = false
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

<style scoped>
.photo {
  position: relative;
  overflow-wrap: anywhere;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

.photo-image {
  grid-area: 1 / 1;
}

.photo-footer {
  position: relative;
  color: rgb(var(--v-theme-on-secondary));
  background: rgba(var(--v-theme-secondary), 0.84);
  isolation: isolate;
}

.photo-footer-overlay {
  grid-area: 1 / 1;
  align-self: end;
  z-index: 1;
}

.photo-credit {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
}

.photo-toggle {
  background: transparent;
  border: 0;
  color: inherit;
  padding: 0;
}

.photo-toggle::before {
  content: '';
  position: absolute;
  inset: 0;
  cursor: pointer;
}

.photo-credit a, .photo-details {
  position: relative;
}

.photo-footer a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.photo-details {
  padding: 0 10px 6px;
}

@media (prefers-reduced-motion: reduce) {
  .photo-details {
    transition: none !important;
  }
}
</style>
