<template>
  <v-btn variant="text" color="primary" class="text-wrap" height="auto" min-height="36" :disabled="disabled" @click="load">{{ $t('hoa.address_useprofile') }}</v-btn>
</template>

<script>
import UIService from '@/services/UIService'
import UserService from '@/services/UserService'

/** Gives the address of the profile of the user, to fill in a form. */
export default {
  name: 'ProfileAddress',
  props: {
    disabled: Boolean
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
