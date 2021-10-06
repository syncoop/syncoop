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
      </form>
    </validation-observer>
    <GenericDeleteButton @delete="onDelete" v-if="update" />
  </v-flex>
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
    update: true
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
      this.sending = true

      if (this.update) {
        CondominiumService.updateEstate(this.condoid, this.estate._id, this.estate).then(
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
        CondominiumService.createEstate(this.condoid, this.estate).then(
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
