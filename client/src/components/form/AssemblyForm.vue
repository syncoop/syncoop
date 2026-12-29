<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('meeting.assembly.' + form.type) }}</v-card-title>

        <v-card-text>
          <v-text-field v-model="form.label" :disabled="sending" :label="$t('meeting.assembly.label')"
            :rules="$rules('required', $t('meeting.assembly.label'))" required></v-text-field>
          <DateField v-model="date" :disabled="sending" :label="$t('meeting.assembly.date')" :rules="$rules('required', $t('meeting.assembly.date'))"></DateField>
          <v-menu v-model="showMenuTime" :close-on-content-click="false" min-width="auto">
            <template v-slot:activator="{ props }">
              <v-text-field v-model="time" :disabled="sending" :label="$t('meeting.assembly.time')"
                :rules="$rules('required', $t('meeting.assembly.time'))" required prepend-icon="mdi-clock-time-four-outline"
                readonly v-bind="props"></v-text-field>
            </template>
            <v-time-picker v-if="showMenuTime" v-model="time" format="24hr" @update:minute="showMenuTime = false"></v-time-picker>
          </v-menu>
          <v-text-field v-model="form.place" maxlength="500" :disabled="sending" :label="$t('meeting.assembly.place')" prepend-icon="mdi-map-marker"></v-text-field>
          <v-checkbox v-model="form.guided" :disabled="sending" :label="$t('live.guided')" hide-details />
          <v-text-field v-model.trim="form.conference" prepend-icon="mdi-video" :label="$t('live.link')" type="url" maxlength="2048"
            :disabled="sending" :rules="[value => !value || /^https:\/\//i.test(value) || 'HTTPS']" @update:model-value="value => { if (!value) form.remoteOnly = false }" />
          <template v-if="form.conference">
            <v-checkbox v-if="(assembly?.region || condoStore.properties.region) !== 'fr'" v-model="form.remoteOnly" :label="$t('live.only')" hide-details />
            <v-alert type="warning" variant="tonal" density="compact" class="mb-4">{{ $t('live.check') }}</v-alert>
          </template>
          <v-textarea v-model="form.consultation" maxlength="1000" rows="2" auto-grow :disabled="sending" :label="$t('meeting.assembly.consultation')"
            :hint="$t('meeting.assembly.consultation_descr')" persistent-hint prepend-icon="mdi-folder-eye" class="mb-4"></v-textarea>
          <v-select v-if="!assembly" v-model="createfrom" :label="$t('meeting.assembly.createfrom')"
            :items="createOptions" item-title="label" item-value="value" :rules="$rules('required', $t('meeting.assembly.createfrom'))"
            :hint="templateHelp" persistent-hint></v-select>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="!assembly" variant="text">{{ $t('form.create') }}</v-btn>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="assembly && assembly.state !== 'canceled'" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <!-- What was decided by an assembly stays available -->
    <GenericDeleteButton @delete="onDelete" v-if="assembly && ['draft', 'canceled'].includes(assembly.state)" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import GenericDeleteButton from './GenericDeleteButton.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

/** Day in the local time, as the time is */
function getLocalDay (date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-')
}

export default {
  name: 'AssemblyProperties',
  props: ['condoid', 'assembly'],
  components: {
    GenericDeleteButton
  },
  data: () => ({
    showMenuTime: false,
    showSuccess: false,
    sending: false,
    newAssembly: {},
    createfrom: 'blank',
    createOptions: [],
    date: getLocalDay(new Date()),
    time: '14:00'
  }),
  created: function () {
    this.createOptions = [
      { label: this.$t('meeting.assembly.createfrom_blank'), value: 'blank' },
      { label: this.$t('meeting.assembly.createfrom_previous'), value: 'previous' }
    ]
    if (this.assembly) {
      this.date = getLocalDay(new Date(this.assembly.date))
      this.time = new Date(this.assembly.date).toTimeString().substring(0, 5)
    } else {
      this.newAssembly = {
        type: this.$route.params.type,
        label: this.$t('meeting.assembly.' + this.$route.params.type) + ' ' + new Date().getFullYear()
      }
      this.loadTemplates()
    }
  },
  computed: {
    ...mapStores(useCondoStore),
    form () {
      return this.assembly || this.newAssembly
    },
    templateHelp () {
      return ['blank', 'previous'].includes(this.createfrom) ? undefined : this.$t('meeting.templates.' + this.createfrom + '.help') + ' ' + this.$t('meeting.templates.complete')
    }
  },
  methods: {
    async loadTemplates () {
      try {
        const templates = await CondominiumService.getAssemblyTemplates(this.condoid)
        const options = templates.filter(({ type }) => type === this.newAssembly.type).map(({ id }) => ({ label: this.$t('meeting.templates.' + id + '.label'), value: id }))
        this.createOptions.push(...options)
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      this.form.date = new Date(this.date + 'T' + this.time)

      if (this.assembly) {
        CondominiumService.updateAssembly(this.condoid, this.form._id, this.form).then(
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
        CondominiumService.createAssembly(this.condoid, this.form, this.createfrom).then(
          (assembly) => {
            this.$router.push('/condominium/' + this.condoid + '/meeting/' + assembly._id)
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

      CondominiumService.deleteAssembly(this.condoid, this.assembly._id).then(
        () => {
          this.$router.push('/condominium/' + this.condoid + '/meeting')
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
