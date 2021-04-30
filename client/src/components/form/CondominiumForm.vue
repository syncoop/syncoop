<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('condo.title') }}</v-card-title>

          <v-card-text>
            <validation-provider :name="$t('condo.name')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="form.name" :disabled="sending" :label="$t('condo.name')"
                :error-messages="errors" required></v-text-field>
            </validation-provider>
          </v-card-text>

          <v-progress-linear indeterminate color="blue" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <div class="d-flex justify-end ma-5">
      <v-btn right="true" color="error" @click="deldiag = true">{{ $t('form.delete.button') }}</v-btn>
    </div>
    <v-dialog v-model="deldiag" width="80vh">
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('form.delete.title') }}</span>
        </v-card-title>
        <v-card-text>
          <p v-html="$t('form.delete.description')"></p>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn color="darken-1" text @click="deldiag = false">
            {{ $t('form.no') }}
          </v-btn>
          <v-btn color="red" text @click="onDelete">
            {{ $t('form.yes') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-flex>
</template>

<script>
import CondominiumService from '../../services/CondominiumService'

export default {
  name: 'CondoProperties',
  props: ['condoid'],
  data: () => ({
    form: {
      name: null,
      users: []
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    deldiag: false
  }),
  mounted: function () {
    CondominiumService.getCondo(this.condoid).then(
      (condo) => {
        this.form = condo
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.updateCondo(this.condoid, this.form).then(
        () => {
          this.showSuccess = true
          this.sending = false
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    },
    onDelete () {
      this.deldiag = false
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.deleteCondo(this.condoid).then(
        () => {
          this.$router.push('/user/dashboard')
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
