<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('estate.title') }}</v-card-title>

        <v-card-text>
          <Estate :condoid="condoid" :estate="form" :sending="sending" />
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn :disabled="sending" v-if="estate" @click="$router.push('/condominium/' + condoid + '/estate/' + form._id + '/owner')" variant="text">{{ $t('estate.changeowner') }}</v-btn>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="!estate" variant="text">{{ $t('form.create') }}</v-btn>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="estate" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <GenericDeleteButton @delete="onDelete" v-if="estate" />
  </div>
</template>

<script>
import Estate from './Estate.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'EstateProperties',
  components: {
    Estate,
    GenericDeleteButton
  },
  props: ['condoid', 'estate'],
  data: () => ({
    showSuccess: false,
    sending: false,
    newEstate: {
      type: null
    }
  }),
  computed: {
    form () {
      return this.estate || this.newEstate
    }
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      if (this.estate) {
        CondominiumService.updateEstate(this.condoid, this.form._id, this.form).then(
          () => {
            this.showSuccess = true
            this.sending = false
          },
          error => {
            UIService.showRestError(error, this.$t('error.form.update'))
            this.sending = false
          }
        )
      } else {
        CondominiumService.createEstate(this.condoid, this.form).then(
          (estate) => {
            this.$router.push('/condominium/' + this.condoid + '/estate/' + estate._id)
          },
          error => {
            UIService.showRestError(error)
            this.sending = false
          }
        )
      }
    },
    onDelete () {
      this.showSuccess = false
      this.sending = true

      CondominiumService.deleteEstate(this.condoid, this.estate._id).then(
        () => {
          this.$router.push('/condominium/' + this.condoid + '/dashboard')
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
