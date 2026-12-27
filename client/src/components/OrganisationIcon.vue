<template>
  <v-avatar :color="look.logo ? undefined : colour" :size="size" :rounded="look.logo ? 'lg' : 'circle'">
    <v-img v-if="look.logo" :src="look.logo" :alt="hoa.name"></v-img>
    <v-icon v-else-if="look.icon" :icon="look.icon" :size="size * 0.6"></v-icon>
    <span v-else class="text-title-medium">{{ initials }}</span>
  </v-avatar>
</template>

<script>
import { getInitials, LOOK_COLOURS } from '@/utils/look'

/** To recognise an organisation: its logo, its icon, or its initials on a colour. */
export default {
  name: 'OrganisationIcon',
  props: {
    hoa: { type: Object, required: true },
    size: { type: Number, default: 48 }
  },
  computed: {
    look () {
      return this.hoa.look || {}
    },
    /** Always the same one for an organisation. */
    colour () {
      const names = Object.keys(LOOK_COLOURS)
      const sum = [...String(this.hoa._id || this.hoa.name || '')].reduce((total, letter) => (total * 31 + letter.charCodeAt(0)) % 9973, 0)
      return LOOK_COLOURS[this.look.colour] || LOOK_COLOURS[names[sum % names.length]]
    },
    initials () {
      return getInitials(this.hoa.name)
    }
  }
}
</script>
