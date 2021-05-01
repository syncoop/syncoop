<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('estateset.title') }}</v-card-title>

          <v-card-text>
            <Estateset :estateset="form" />
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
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
import Estateset from './Estateset.vue'
import CondominiumService from '../../services/CondominiumService'

export default {
  name: 'EstatesetProperties',
  components: {
    Estateset
  },
  props: ['condoid', 'estatesetid'],
  data: () => ({
    form: {
      type: null,
      address: {
        country: process.env.VUE_APP_DEFAULT_COUNTRY
      }
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    update: true,
    deldiag: false
  }),
  mounted: function () {
    if (this.estatesetid) {
      CondominiumService.getEstateset(this.condoid, this.estatesetid).then(
        (estateset) => {
          this.form = estateset
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    } else {
      this.update = false
    }
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      if (this.update) {
        CondominiumService.updateEstateset(this.condoid, this.estatesetid, this.form).then(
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
        CondominiumService.createEstateset(this.condoid, this.form).then(
          (estateset) => {
            this.$router.push('/condominium/' + this.condoid + '/estateset/' + estateset._id)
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

      CondominiumService.deleteEstateset(this.condoid, this.estatesetid).then(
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
