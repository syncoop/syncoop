<template>
  <v-dialog v-model="shown" max-width="1000" scrollable persistent>
    <v-card v-if="shown">
      <v-card-title>{{ $t('sci.inspections.type_' + form.type) }}</v-card-title>
      <v-card-text>
        <v-form ref="form" @submit.prevent>
          <DateField v-model="form.date" :label="$t('sci.date')" :rules="$rules('required', $t('sci.date'))"></DateField>
          <v-text-field v-if="form.type === 'out'" v-model="form.address" :label="$t('sci.inspections.address')"></v-text-field>
          <PeopleFields v-model="form.meters" empty :label="$t('sci.inspections.meters')" :columns="[{ key: 'label', label: $t('sci.label'), required: true }, { key: 'value', label: $t('sci.inspections.value') }]" />
          <PeopleFields v-model="form.keys" empty :label="$t('sci.inspections.keys')" :columns="[{ key: 'label', label: $t('sci.label'), required: true }, { key: 'count', label: $t('sci.inspections.count'), type: 'number', required: true }]" />
          <div v-for="(room, index) in form.rooms" :key="index" class="mt-4">
            <div class="d-flex align-center">
              <v-text-field v-model="room.name" :label="$t('sci.inspections.room')" density="compact" :rules="$rules('required', $t('sci.inspections.room'))"></v-text-field>
              <v-btn icon="mdi-delete" variant="text" size="small" :title="$t('form.remove')" @click="form.rooms.splice(index, 1)"></v-btn>
            </div>
            <PeopleFields v-model="room.items" :columns="columns" />
          </div>
          <v-btn class="mt-4" variant="tonal" prepend-icon="mdi-plus" @click="form.rooms.push({ name: '', items: [{ state: 'good' }] })">{{ $t('sci.inspections.room_add') }}</v-btn>
          <PeopleFields v-if="form.furniture" v-model="form.furniture" class="mt-4" empty :label="$t('sci.inspections.furniture')" :columns="[columns[0], { key: 'count', label: $t('sci.inspections.count'), type: 'number', required: true }, ...columns.slice(1)]" />
          <v-textarea v-model="form.note" class="mt-4" :label="$t('sci.note')" rows="2" auto-grow></v-textarea>
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" @click="close">{{ $t('form.cancel') }}</v-btn>
        <v-btn color="primary" variant="text" @click="save">{{ $t('form.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import DateField from '@/components/form/DateField.vue'
import PeopleFields from '@/components/form/PeopleFields.vue'

export default {
  name: 'InspectionDialog',
  components: {
    DateField,
    PeopleFields
  },
  emits: ['save'],
  data: () => ({
    shown: false,
    form: {}
  }),
  computed: {
    columns () {
      return [
        { key: 'label', label: this.$t('sci.label'), required: true },
        { key: 'state', label: this.$t('sci.inspections.state'), required: true, items: ['new', 'good', 'used', 'bad', 'missing'].map(value => ({ value, label: this.$t('sci.inspections.state_' + value) })) },
        { key: 'comment', label: this.$t('sci.inspections.comment') }
      ]
    }
  },
  methods: {
    open (inspection) {
      this.form = JSON.parse(JSON.stringify(inspection))
      this.shown = true
    },
    close () {
      this.shown = false
    },
    async save () {
      if ((await this.$refs.form.validate()).valid) {
        // Without what the server does not know
        const clean = (list, keys) => list.map(item => Object.fromEntries(keys.map(key => [key, item[key] ?? '']).filter(([key, value]) => value !== '' || key === 'label')))
        const { meters, keys, rooms, furniture, ...values } = this.form
        this.$emit('save', {
          ...values, ...(furniture && { furniture: clean(furniture, ['label', 'count', 'state', 'comment']).map(item => ({ ...item, count: Number(item.count) })) }), address: values.address || undefined, note: values.note || undefined, meters: clean(meters, ['label', 'value']), keys: clean(keys, ['label', 'count']).map(key => ({ ...key, count: Number(key.count) })),
          rooms: rooms.map(({ name, items }) => ({ name, items: clean(items, ['label', 'state', 'comment']) }))
        })
      }
    }
  }
}
</script>
