<template>
  <v-dialog v-model="shown" :max-width="options.width || 700" :persistent="sending">
    <v-card>
      <v-card-title class="text-wrap">{{ options.title }}</v-card-title>
      <v-form @submit.prevent="$validated($event, save)">
        <v-card-text>
          <p v-if="text" class="mb-4 text-pre-line">{{ text }}</p>
          <div v-for="field in fields" :key="field.key" class="mb-2">
            <DateField v-if="field.type === 'date'" v-model="values[field.key]" :label="field.label" :disabled="sending" :rules="getRules(field)" :clearable="!field.required"></DateField>
            <v-combobox v-else-if="field.type === 'combobox'" v-model="values[field.key]" :items="field.items" :label="field.label" :return-object="false"
              :multiple="field.multiple" :chips="field.multiple" :closable-chips="field.multiple"
              :disabled="sending" :rules="getRules(field)" clearable :hint="field.hint" :persistent-hint="!!field.hint" />
            <v-select v-else-if="field.type === 'select'" v-model="values[field.key]" :label="field.label" :items="field.items" item-title="label" item-value="value"
              :multiple="field.multiple" :chips="field.multiple" :disabled="sending" :rules="getRules(field)" :clearable="!field.required" :hint="field.hint" :persistent-hint="!!field.hint"></v-select>
            <v-checkbox v-else-if="field.type === 'checkbox'" v-model="values[field.key]" :label="field.label" :disabled="sending" :hint="field.hint" :persistent-hint="!!field.hint" density="compact"></v-checkbox>
            <v-textarea v-else-if="field.type === 'textarea'" v-model="values[field.key]" :label="field.label" :disabled="sending" :rules="getRules(field)" :hint="field.hint" :persistent-hint="!!field.hint" :rows="field.rows || 2" auto-grow></v-textarea>
            <template v-else-if="field.type === 'address'">
              <v-list-subheader>{{ field.label }}</v-list-subheader>
              <Address :address="values[field.key]" :sending="sending" :optional="!field.required" />
            </template>
            <Division v-else-if="field.type === 'division'" :condoid="field.condoid" :division="values[field.key]" />
            <PeopleFields v-else-if="field.type === 'people'" v-model="values[field.key]" :label="field.label" :columns="field.columns" :empty="field.empty" :disabled="sending" />
            <v-file-input v-else-if="field.type === 'file'" v-model="files[field.key]" :label="field.label" :accept="field.accept" :multiple="field.multiple" :disabled="sending" :rules="getRules(field)" :hint="field.hint" :persistent-hint="!!field.hint"></v-file-input>
            <v-list-subheader v-else-if="field.type === 'title'">{{ field.label }}</v-list-subheader>
            <p v-else-if="field.type === 'note'" class="text-body-medium text-medium-emphasis mb-4">{{ field.label }}</p>
            <v-text-field v-else v-model="values[field.key]" :label="field.label" :type="isNumber(field) ? 'number' : (['password', 'time', 'datetime-local'].includes(field.type) ? field.type : 'text')" :step="field.step || 0.01" :min="field.min === undefined ? 0 : field.min" :max="field.max"
              :disabled="sending" :rules="getRules(field)" :hint="field.hint" :persistent-hint="!!field.hint" :suffix="field.type === 'money' ? '€' : field.suffix">
              <template v-if="field.hintLink" #message="{ message }">
                {{ message }}
                <a v-if="message === field.hint" :href="field.hintLink.href" target="_blank" rel="noopener noreferrer" @click.stop>{{ field.hintLink.label }}</a>
              </template>
            </v-text-field>
          </div>
          <DuplicateWarning v-if="shown && options.invoice" :condoid="options.invoice.condoid" :values="options.invoice.get(values)" />
        </v-card-text>
        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" :disabled="sending" @click="shown = false">{{ $t(options.confirm ? 'form.no' : 'form.cancel') }}</v-btn>
          <v-btn :color="options.confirm ? 'red' : 'primary'" variant="text" type="submit" :disabled="sending">{{ options.button || $t(options.confirm ? 'form.yes' : 'form.save') }}</v-btn>
        </v-card-actions>
      </v-form>
    </v-card>
  </v-dialog>
</template>

<script>
import DuplicateWarning from '@/components/DuplicateWarning.vue'
import Address from '@/components/form/Address.vue'
import Division from '@/components/form/Division.vue'
import PeopleFields from '@/components/form/PeopleFields.vue'
import UIService from '@/services/UIService'

/**
 * Form described by its fields, opened with `open({ title, text, fields, values, save, saved, confirm, button })`. The fields and the text can
 * be a function of the values, when they depend on them. It only closes once `save` succeeded.
 */
export default {
  name: 'FormDialog',
  components: {
    Address,
    DuplicateWarning,
    Division,
    PeopleFields
  },
  data: () => ({
    shown: false,
    sending: false,
    options: {},
    values: {},
    files: {} // Not in the values, which are copied
  }),
  computed: {
    text () {
      const { text } = this.options
      return typeof text === 'function' ? text(this.values) : text
    },
    fields () {
      const { fields = [] } = this.options
      return typeof fields === 'function' ? fields(this.values) : fields
    }
  },
  watch: {
    values: {
      deep: true,
      handler (values) {
        if (this.shown) this.options.changed?.(values)
      }
    }
  },
  methods: {
    isNumber ({ type }) {
      return type === 'money' || type === 'number'
    },
    getRules ({ required, label }) {
      return required ? this.$rules('required', label) : []
    },
    open (options) {
      this.options = options
      this.values = JSON.parse(JSON.stringify(options.values || {}))
      this.files = {}
      this.shown = true
    },
    async save () {
      this.sending = true
      try {
        // An empty address has only its country
        const values = Object.fromEntries(Object.entries(this.values).map(([key, value]) => [key, this.fields.some(field => field.key === key && field.type === 'address') && !value?.street ? undefined : value]))
        const result = await this.options.save({ ...values, ...this.files })
        this.shown = false
        await this.options.saved?.(result)
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
