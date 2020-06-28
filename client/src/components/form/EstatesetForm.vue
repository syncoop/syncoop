<template>
  <div>
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('estateset.title') }}</div>
          </md-card-header>

          <md-card-content>
            <Estateset :estateset="form" />
          </md-card-content>

          <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />

          <md-card-actions>
            <md-button type="submit" class="md-primary md-raised" :disabled="sending" v-if="!update">{{ $t('form.create') }}</md-button>
            <md-button type="submit" class="md-primary md-raised" :disabled="sending" v-if="update">{{ $t('form.update.button') }}</md-button>
          </md-card-actions>
        </md-card>

        <md-snackbar :md-active.sync="showSuccess">{{ $t('form.updated') }}</md-snackbar>
        <md-snackbar :md-active.sync="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</md-snackbar>
      </form>
    </ValidationObserver>
    <div v-if="update">
      <md-button class="md-accent" @click="deldiag = true">{{ $t('form.delete.button') }}</md-button>
      <md-dialog-confirm
        :md-active.sync="deldiag"
        :md-title="$t('form.delete.title')"
        :md-content="$t('form.delete.description')"
        :md-confirm-text="$t('form.yes')"
        :md-cancel-text="$t('form.no')"
        @md-confirm="onDelete" />
    </div>
  </div>
</template>

<script>
import Estateset from './Estateset.vue'
import CondominiumService from '../../services/CondominiumService'
import config from '@/config'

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
        country: config.DEFAULT_COUNTRY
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
