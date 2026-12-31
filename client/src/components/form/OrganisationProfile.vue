<template>
  <v-select v-model="form.profile" :disabled="disabled" :label="$t('hoa.profile')" :items="profiles" @update:model-value="change" />
  <template v-if="form.profile === 'professional'">
    <v-text-field v-model.trim="form.siren" :disabled="disabled" label="SIREN" inputmode="numeric" maxlength="9" :rules="[value => /^\d{9}$/.test(value) || $t('hoa.siren_help')]" required />
    <v-select v-if="creating" v-model="form.activities" :items="options(activities, name)" :disabled="disabled" chips multiple :label="name('activities')" :rules="[v => !!v?.length || name('activities')]" />
  </template>
</template>
<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { options } from '@/views/HOA/officeText'
import { useAgency, activities } from '@/views/HOA/agency'
const props = defineProps({ disabled: Boolean, creating: Boolean })
const form = defineModel({ type: Object, required: true })
const { t } = useI18n()
const { name } = useAgency()
const profiles = computed(() => options(['unspecified', 'personal', 'professional', 'volunteer', 'cooperative', 'other'], key => t('hoa.profiles.' + key)))
function change (value) {
  if (value !== 'professional') {
    delete form.value.siren
    delete form.value.activities
  } else if (props.creating) form.value.activities = ['syndic']
}
</script>
