<template>
  <v-btn v-if="compact" type="button" variant="text" class="text-medium-emphasis" icon size="small"
    :aria-label="$t('hoa.address_useprofile')" :disabled="disabled" @click="load">
    <v-tooltip activator="parent" location="top">{{ $t('hoa.address_useprofile') }}</v-tooltip>
    <v-icon icon="mdi-map-marker-account-outline"></v-icon>
  </v-btn>
  <v-btn v-else type="button" variant="text" color="primary" class="text-wrap" height="auto" min-height="36" :disabled="disabled" @click="load">{{ $t('hoa.address_useprofile') }}</v-btn>
</template>

<script>
import UIService from '@/services/UIService'
import UserService from '@/services/UserService'

/** Gives the address of the profile of the user, to fill in a form. */
export default {
  name: 'ProfileAddress',
  props: {
    disabled: Boolean,
    compact: Boolean
  },
  emits: ['load'],
  methods: {
    async load () {
      try {
        const address = (await UserService.getProfile()).contact?.address
        if (!address?.street) {
          return UIService.showError(this.$t('hoa.address_noprofile'))
        }
        this.$emit('load', { ...address })
      } catch (error) {
        UIService.showRestError(error)
      }
    }
  }
}
</script>
