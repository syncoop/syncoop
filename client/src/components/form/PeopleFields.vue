<template>
  <div>
    <v-list-subheader>{{ label }}</v-list-subheader>
    <v-row v-for="(person, index) in modelValue" :key="index" density="compact" class="align-center">
      <v-col v-for="column in columns" :key="column.key" cols="12" sm>
        <v-select v-if="column.items" v-model="person[column.key]" :label="column.label" :items="column.items" item-title="label" item-value="value" :disabled="disabled"
          :rules="column.required ? $rules('required', column.label) : []" density="compact"></v-select>
        <v-text-field v-else v-model="person[column.key]" :label="column.label" :type="column.type || 'text'" :min="column.type === 'number' ? 0 : undefined" :step="column.step || 1" :disabled="disabled"
          :rules="column.required ? $rules('required', column.label) : []" density="compact"></v-text-field>
      </v-col>
      <v-col cols="auto">
        <slot name="actions" :person="person" />
        <v-btn icon="mdi-delete" variant="text" size="small" :title="$t('form.remove')" :disabled="disabled || modelValue.length === (empty ? 0 : 1)" @click="$emit('update:modelValue', modelValue.toSpliced(index, 1))"></v-btn>
      </v-col>
    </v-row>
    <v-btn variant="text" size="small" prepend-icon="mdi-plus" :disabled="disabled" @click="$emit('update:modelValue', [...modelValue, {}])">{{ $t('form.add') }}</v-btn>
    <slot name="after-add" />
  </div>
</template>

<script>
/** Editable list of people, or of other values, with at least one. */
export default {
  name: 'PeopleFields',
  props: {
    modelValue: { type: Array, default: () => [{}] },
    label: { type: String, default: undefined },
    columns: { type: Array, required: true },
    disabled: Boolean,
    empty: Boolean // The list can be empty
  },
  emits: ['update:modelValue']
}
</script>
