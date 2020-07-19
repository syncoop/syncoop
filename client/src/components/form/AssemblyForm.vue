<template>
  <div>
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('meeting.assembly.' + assembly.type) }}</div>
          </md-card-header>

          <md-card-content>
            <ValidationProvider :name="$t('meeting.assembly.label')" rules="required" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <label for="label">{{ $t('meeting.assembly.label') }}</label>
                <md-input name="label" id="label" v-model="assembly.label" :disabled="sending" />
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>
            <ValidationProvider :name="$t('meeting.assembly.date')" rules="required" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <md-datepicker v-model="assembly.date" :disabled="sending">
                  <label>{{ $t('meeting.assembly.date') }}</label>
                </md-datepicker>
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>
            <ValidationProvider :name="$t('meeting.assembly.createfrom')" rules="required" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <label for="type">{{ $t('meeting.assembly.createfrom') }}</label>
                <md-select name="type" id="type" v-model="createfrom">
                  <md-option value="blank">{{ $t('meeting.assembly.createfrom_blank') }}</md-option>
                  <md-option value="previous">{{ $t('meeting.assembly.createfrom_previous') }}</md-option>
                </md-select>
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>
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
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'AssemblyProperties',
  props: ['condoid', 'assembly'],
  data: () => ({
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    update: true,
    deldiag: false,
    createfrom: 'blank'
  }),
  mounted: function () {
    if (!this.assembly) {
      this.assembly = {
        type: this.$route.params.type,
        label: this.$t('meeting.assembly.' + this.$route.params.type) + ' ' + new Date().getFullYear()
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
        CondominiumService.updateAssembly(this.condoid, this.assembly._id, this.assembly).then(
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
        CondominiumService.createAssembly(this.condoid, this.assembly, this.createfrom).then(
          (assembly) => {
            this.$router.push('/condominium/' + this.condoid + '/meeting/' + assembly._id)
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

      CondominiumService.deleteAssembly(this.condoid, this.assembly._id).then(
        () => {
          this.$router.push('/condominium/' + this.condoid + '/meeting')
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
