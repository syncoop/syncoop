<template>
  <div>
    <p class="mb-3">{{ $t('ag.councilHelp') }}</p>
    <v-autocomplete :model-value="modelValue.person" :items="owners" :item-title="owner => owner.name + (owner.guest ? ' · ' + $t('ag.guestOwner') : '')"
      item-value="_id" clearable :label="$t('ag.councilOwner')" @update:model-value="selectPerson" />
    <v-text-field :model-value="election?.name || modelValue.name" :readonly="!!election?.name" :label="$t('ag.elected')" required @update:model-value="set({ name: $event })" />
    <v-select :model-value="election ? 'member' : modelValue.type" :readonly="!!election" :items="['member', 'chair']"
      :item-title="v => $t('ag.' + v)" :item-value="v => v" :label="$t('ag.role')" @update:model-value="set({ type: $event })" />
    <v-row density="compact">
      <v-col cols="12" sm="6">
        <v-text-field type="date" :model-value="election?.start || modelValue.start" :readonly="!!election" :label="$t('ag.start')" required @update:model-value="set({ start: $event })" />
      </v-col>
      <v-col cols="12" sm="6">
        <v-text-field type="date" :model-value="election?.end || modelValue.end" :readonly="!!election" :min="modelValue.start" :label="$t('ag.end')" required @update:model-value="set({ end: $event })" />
      </v-col>
    </v-row>
  </div>
</template>

<script setup>
const props = defineProps({ modelValue: Object, owners: Array, election: Object })
const emit = defineEmits(['update:modelValue'])
const set = patch => emit('update:modelValue', { ...props.modelValue, ...patch })
function selectPerson (person) {
  const owner = props.owners.find(o => o._id === person)
  set({ person, ...(owner && !props.election?.name && { name: owner.name }) })
}
</script>
