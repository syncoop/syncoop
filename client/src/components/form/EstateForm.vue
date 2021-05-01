<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('estate.title') }}</v-card-title>

          <v-card-text>
            <Estate :condoid="condoid" :estate="estate" />
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn :disabled="sending" v-if="update" @click="$router.push('/condominium/' + condoid + '/estate/' + estate._id + '/owner')" text>{{ $t('estate.changeowner') }}</v-btn>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="!update" text>{{ $t('form.create') }}</v-btn>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="update" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <div v-if="update">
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
    </div>
  </v-flex>
</template>

<script>
import Estate from './Estate.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'EstateProperties',
  components: {
    Estate
  },
  props: ['condoid', 'estate'],
  data: () => ({
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    update: true,
    deldiag: false
  }),
  mounted: function () {
    if (!this.estate) {
      this.estate = {
        type: null
      }
      this.update = false
    }
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      if (this.update) {
        CondominiumService.updateEstate(this.condoid, this.estate._id, this.estate).then(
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
      } else {
        CondominiumService.createEstate(this.condoid, this.estate).then(
          (estate) => {
            this.$router.push('/condominium/' + this.condoid + '/estate/' + estate._id)
          },
          error => {
            this.showError = true
            this.latestError = error
            this.sending = false
          }
        )
      }
    },
    onDelete () {
      this.deldiag = false
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.deleteEstate(this.condoid, this.estate._id).then(
        () => {
          this.$router.push('/condominium/' + this.condoid + '/dashboard')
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
