<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <md-card-header>
            <div class="md-title">{{ $t('meeting.assembly.' + assembly.type) }}</div>
          </md-card-header>

          <v-card-text>
            <validation-provider :name="$t('meeting.assembly.label')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="assembly.label" :disabled="sending" :label="$t('meeting.assembly.label')"
                :error-messages="errors" required></v-text-field>
            </validation-provider>
            <validation-provider :name="$t('meeting.assembly.date')" rules="required" v-slot="{ errors }">
              <v-menu v-model="showMenuDate" :close-on-content-click="false" :nudge-right="40"
                transition="scale-transition" offset-y min-width="auto">
                <template v-slot:activator="{ on, attrs }">
                  <v-text-field v-model="date" :disabled="sending" :label="$t('meeting.assembly.date')"
                    :error-messages="errors" required prepend-icon="mdi-calendar"
                    readonly v-bind="attrs" v-on="on"></v-text-field>
                </template>
                <v-date-picker v-model="date" @input="showMenuDate = false"></v-date-picker>
              </v-menu>
            </validation-provider>
            <validation-provider :name="$t('meeting.assembly.time')" rules="required" v-slot="{ errors }">
              <v-menu ref="menuTime" v-model="showMenuTime" :close-on-content-click="false" :nudge-right="40"
                transition="scale-transition" offset-y min-width="auto" :return-value.sync="time">
                <template v-slot:activator="{ on, attrs }">
                  <v-text-field v-model="time" :disabled="sending" :label="$t('meeting.assembly.time')"
                    :error-messages="errors" required prepend-icon="mdi-clock-time-four-outline"
                    readonly v-bind="attrs" v-on="on"></v-text-field>
                </template>
                <v-time-picker v-if="showMenuTime" v-model="time" @click:minute="$refs.menuTime.save(time)"></v-time-picker>
              </v-menu>
            </validation-provider>
            <validation-provider :name="$t('meeting.assembly.createfrom')" rules="required" v-slot="{ errors }" v-if="!update">
              <v-select v-model="createfrom" :label="$t('meeting.assembly.createfrom')"
                :items="createOptions" item-text="label" item-value="value" :error-messages="errors"></v-select>
            </validation-provider>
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
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'AssemblyProperties',
  props: ['condoid', 'assembly'],
  data: () => ({
    showMenuDate: false,
    showMenuTime: false,
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    update: true,
    deldiag: false,
    createfrom: 'blank',
    createOptions: [],
    date: new Date().toISOString().split('T')[0],
    time: '14:00'
  }),
  mounted: function () {
    this.createOptions = [
      { label: this.$t('meeting.assembly.createfrom_blank'), value: 'blank' },
      { label: this.$t('meeting.assembly.createfrom_previous'), value: 'previous' }
    ]
    if (this.assembly) {
      this.date = new Date(this.assembly.date).toISOString().split('T')[0]
      this.time = new Date(this.assembly.date).toTimeString().split(' ')[0]
    } else {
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

      this.assembly.date = new Date(this.date + 'T' + this.time)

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
      this.deldiag = false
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
