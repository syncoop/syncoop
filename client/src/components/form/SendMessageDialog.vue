<template>
  <v-dialog v-model="showSendDialog" width="80vh">
    <validation-observer v-slot="{ invalid }">
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('message.sendnew') }}</span>
        </v-card-title>
        <v-card-text>
          <form @submit.prevent="onSubmit">
            <div class="md-layout md-gutter">
              <validation-provider :name="$t('message.subject')" rules="required" v-slot="{ errors }">
                <v-text-field v-model="form.subject" :disabled="sending" :label="$t('message.subject')"
                :error-messages="errors" required></v-text-field>
              </validation-provider>
              <validation-provider :name="$t('message.text')" rules="required" v-slot="{ errors }">
                <v-textarea v-model="form.text" :disabled="sending" :label="$t('message.text')"
                :error-messages="errors" required></v-textarea>
              </validation-provider>
            </div>

            <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
          </form>
        </v-card-text>
        <v-card-actions>
          <v-btn @click="showSendDialog = false">{{ $t('form.close') }}</v-btn>
          <v-btn color="primary" @click="onSubmit" :disabled="invalid">{{ $t('message.send') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('message.sent') }}</v-snackbar>
      <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
    </validation-observer>
  </v-dialog>
</template>

<script>
import CondominiumService from '../../services/CondominiumService'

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
    showSuccess: false,
    showError: false,
    latestError: null,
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
      this.showError = false
      this.sending = true

      if (this.thread) {
        this.form.thread = this.thread
      }
      CondominiumService.sendMessage(this.condoid, this.form, this.userid).then(
        (msg) => {
          this.showSendDialog = false
          this.$router.push('/condominium/' + this.condoid + '/message/' + msg.thread)
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    }
  }
}
</script>
