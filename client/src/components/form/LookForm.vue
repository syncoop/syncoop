<template>
  <v-card class="mt-4">
    <v-card-title>{{ $t('look.title') }}</v-card-title>
    <v-card-text>
      <p class="mb-4">{{ $t('look.help') }}</p>
      <OrganisationIcon class="mb-4" :hoa="{ ...hoa, look: { ...look, logo } }" :size="64" />
      <div class="mb-1">{{ $t('look.colour') }}</div>
      <div class="d-flex flex-wrap ga-2 mb-4">
        <v-btn v-for="(value, name) in colours" :key="name" icon size="small" :color="value" :aria-label="$t('look.colours.' + name)" :aria-pressed="look.colour === name" @click="look.colour = name"><v-icon v-if="look.colour === name" icon="mdi-check"></v-icon></v-btn>
      </div>
      <div class="mb-1">{{ $t('look.icon') }}</div>
      <div class="d-flex flex-wrap ga-2 mb-4">
        <v-btn :variant="look.icon ? 'text' : 'tonal'" :aria-pressed="!look.icon" @click="look.icon = undefined">{{ $t('look.initials') }}</v-btn>
        <v-btn v-for="(icon, index) in icons" :key="icon" icon size="small" :variant="look.icon === icon ? 'tonal' : 'text'" :aria-label="$t('look.icon') + ' ' + (index + 1)" :aria-pressed="look.icon === icon" @click="look.icon = icon"><v-icon :icon="icon"></v-icon></v-btn>
      </div>
      <v-file-input v-model="file" :label="$t('look.logo')" :hint="$t('look.logo_help')" persistent-hint accept="image/jpeg,image/png" :disabled="sending"></v-file-input>
      <v-checkbox v-if="hoa.look?.logo && !file" v-model="remove" :label="$t('look.remove')" density="compact" hide-details></v-checkbox>
    </v-card-text>
    <v-card-actions>
      <v-btn color="primary" variant="text" :disabled="sending" @click="save">{{ $t('form.update.button') }}</v-btn>
    </v-card-actions>
    <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
  </v-card>
</template>

<script>
import OrganisationIcon from '@/components/OrganisationIcon.vue'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'
import { LOOK_COLOURS, LOOK_ICONS } from '@/utils/look'

/** How an organisation is shown in the lists. */
export default {
  name: 'LookForm',
  components: {
    OrganisationIcon
  },
  props: {
    hoa: { type: Object, required: true }
  },
  emits: ['change'],
  data () {
    return { look: { colour: this.hoa.look?.colour, icon: this.hoa.look?.icon }, file: undefined, remove: false, preview: undefined, sending: false, showSuccess: false, colours: LOOK_COLOURS, icons: LOOK_ICONS }
  },
  computed: {
    logo () {
      return this.preview || (this.remove ? undefined : this.hoa.look?.logo)
    }
  },
  watch: {
    file (file) {
      this.clear()
      this.preview = file ? URL.createObjectURL(file) : undefined
    }
  },
  unmounted: function () {
    this.clear()
  },
  methods: {
    clear () {
      URL.revokeObjectURL(this.preview)
      this.preview = undefined
    },
    async save () {
      this.sending = true
      try {
        this.$emit('change', await HOAService.setLook(this.hoa._id, { ...this.look, remove: this.remove }, this.file))
        this.file = undefined
        this.remove = false
        this.showSuccess = true
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    }
  }
}
</script>
