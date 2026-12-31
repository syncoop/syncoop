<template>
  <div v-if="items.length > min || isActive" class="d-flex flex-wrap ga-4 pa-4 align-center">
    <v-text-field v-model="values.search" :label="$t('form.search')" prepend-inner-icon="mdi-magnify" density="compact" hide-details clearable min-width="200" max-width="360"></v-text-field>
    <v-select v-for="{ key, label, items: choices } in selects" :key="key" v-model="values[key]" :items="choices" item-title="label" item-value="value" :label="label" density="compact" hide-details clearable min-width="160" max-width="260"></v-select>
    <span v-if="isActive" class="text-medium-emphasis" role="status">{{ $t('form.filtered', { count: result.length, total: items.length }) }}</span>
  </div>
</template>

<script>
import { toRaw } from 'vue'
import { matches } from '@/utils/filter'

// Kept until the page is reloaded: the list is the same when the user comes back from one of its items
const memory = new Map()

/** Search and choices above a list: `v-model` is what is left of `items`. */
export default {
  name: 'ListFilter',
  props: {
    scope: String,
    remember: { type: Boolean, default: true },
    modelValue: { type: Array, default: undefined },
    items: { type: Array, required: true },
    /** Texts and numbers of an item where the search looks. */
    texts: { type: Function, required: true },
    /** { key, label, items: [{ value, label }], test: (item, value) => Boolean } */
    selects: { type: Array, default: () => [] },
    /** The short lists need no filter. */
    min: { type: Number, default: 5 }
  },
  emits: ['update:modelValue'],
  data: () => ({
    values: {}
  }),
  computed: {
    chosen () {
      return this.selects.filter(({ key }) => (this.values[key] ?? '') !== '')
    },
    isActive () {
      return !!this.values.search || this.chosen.length > 0
    },
    result () {
      return this.items.filter(item => matches(this.texts(item), this.values.search) && this.chosen.every(({ key, test }) => test(item, this.values[key])))
    }
  },
  watch: {
    result: {
      immediate: true,
      handler (list) {
        // The page draws again with a new list: only when something changed, or it would never end
        if (list.length !== this.modelValue?.length || list.some((item, index) => toRaw(item) !== toRaw(this.modelValue[index]))) {
          this.$emit('update:modelValue', list)
        }
      }
    },
    values: {
      deep: true,
      handler (values) {
        if (this.remember) memory.set(this.name, { ...values })
      }
    }
  },
  created () {
    this.name = this.$route.path + ' ' + (this.scope || this.$parent?.$options.name)
    if (this.remember) this.values = { ...memory.get(this.name) }
  }
}
</script>
