<template>
  <div class="w-100">
    <v-alert v-if="invalid" type="warning" color="orange-darken-4" variant="tonal">{{ $t('error.codes.link_invalid') }}</v-alert>
    <v-card v-if="delivery">
      <v-card-title class="text-wrap">{{ $t('mail.tracked') }}</v-card-title>
      <v-card-subtitle class="text-wrap">{{ $t('mail.number') }} {{ delivery.number }}</v-card-subtitle>
      <v-card-text>
        <template v-if="delivery.state === 'notified'">
          <p class="mb-2">{{ $t('mail.answer.welcome', { name: delivery.recipient, date: formatDay(delivery.deadline) }) }}</p>
          <p class="mb-4">{{ $t('mail.answer.unknown') }}</p>
          <v-btn v-if="!coded" color="primary" :disabled="sending" @click="sendCode">{{ $t('mail.answer.getcode') }}</v-btn>
          <template v-else>
            <p class="mb-2">{{ $t('mail.answer.coded') }}</p>
            <v-text-field v-model="code" :label="$t('mail.answer.code')" :disabled="sending" inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="code"></v-text-field>
            <v-btn class="mr-2 mb-2" color="primary" :disabled="sending || code.trim().length !== 6" @click="answer(true)">{{ $t('mail.answer.accept') }}</v-btn>
            <v-btn class="mr-2 mb-2" color="red" variant="outlined" :disabled="sending || code.trim().length !== 6" @click="refusing = true">{{ $t('mail.answer.refuse') }}</v-btn>
            <v-btn class="mb-2" variant="text" :disabled="sending" @click="sendCode">{{ $t('mail.answer.again') }}</v-btn>
          </template>
        </template>
        <v-alert v-else-if="delivery.state === 'unclaimed'" type="info" variant="tonal">{{ $t('mail.answer.unclaimed') }}</v-alert>
        <template v-else>
          <p>{{ $t('mail.answer.' + delivery.state, { date: $datetime(delivery.answered) }) }}</p>
          <p class="my-4"><strong>{{ delivery.sender }}</strong><br />{{ delivery.subject }}</p>
          <v-btn v-if="delivery.readable" class="mr-2 mb-2" color="primary" prepend-icon="mdi-file-document" @click="save('/letter', delivery.subject)">{{ $t('mail.answer.read') }}</v-btn>
          <v-btn v-if="delivery.proof" class="mb-2" variant="tonal" prepend-icon="mdi-certificate" @click="save('/proof', $t('mail.proofs.' + (delivery.state === 'refused' ? 'refusal' : 'reception')) + ' ' + delivery.number)">{{ $t('mail.answer.proof') }}</v-btn>
        </template>
        <v-progress-linear indeterminate color="primary" v-if="sending" class="mt-2"></v-progress-linear>
        <v-alert type="info" variant="tonal" density="compact" class="mt-6">{{ $t('mail.help_tracked') }}</v-alert>
      </v-card-text>
    </v-card>
    <v-dialog v-model="refusing" max-width="500">
      <v-card>
        <v-card-title>{{ $t('mail.answer.refuse') }}</v-card-title>
        <v-card-text>{{ $t('mail.answer.refuse_help') }}</v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="refusing = false">{{ $t('form.no') }}</v-btn>
          <v-btn color="red" variant="text" @click="answer(false)">{{ $t('form.yes') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script>
import MailService from '@/services/MailService'
import UIService from '@/services/UIService'
import { formatDay } from '@/utils/sci'

/** Page of somebody who received a digital delivery, without account. The sender is only shown once they answered. */
export default {
  name: 'DeliveryPage',
  data: () => ({
    delivery: undefined,
    invalid: false,
    sending: false,
    coded: false,
    refusing: false,
    code: ''
  }),
  computed: {
    token () {
      return this.$route.params.token
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatDay,
    async refresh () {
      try {
        this.delivery = await MailService.callDelivery(this.token)
      } catch (error) {
        this.delivery = undefined
        this.invalid = error?.data?.code === 'link_invalid'
        if (!this.invalid) {
          UIService.showRestError(error)
        }
      }
    },
    async run (action) {
      this.sending = true
      try {
        await action()
      } catch (error) {
        UIService.showRestError(error)
        if (error?.data?.code === 'delivery_closed') {
          await this.refresh()
        }
      } finally {
        this.sending = false
      }
    },
    sendCode () {
      return this.run(async () => {
        await MailService.callDelivery(this.token, 'post', '/code')
        this.code = ''
        this.coded = true
      })
    },
    answer (accept) {
      this.refusing = false
      return this.run(async () => {
        this.delivery = await MailService.callDelivery(this.token, 'post', '/answer', { accept, code: this.code })
      })
    },
    save (path, name) {
      return this.run(() => MailService.saveDelivery(this.token, path, name))
    }
  }
}
</script>
<style scoped>
.code {
  max-width: 250px;
}
</style>
