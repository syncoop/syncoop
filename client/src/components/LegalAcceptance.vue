<template>
  <div>
    <v-checkbox v-model="accepted" :label="label || $t('legal.accept_' + name)" :disabled="disabled" :rules="optional ? [] : [value => !!value || $t('legal.required')]" hide-details="auto"></v-checkbox>
    <div class="ml-10 mb-2">
      <router-link v-for="link in links" :key="link" :to="'/' + link" target="_blank" class="mr-4">{{ $t('menu.' + link) }}</router-link>
    </div>
  </div>
</template>

<script>
import { versions } from '@/plugins/legal'

/** The value is the version which is accepted: the server keeps it as a proof. */
export default {
  name: 'LegalAcceptance',
  props: {
    modelValue: { type: String, default: undefined },
    name: { type: String, required: true },
    label: { type: String, default: undefined }, // Instead of the usual text
    links: { type: Array, required: true },
    optional: Boolean,
    disabled: Boolean
  },
  emits: ['update:modelValue'],
  computed: {
    accepted: {
      get () {
        return !!this.modelValue
      },
      set (value) {
        this.$emit('update:modelValue', value ? versions[this.name] : undefined)
      }
    }
  }
}
</script>
