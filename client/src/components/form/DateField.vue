<template>
  <v-date-input :model-value="date" :label="label" :disabled="disabled" :rules="rules" :clearable="clearable"
    prepend-icon="mdi-calendar" hide-actions @update:model-value="onChange"></v-date-input>
</template>

<script>
/**
 * Date picker working with `YYYY-MM-DD` strings, without any time zone conversion.
 */
export default {
  name: 'DateField',
  props: {
    modelValue: { type: String, default: undefined },
    label: { type: String, default: undefined },
    disabled: Boolean,
    clearable: Boolean,
    rules: { type: Array, default: () => [] }
  },
  emits: ['update:modelValue'],
  computed: {
    date () {
      if (!this.modelValue) {
        return null
      }
      const [year, month, day] = this.modelValue.substring(0, 10).split('-').map(Number)
      return new Date(year, month - 1, day)
    }
  },
  methods: {
    onChange (value) {
      if (!value) {
        this.$emit('update:modelValue', undefined)
        return
      }
      const pad = number => String(number).padStart(2, '0')
      this.$emit('update:modelValue', [value.getFullYear(), pad(value.getMonth() + 1), pad(value.getDate())].join('-'))
    }
  }
}
</script>
