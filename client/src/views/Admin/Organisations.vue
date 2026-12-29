<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('hoa.title') }}</h3>
    <v-text-field v-model="search" :label="$t('form.search')" prepend-inner-icon="mdi-magnify" clearable density="compact" />
    <v-data-table :headers="headers" :items="organisations" :search="search" :loading="loading">
      <template v-slot:item.name="{ item }">
        <v-btn variant="text" color="primary" :disabled="!!support" @click="select(item)">{{ item.name }}</v-btn>
        <span v-if="item.personal" class="ml-2 text-medium-emphasis">{{ $t('hoa.personal_label') }}</span>
      </template>
    </v-data-table>
    <v-dialog :persistent="opening" :model-value="!!selected" max-width="560" @update:model-value="selected = null">
      <v-card :title="selected?.name">
        <v-card-text>
          <p class="mb-4">{{ $t('auditLog.info') }}</p>
          <v-text-field v-model="reason" :hint="$t('auditLog.reason')" persistent-hint maxlength="300" counter />
          <v-text-field v-if="method" v-model="otp" class="mt-4" :label="$t(method === 'email' ? 'auditLog.mailCode' : 'auditLog.otp')" autocomplete="one-time-code" inputmode="numeric" maxlength="6" :error-messages="invalid ? [$t('auditLog.invalid')] : []" @input="invalid = false" @keyup.enter="open()" />
          <v-btn v-if="method === 'email'" :disabled="opening" @click="sendCode">{{ $t('auditLog.resend') }}</v-btn>
          <v-btn v-if="passkey" :disabled="opening" @click="open(true)">{{ $t('auditLog.key') }}</v-btn>
          <v-alert v-if="invalid && !method" type="warning">{{ $t('auditLog.invalidKey') }}</v-alert>
          <v-alert v-if="denied" class="mt-4" type="warning">{{ $t('auditLog.denied') }}</v-alert>
        </v-card-text>
        <v-card-actions>
          <v-btn :disabled="opening" @click="selected = null">{{ $t('form.cancel') }}</v-btn>
          <v-btn v-if="method || !passkey" color="primary" :loading="opening" :disabled="reason.trim().length < 5 || (!!method && otp.length !== 6)" @click="open()">{{ $t('auditLog.open') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script>
import { setSupport, support } from '@/services/support'
import { useAuthStore } from '@/store/auth'
import UserService from '@/services/UserService'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'

export default {
  name: 'AdminOrganisations',
  setup: () => ({ support }),
  data: () => ({ organisations: [], search: '', loading: true, selected: null, reason: '', denied: false, opening: false, otp: '', invalid: false, method: null, passkey: false }),
  methods: {
    select (item) {
      Object.assign(this, { selected: item, reason: '', denied: false, invalid: false, otp: '', method: null, passkey: false })
    },
    async sendCode () {
      try {
        await UserService.call('post', 'twofactor/code')
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    async open (key = false) {
      if (this.opening || this.reason.trim().length < 5 || (!key && this.method && !/^\d{6}$/.test(this.otp))) return
      const { _id, name } = this.selected
      this.opening = true
      try {
        const proof = key ? await UserService.confirmPasskey() : { code: this.otp || undefined }
        const grant = await HOAService.openSupport(_id, this.reason.trim(), proof)
        setSupport({ ...grant, name, actor: useAuthStore().user._id })
        this.selected = null
        this.$router.push('/hoa/' + _id + '/dashboard')
      } catch (error) {
        if (error.data?.code === 'strong_login_required' && (error.data.method || error.data.passkey)) {
          const first = !this.method
          this.method = error.data.method
          this.passkey = error.data.passkey
          this.invalid = !!this.otp || key
          if (first && this.method === 'email') await this.sendCode()
        } else if (error.data?.code === 'strong_login_required' || error.message === 'Unauthorized request') this.denied = true
        else UIService.showRestError(error)
      } finally {
        this.otp = ''
        this.opening = false
      }
    }
  },
  computed: {
    headers () {
      return [
        { key: 'name', title: this.$t('hoa.title') },
        { key: 'city', title: this.$t('address.city') },
        { key: '_id', title: 'ID' }
      ]
    }
  },
  async mounted () {
    try {
      this.organisations = await HOAService.listOrganisations()
    } catch (error) {
      UIService.showRestError(error, this.$t('error.dataloading'))
    } finally {
      this.loading = false
    }
  }
}
</script>
