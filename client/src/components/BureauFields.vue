<template>
  <div>
    <v-combobox v-for="key in ['president', 'secretary']" :key="key" :model-value="modelValue[key]" @update:model-value="value => update(key, toText(value))" :items="names" item-title="name" item-value="name" :return-object="false" :label="$t('meeting.assembly.' + key)"
      :hint="$t('meeting.assembly.names_help')" persistent-hint :rules="[isShort]" clearable :disabled="disabled" class="mb-3">
      <template v-slot:item="{ props, item }"><v-list-item v-bind="props" :subtitle="getGroup(item)"></v-list-item></template>
    </v-combobox>
    <v-combobox :model-value="scrutineers" @update:model-value="values => update('scrutineers', values.map(toText).filter(Boolean).join(', '))" :items="names" item-title="name" item-value="name" :return-object="false" multiple chips closable-chips :label="$t('meeting.assembly.scrutineers')"
      :hint="$t('meeting.assembly.names_help')" persistent-hint :rules="[values => isShort(values.join(', '))]" :disabled="disabled">
      <template v-slot:item="{ props, item }"><v-list-item v-bind="props" :subtitle="getGroup(item)"></v-list-item></template>
    </v-combobox>
  </div>
</template>

<script>
/** Chair, secretary and scrutineers of an assembly: chosen among the participants and the managers, or typed. */
export default {
  name: 'BureauFields',
  props: {
    modelValue: { type: Object, required: true }, // { president, secretary, scrutineers }, as texts
    names: { type: Array, default: () => [] },
    disabled: Boolean
  },
  emits: ['update:modelValue'],
  computed: {
    scrutineers () {
      return String(this.modelValue.scrutineers || '').split(',').map(name => name.trim()).filter(Boolean)
    }
  },
  methods: {
    toText (value) {
      return String((typeof value === 'object' ? value?.name : value) ?? '').trim()
    },
    isShort (value) {
      return String(value ?? '').length <= 200 || this.$t('meeting.assembly.names_long')
    },
    getGroup (item) {
      const name = typeof item === 'string' ? item : item.raw?.name || item.name || item.value
      const group = this.names.find(person => person.name === name)?.group
      return group && this.$t('meeting.assembly.names_groups.' + group)
    },
    update (key, value) {
      this.$emit('update:modelValue', { ...this.modelValue, [key]: value })
    }
  }
}
</script>
