<template>
  <md-content>
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-100">
          <md-card-header>
            <div class="md-title">{{ title }}</div>
          </md-card-header>

          <md-card-content>
            <div>
              <md-radio v-model="form.type" v-if="selfchoice" value="self">{{ selfchoice }}</md-radio>
              <md-radio v-model="form.type" value="user">{{ $t('estate.registereduser') }}</md-radio>
              <md-radio v-model="form.type" value="guest">{{ $t('estate.guest') }}</md-radio>
            </div>
            <div v-if="form.type === 'user'">
              <ValidationProvider :name="$t('user.email')" rules="required|email" v-slot="{ errors }">
                <md-field :class="{ 'md-invalid': errors[0] }">
                  <label for="email">{{ $t('user.email') }}</label>
                  <md-input type="email" name="email" id="email" autocomplete="email" v-model="form.user.email" :disabled="sending" />
                  <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                </md-field>
              </ValidationProvider>
            </div>
            <Contact v-if="form.type === 'guest'" :contact="form.guest.contact" />
          </md-card-content>

          <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />

          <md-card-actions>
            <md-button type="submit" class="md-primary md-raised" :disabled="sending">{{ btn_update }}</md-button>
          </md-card-actions>
        </md-card>
      </form>
    </ValidationObserver>
    <md-dialog-confirm
      :md-active.sync="confirmdiag"
      :md-title="$t('form.update.title')"
      :md-content="$t('form.update.description')"
      :md-confirm-text="$t('form.yes')"
      :md-cancel-text="$t('form.no')"
      @md-confirm="$emit('onSubmitConfirmed', form)" />
  </md-content>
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
        this.$emit('onSubmitConfirmed', this.form)
      }
    }
  }
}
</script>
