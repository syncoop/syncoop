<template>
  <v-dialog v-model="show" max-width="900" scrollable>
    <v-card>
      <v-card-title>{{ $t('estate.shares.title') }}</v-card-title>
      <v-card-text>
        <EstateSharesEditor v-if="show" ref="editor" :reference="condoStore.properties.shareTotal" :rows="rows" :missing="missing" :sending="sending" />
      </v-card-text>
      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" :disabled="sending" @click="show = false">{{ $t('form.close') }}</v-btn>
        <v-btn color="primary" variant="text" :disabled="sending" @click="save">{{ $t('form.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import EstateSharesEditor from './EstateSharesEditor.vue'

const fields = ['area', 'fraction', 'resident']

export default {
  name: 'EstateSharesDialog',
  components: { EstateSharesEditor },
  props: ['condoid'],
  emits: ['saved'],
  data: () => ({
    condoStore: useCondoStore(),
    show: false,
    sending: false,
    missing: undefined,
    rows: []
  }),
  methods: {
    /**
     * Open the dialog, with the details of the server error when it is the reason to open it.
     */
    open (error = undefined) {
      this.missing = error && { field: error.field, nums: error.estates.map(estate => estate.num).join(', ') }
      CondominiumService.getEstates(this.condoid).then(
        (estates) => {
          this.rows = estates.map(estate => {
            const contact = estate.refs?.owner?.contact
            const row = { _id: estate._id, num: estate.num, type: estate.type, owner: contact ? contact.firstname + ' ' + contact.lastname : '' }
            // Zero means not filled yet: leave the field empty to show its placeholder
            fields.forEach(field => { row[field] = Number(estate[field]) || null })
            return row
          }).sort((a, b) => a.num - b.num)
          this.show = true
        },
        UIService.showRestError
      )
    },
    save () {
      const total = this.$refs.editor.shareTotal
      if (total !== null && !(total > 0)) return
      this.sending = true
      const shares = this.rows.map(row => ({
        _id: row._id,
        ...Object.fromEntries(fields.map(field => [field, Number(row[field]) || 0]))
      }))
      CondominiumService.updateEstateShares(this.condoid, shares, total).then(
        () => {
          this.sending = false
          this.condoStore.properties.shareTotal = total || undefined
          this.show = false
          this.$emit('saved')
        },
        error => {
          this.sending = false
          UIService.showRestError(error, this.$t('error.form.update'))
        }
      )
    }
  }
}
</script>
