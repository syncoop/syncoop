<template>
  <FormDialog ref="dialog" />
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import UIService from '@/services/UIService'
import UserService from '@/services/UserService'
import { isCanceled } from '@/utils/passkey'

/**
 * Asks who it is before a change of the security: the password, with the code of the second step, or a passkey for an account without password.
 * `open({ title, text, fields, security, save, saved })`, with the first `values`, where `save` gets the proof and the values of the other fields.
 */
export default {
  name: 'ProofDialog',
  components: {
    FormDialog
  },
  methods: {
    async open ({ title, text, fields = [], values = {}, security: { password, twofactor }, passkey = !password, code = true, save, saved }) {
      const hasCode = code && !passkey && twofactor.enabled
      if (hasCode && twofactor.method === 'email') {
        await UserService.call('post', 'twofactor/code').catch(UIService.showRestError)
      }
      this.$refs.dialog.open({
        title,
        values,
        text: [text, passkey && this.$t('passkey.confirm')].filter(Boolean).join('\n\n'),
        fields: [
          ...fields,
          ...(passkey ? [] : [{ key: 'password', label: this.$t('user.security.currentpassword'), type: 'password', required: true }]),
          ...(hasCode ? [{ key: 'code', label: this.$t('twofactor.code'), required: true, hint: this.$t(twofactor.method === 'email' ? 'twofactor.login_email' : 'twofactor.login') }] : [])
        ],
        save: async ({ password: current, code: value, ...others }) => {
          try {
            return await save(passkey ? await UserService.confirmPasskey() : { password: current, code: value }, others)
          } catch (error) {
            throw isCanceled(error) ? new Error(this.$t('passkey.canceled')) : error
          }
        },
        saved
      })
    }
  }
}
</script>
