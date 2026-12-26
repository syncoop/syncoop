<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title v-if="title">{{ title }}</v-card-title>

        <v-card-text>
          <div>
            <v-radio-group v-model="form.type" :disabled="sending">
              <v-radio :label="selfchoice" value="self" v-if="selfchoice"></v-radio>
              <v-radio :label="$t('estate.registereduser')" value="user"></v-radio>
              <v-radio :label="$t('estate.guest')" value="guest"></v-radio>
            </v-radio-group>
          </div>
          <div v-if="form.type === 'user'">
            <v-text-field v-model="form.user.email" :disabled="sending" :label="$t('user.email')"
            :rules="$rules('required|email', $t('user.email'))" required></v-text-field>
          </div>
          <v-alert v-if="hint && form.type === 'guest'" type="info" variant="tonal" density="compact" class="mb-4">{{ hint }}</v-alert>
          <Contact v-if="form.type === 'guest'" :contact="form.guest.contact" />
          <slot></slot>
        </v-card-text>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="btn_update" variant="text">{{ btn_update }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-form>
    <v-dialog v-model="confirmdiag" max-width="600">
      <v-card>
        <v-card-title>
          <span class="text-headline-small">{{ $t('form.update.title') }}</span>
        </v-card-title>
        <v-card-text>
          <p v-html="$t('form.update.description')"></p>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="confirmdiag = false">
            {{ $t('form.no') }}
          </v-btn>
          <v-btn color="primary" variant="text" @click="onSubmitConfirmed">
            {{ $t('form.yes') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
<script>
import config from '@/config'
import Contact from '../../components/form/Contact.vue'

export default {
  name: 'UserOrGuestSelection',
  components: {
    Contact
  },
  props: ['title', 'hint', 'btn_update', 'selfchoice', 'confirmation', 'sending'],
  emits: ['onSubmitConfirmed'],
  data: () => ({
    form: {
      type: 'user',
      user: {
        email: null
      },
      guest: {
        contact: {
          firstname: null,
          lastname: null,
          email: null,
          address: {
            country: config.VITE_DEFAULT_COUNTRY
          }
        }
      }
    },
    confirmdiag: false
  }),
  created: function () {
    if (this.selfchoice) {
      this.form.type = 'self'
    }
  },
  methods: {
    onSubmit () {
      if (this.confirmation) {
        this.confirmdiag = true
      } else {
        this.onSubmitConfirmed()
      }
    },
    onSubmitConfirmed () {
      this.confirmdiag = false
      this.$emit('onSubmitConfirmed', this.form)
    }
  }
}
</script>
