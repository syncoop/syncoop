<template>
  <v-dialog v-model="showSendDialog" max-width="600">
    <v-form v-model="valid" @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('message.sendnew') }}</v-card-title>
        <v-card-text>
          <v-text-field v-model="form.subject" :disabled="sending" :label="$t('message.subject')"
            :rules="$rules('required', $t('message.subject'))" required></v-text-field>
          <v-textarea v-model="form.text" :disabled="sending" :label="$t('message.text')"
            :rules="$rules('required', $t('message.text'))" required></v-textarea>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
        </v-card-text>
        <v-card-actions>
          <v-btn @click="showSendDialog = false" variant="elevated">{{ $t('form.close') }}</v-btn>
          <v-btn type="submit" color="primary" :disabled="!valid || sending" variant="elevated">{{ $t('message.send') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('message.sent') }}</v-snackbar>
    </v-form>
  </v-dialog>
</template>

<script>
import CondominiumService from '../../services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'MessageForm',
  props: ['condoid', 'thread', 'userid'],
  data: () => ({
    form: {
      subject: null,
      text: null,
      thread: null
    },
    showSendDialog: false,
    valid: false,
    showSuccess: false,
    sending: false
  }),
  methods: {
    showDialog (subject) {
      this.showSendDialog = true
    },
    setSubject (subject) {
      this.form.subject = subject
    },
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      if (this.thread) {
        this.form.thread = this.thread
      }
      CondominiumService.sendMessage(this.condoid, this.form, this.userid).then(
        (msg) => {
          this.sending = false
          this.showSendDialog = false
          this.$router.push('/condominium/' + this.condoid + '/message/' + msg.thread)
        },
        error => {
          UIService.showRestError(error)
          this.sending = false
        }
      )
    }
  }
}
</script>
