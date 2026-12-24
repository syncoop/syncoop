<template>
  <v-btn-toggle :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event ?? null)" :disabled="disabled" density="comfortable" variant="outlined" divided>
    <v-btn value="voted" base-color="success" color="success" size="small">{{ $t('meeting.assembly.votefor') }}</v-btn>
    <v-btn value="refused" base-color="error" color="error" size="small">{{ $t('meeting.assembly.voteagainst') }}</v-btn>
    <v-btn value="skipped" size="small">{{ $t('meeting.assembly.voteabsent') }}</v-btn>
  </v-btn-toggle>
</template>
<script>
export default {
  name: 'VoteChoice',
  props: ['modelValue', 'disabled'],
  emits: ['update:modelValue']
}
</script>
