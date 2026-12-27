<template>
  <v-card>
    <v-card-title>{{ $t('passkey.title') }}</v-card-title>
    <v-card-text>
      <p class="mb-4">{{ $t('passkey.help') }}</p>
      <v-list v-if="security.passkeys.length > 0" class="mb-2">
        <v-list-item v-for="item in security.passkeys" :key="item._id" prepend-icon="mdi-fingerprint" :title="item.name">
          <v-list-item-subtitle class="text-wrap">{{ $t('passkey.created', { date: $date(item.created) }) }}<template v-if="item.used"> - {{ $t('passkey.used', { date: $date(item.used) }) }}</template><template v-if="item.synced"> - {{ $t('passkey.synced') }}</template></v-list-item-subtitle>
          <template v-slot:append><v-btn variant="text" @click="remove(item)">{{ $t('form.remove') }}</v-btn></template>
        </v-list-item>
      </v-list>
      <v-btn v-if="supported" color="primary" prepend-icon="mdi-plus" @click="add">{{ $t('passkey.add') }}</v-btn>
      <p v-else>{{ $t('passkey.unsupported') }}</p>
      <template v-if="security.passkeys.length > 0">
        <p class="mt-6 mb-2">{{ $t(security.password ? 'passkey.password_help' : 'passkey.password_removed') }}</p>
        <v-btn v-if="security.password" variant="tonal" @click="removePassword">{{ $t('passkey.password_remove') }}</v-btn>
      </template>
    </v-card-text>
    <ProofDialog ref="proof" />
  </v-card>
</template>

<script>
import ProofDialog from '@/components/ProofDialog.vue'
import UserService from '@/services/UserService'
import { isSupported } from '@/utils/passkey'

/** Sign-in without password. `change` asks to read the security again. */
export default {
  name: 'Passkeys',
  components: {
    ProofDialog
  },
  props: {
    security: { type: Object, required: true }
  },
  emits: ['change'],
  data: () => ({
    supported: isSupported()
  }),
  methods: {
    open (options) {
      this.$refs.proof.open({ security: this.security, saved: () => this.$emit('change'), ...options })
    },
    add () {
      this.open({
        title: this.$t('passkey.add'), text: this.$t('passkey.add_help'), fields: [{ key: 'name', label: this.$t('passkey.name'), hint: this.$t('passkey.name_help'), required: true }],
        save: (proof, { name }) => UserService.addPasskey(proof, name)
      })
    },
    remove ({ _id, name }) {
      this.open({ title: name, text: this.$t('passkey.remove_help'), save: proof => UserService.call('post', 'passkey/' + _id + '/remove', proof) })
    },
    removePassword () {
      this.open({ title: this.$t('passkey.password_remove'), text: this.$t(this.security.email ? 'passkey.password_text' : 'passkey.password_text_noemail'), passkey: true, save: proof => UserService.call('post', 'password/remove', proof) })
    }
  }
}
</script>
