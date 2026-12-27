<template>
  <v-dialog v-model="shown" max-width="660" persistent>
    <v-card>
      <v-card-title class="text-wrap">{{ options.title }}</v-card-title>
      <v-card-text>
        <p v-if="options.text" class="mb-4">{{ options.text }}</p>
        <v-combobox v-if="options.names" v-model="name" :items="options.names" :label="options.nameLabel" :disabled="sending"></v-combobox>
        <SignaturePad v-if="shown" v-model="image" :name="options.names ? name : options.name" :disabled="sending" />
        <v-checkbox v-if="options.agreement" v-model="agreed" :label="options.agreement" :disabled="sending" hide-details></v-checkbox>
      </v-card-text>
      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" :disabled="sending" @click="shown = false">{{ $t('form.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="sending || !image || (!!options.agreement && !agreed) || (!!options.names && !name)" @click="save">{{ $t('sign.confirm') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import SignaturePad from '@/components/SignaturePad.vue'
import UIService from '@/services/UIService'

/** Ask for a drawn signature: `open({ title, text, name, names, nameLabel, agreement, save, saved })`. It only closes once `save` succeeded. */
export default {
  name: 'SignaturePadDialog',
  components: {
    SignaturePad
  },
  data: () => ({
    shown: false,
    sending: false,
    options: {},
    image: undefined,
    name: undefined,
    agreed: false
  }),
  methods: {
    open (options) {
      Object.assign(this, { options, image: undefined, name: options.name, agreed: false, shown: true })
    },
    async save () {
      this.sending = true
      try {
        await this.options.save({ image: this.image, name: this.name, agreed: this.agreed })
        this.shown = false
        await this.options.saved?.()
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
