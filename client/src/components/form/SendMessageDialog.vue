<template>
  <md-dialog :md-active.sync="showSendDialog">
    <ValidationObserver v-slot="{ invalid }">
      <md-dialog-title>{{ $t('message.sendnew') }}</md-dialog-title>
      <div>
        <form class="md-layout" @submit.prevent="onSubmit">
          <div class="md-layout md-gutter">
            <div class="md-layout-item md-size-100">
              <ValidationProvider :name="$t('message.subject')" rules="required" v-slot="{ errors }">
                <md-field :class="{ 'md-invalid': errors[0] }">
                  <label for="subject">{{ $t('message.subject') }}</label>
                  <md-input name="subject" id="subject" v-model="form.subject" :disabled="sending" />
                  <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                </md-field>
              </ValidationProvider>
            </div>
            <div class="md-layout-item md-size-100">
              <ValidationProvider :name="$t('message.text')" rules="required" v-slot="{ errors }">
                <md-field :class="{ 'md-invalid': errors[0] }">
                  <label for="subject">{{ $t('message.text') }}</label>
                  <md-textarea name="text" id="text" v-model="form.text" :disabled="sending" />
                  <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                </md-field>
              </ValidationProvider>
            </div>
          </div>

          <md-snackbar :md-active.sync="showSuccess">{{ $t('message.sent') }}</md-snackbar>
          <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
        </form>
      </div>
      <md-dialog-actions>
        <md-button class="md-primary" @click="showSendDialog = false">{{ $t('form.close') }}</md-button>
        <md-button class="md-primary" @click="onSubmit" :disabled="invalid">{{ $t('message.send') }}</md-button>
      </md-dialog-actions>
    </ValidationObserver>
  </md-dialog>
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
