<template>
  <div>
    <p class="my-4">{{ $t('sharekey.description') }}</p>
    <v-table v-if="keys.length > 0" density="compact">
      <tbody>
        <tr v-for="key in keys" :key="key._id">
          <td><strong>{{ key.label }}</strong><div v-if="key.building" class="text-medium-emphasis">{{ $t('sharekey.automatic') }}</div></td>
          <td>{{ describe(key) }}</td>
          <td class="text-right" v-if="!readOnly">
            <template v-if="!key.building">
              <v-btn icon="mdi-pencil" variant="text" size="small" :title="$t('form.edit')" @click="open(key)"></v-btn>
              <v-btn icon="mdi-delete" variant="text" size="small" :title="$t('form.remove')" @click="askRemoval(key)"></v-btn>
            </template>
          </td>
        </tr>
      </tbody>
    </v-table>
    <p v-else class="text-medium-emphasis">{{ $t('sharekey.empty') }}</p>
    <v-btn v-if="!readOnly" class="mt-4" color="primary" :disabled="items.length === 0" @click="open()">{{ $t('form.add') }}</v-btn>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'

/** Named ways to share an expense between some estates, or some properties of an SCI: `items` is the list of `{ _id, label }`. */
export default {
  name: 'ShareKeys',
  components: {
    FormDialog
  },
  props: {
    condoid: { type: String, required: true },
    items: { type: Array, required: true },
    readOnly: Boolean
  },
  data: () => ({
    keys: []
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    refresh () {
      return SCIService.getShareKeys(this.condoid).then((keys) => {
        this.keys = keys
      }, UIService.showRestError)
    },
    describe ({ shares }) {
      return shares.map(({ item, value }) => (this.items.find(({ _id }) => _id === item)?.label ?? '?') + ': ' + value).join(', ')
    },
    open (key = undefined) {
      this.$refs.dialog.open({
        title: this.$t('sharekey.title'),
        text: this.$t('sharekey.help'),
        fields: [
          { key: 'label', label: this.$t('sharekey.label'), required: true },
          ...this.items.map(({ _id, label }) => ({ key: _id, label, type: 'number' }))
        ],
        values: { label: key?.label, ...Object.fromEntries((key?.shares || []).map(({ item, value }) => [item, value])) },
        save: ({ label, ...values }) => SCIService.saveShareKey(this.condoid, {
          _id: key?._id, label, shares: this.items.filter(({ _id }) => Number(values[_id]) > 0).map(({ _id }) => ({ item: _id, value: Number(values[_id]) }))
        }),
        saved: () => this.refresh()
      })
    },
    askRemoval ({ _id, label }) {
      this.$refs.dialog.open({
        title: this.$t('form.delete.title'), text: this.$t('sci.removal', { name: label }), confirm: true, save: () => SCIService.removeShareKey(this.condoid, _id), saved: () => this.refresh()
      })
    }
  }
}
</script>
