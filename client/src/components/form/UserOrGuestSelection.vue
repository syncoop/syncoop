<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ title }}</v-card-title>

          <v-card-text>
            <div>
              <v-radio-group v-model="form.type">
                <v-radio :label="selfchoice" :value="self" v-if="selfchoice"></v-radio>
                <v-radio :label="selfchoice" :value="$t('estate.registereduser')"></v-radio>
                <v-radio :label="selfchoice" :value="$t('estate.guest')"></v-radio>
              </v-radio-group>
            </div>
            <div v-if="form.type === 'user'">
              <validation-provider :name="$t('user.email')" rules="required|email" v-slot="{ errors }">
                <v-text-field v-model="form.user.email" :disabled="sending" :label="$t('user.email')"
                :error-messages="errors" required></v-text-field>
              </validation-provider>
            </div>
            <Contact v-if="form.type === 'guest'" :contact="form.guest.contact" />
          </v-card-text>

          <v-progress-linear indeterminate color="blue" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="update" text>v</v-btn>
          </v-card-actions>
        </v-card>
      </form>
    </validation-observer>
    <v-dialog v-model="confirmdiag" width="80vh">
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('form.update.title') }}</span>
        </v-card-title>
        <v-card-text>
          <p v-html="$t('form.update.description')"></p>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn color="darken-1" text @click="confirmdiag = false">
            {{ $t('form.no') }}
          </v-btn>
          <v-btn color="blue" text @click="onSubmitConfirmed">
            {{ $t('form.yes') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-flex>
</template>
<script>
import Contact from '../../components/form/Contact.vue'

export default {
  name: 'UserOrGuestSelection',
  components: {
    Contact
  },
  props: ['title', 'btn_update', 'selfchoice', 'confirmation', 'sending'],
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
            country: process.env.VUE_APP_DEFAULT_COUNTRY
          }
        }
      }
    },
    confirmdiag: false
  }),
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
