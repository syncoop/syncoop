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
      </form>
    </validation-observer>
    <GenericDeleteButton @delete="onDelete" v-if="update" />
  </v-flex>
</template>

<script>
import Estateset from './Estateset.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'
import CondominiumService from '../../services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'EstatesetProperties',
  components: {
    Estateset,
    GenericDeleteButton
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
    sending: false,
    update: true
  }),
  mounted: function () {
    if (this.estatesetid) {
      CondominiumService.getEstateset(this.condoid, this.estatesetid).then(
        (estateset) => {
          this.form = estateset
        },
        UIService.showRestError
      )
    } else {
      this.update = false
    }
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      if (this.update) {
        CondominiumService.updateEstateset(this.condoid, this.estatesetid, this.form).then(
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
        CondominiumService.createEstateset(this.condoid, this.form).then(
          (estateset) => {
            this.$router.push('/condominium/' + this.condoid + '/estateset/' + estateset._id)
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

      CondominiumService.deleteEstateset(this.condoid, this.estatesetid).then(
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
