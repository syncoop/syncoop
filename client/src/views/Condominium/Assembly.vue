<template>
  <v-card>
    <v-card-title class="d-flex align-center flex-wrap">
      {{ $t('meeting.assembly.' + assembly.type) }}: {{ assembly.label }}
      <v-spacer></v-spacer>
      <v-chip class="ma-2" size="small" v-if="assembly.state">{{ $t('meeting.assembly.state.' + assembly.state) }}</v-chip>
      <template v-if="canWrite">
        <v-btn v-for="action in actions" :key="action.state" class="ma-2" :color="action.color" :disabled="sending" size="small" @click="askState(action)">{{ $t(action.label) }}</v-btn>
      </template>
      <v-btn v-if="canWrite && assembly.convocation" class="ma-2" color="primary" size="small" prepend-icon="mdi-email-open" @click="$router.push('/condominium/' + assembly.condo + '/document/' + assembly.convocation)">{{ $t('meeting.assembly.convocation') }}</v-btn>
      <v-btn v-else-if="canWrite && assembly.state === 'published'" class="ma-2" color="primary" size="small" prepend-icon="mdi-email-plus" :loading="sending" @click="openConvocation">{{ $t('meeting.assembly.convocation_generate') }}</v-btn>
      <v-btn v-if="canWrite && ['published', 'opened', 'closed'].includes(assembly.state)" class="ma-2" color="primary" size="small" prepend-icon="mdi-draw" :loading="sending" @click="sheetdiag = true">{{ $t('meeting.assembly.attendancesheet') }}</v-btn>
      <v-btn v-if="assembly.minutes" class="ma-2" color="primary" size="small" prepend-icon="mdi-file-document" @click="$router.push('/condominium/' + assembly.condo + '/document/' + assembly.minutes)">{{ $t('meeting.assembly.minutes') }}</v-btn>
      <v-btn v-else-if="canWrite && assembly.state === 'closed'" class="ma-2" color="primary" size="small" prepend-icon="mdi-file-document-plus" :loading="sending" @click="openMinutes">{{ $t('meeting.assembly.minutes_generate') }}</v-btn>
    </v-card-title>
    <v-card-subtitle v-if="assembly.date">{{ $datetime(assembly.date) }}<template v-if="assembly.place"> - {{ assembly.place }}</template> - {{ $t('meeting.assembly.' + assembly.type + '_descr') }}</v-card-subtitle>
    <v-card-text>
      <v-alert v-if="ownParticipants.length > 0" type="info" variant="tonal" class="mb-4">
        {{ $t(assembly.state === 'opened' ? 'meeting.assembly.vote_todo' : 'meeting.assembly.attendance_todo') }}
        <div>
          <v-btn v-for="participant in ownParticipants" :key="participant.owner" class="mt-2 mr-2" color="primary" size="small" prepend-icon="mdi-vote" @click="$router.push(getVoteLink(participant))">{{ getName(participant.refs?.owner) }}</v-btn>
        </div>
      </v-alert>
      <v-tabs v-model="tab">
        <v-tab value="agenda">
          {{ $t('meeting.assembly.agenda') }}
        </v-tab>
        <v-tab value="participants">
          {{ $t('meeting.assembly.participants') }}
        </v-tab>
        <v-tab value="results" v-if="assembly.results">
          {{ $t('meeting.assembly.stats') }}
        </v-tab>
        <v-tab value="papers" v-if="hasPapers">
          {{ $t('meeting.assembly.papers') }}
        </v-tab>
        <v-tab value="guide" v-if="condoStore.canAudit">
          {{ $t('guide.steps_title') }}
        </v-tab>
        <v-tab value="properties" v-if="canEdit">
          {{ $t('form.properties') }}
        </v-tab>
      </v-tabs>
      <v-tabs-window v-model="tab">
        <v-tabs-window-item value="agenda">
          <AssemblyAgenda :assembly="assembly" :readOnly="!canWrite" @changed="refresh" />
        </v-tabs-window-item>
        <v-tabs-window-item value="participants">
          <AssemblyParticipants :assembly="assembly" @changed="refresh" />
        </v-tabs-window-item>
        <v-tabs-window-item value="results" v-if="assembly.results">
          <AssemblyResults :assembly="assembly" />
        </v-tabs-window-item>
        <v-tabs-window-item value="papers" v-if="hasPapers">
          <AssemblyPapers :assembly="assembly" @changed="refresh" />
        </v-tabs-window-item>
        <v-tabs-window-item value="guide" v-if="condoStore.canAudit">
          <AssemblyGuide :assembly="assembly" />
        </v-tabs-window-item>
        <v-tabs-window-item value="properties" v-if="canEdit">
          <AssemblyForm :condoid="$route.params.condoid" :assembly="assembly" />
        </v-tabs-window-item>
      </v-tabs-window>
    </v-card-text>

    <v-dialog v-model="statediag" max-width="600">
      <v-card>
        <v-card-title>{{ $t(action.label) }}</v-card-title>
        <v-card-text>
          {{ $t('meeting.assembly.confirm_' + action.state) }}
          <v-alert v-if="warning" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="mt-4">{{ warning }}</v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="statediag = false">{{ $t('form.no') }}</v-btn>
          <v-btn color="primary" variant="text" @click="changeState(action.state)">{{ $t('form.yes') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog v-model="convocationdiag" max-width="600" persistent>
      <v-card>
        <v-card-title>{{ $t('meeting.assembly.convocation') }}</v-card-title>
        <v-card-text>
          <p>{{ $t('meeting.assembly.convocation_descr') }}</p>
          <v-select v-if="years.length > 0" v-model="accounts" :items="years" item-title="label" item-value="_id" clearable :disabled="sending" :label="$t('meeting.assembly.convocation_accounts')" :hint="$t('meeting.assembly.convocation_accounts_help')" persistent-hint class="mt-4"></v-select>
          <v-alert v-else type="info" variant="tonal" density="compact" class="mt-4">{{ $t('meeting.assembly.convocation_noaccounts') }}</v-alert>
          <v-alert v-if="incomplete" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="mt-4">{{ $t('meeting.assembly.convocation_incomplete') }}</v-alert>
          <v-alert v-if="withoutAddress" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="mt-4">{{ $t('meeting.assembly.convocation_noaddress', { names: withoutAddress }) }}</v-alert>
          <v-alert v-if="assembly.region === 'fr'" type="info" variant="tonal" density="compact" class="mt-4">{{ $t('meeting.assembly.convocation_fr') }}</v-alert>
        </v-card-text>
        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" :disabled="sending" @click="convocationdiag = false">{{ $t('form.cancel') }}</v-btn>
          <v-btn color="primary" variant="text" :disabled="sending" @click="generateConvocation">{{ $t('meeting.assembly.convocation_generate') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog v-model="sheetdiag" max-width="600" persistent>
      <v-card>
        <v-card-title>{{ $t('meeting.assembly.attendancesheet') }}</v-card-title>
        <v-card-text>
          <p>{{ $t('meeting.assembly.attendancesheet_descr') }}</p>
          <v-alert v-if="withoutAddress" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="mt-4">{{ $t('meeting.assembly.convocation_noaddress', { names: withoutAddress }) }}</v-alert>
        </v-card-text>
        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" :disabled="sending" @click="sheetdiag = false">{{ $t('form.cancel') }}</v-btn>
          <v-btn v-if="assembly.attendancesheet" variant="text" :disabled="sending" @click="openDocument(assembly.attendancesheet)">{{ $t('meeting.assembly.attendancesheet_view') }}</v-btn>
          <v-btn color="primary" variant="text" :disabled="sending" @click="generateSheet">{{ $t(assembly.attendancesheet ? 'meeting.assembly.attendancesheet_replace' : 'meeting.assembly.attendancesheet_generate') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog v-model="minutesdiag" max-width="600" persistent>
      <v-card>
        <v-card-title>{{ $t('meeting.assembly.minutes') }}</v-card-title>
        <v-form @submit.prevent="$validated($event, generateMinutes)">
          <v-card-text>
            <p class="mb-4">{{ $t('meeting.assembly.minutes_descr') }}</p>
            <v-text-field v-for="key in ['president', 'secretary', 'scrutineers']" :key="key" v-model="bureau[key]" maxlength="200" :disabled="sending" :label="$t('meeting.assembly.' + key)"></v-text-field>
          </v-card-text>
          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" :disabled="sending" @click="minutesdiag = false">{{ $t('form.cancel') }}</v-btn>
            <v-btn color="primary" variant="text" type="submit" :disabled="sending">{{ $t('meeting.assembly.minutes_generate') }}</v-btn>
          </v-card-actions>
        </v-form>
      </v-card>
    </v-dialog>
    <EstateSharesDialog ref="shares" :condoid="$route.params.condoid" @saved="changeState('opened')" />
  </v-card>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import AssemblyAgenda from '../../components/AssemblyAgenda.vue'
import AssemblyGuide from '@/components/AssemblyGuide.vue'
import AssemblyPapers from '@/components/AssemblyPapers.vue'
import AssemblyParticipants from '../../components/AssemblyParticipants.vue'
import AssemblyResults from '../../components/AssemblyResults.vue'
import AssemblyForm from '../../components/form/AssemblyForm.vue'
import EstateSharesDialog from '../../components/form/EstateSharesDialog.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName } from '@/utils/assembly'

const ACTIONS = {
  draft: [
    { state: 'published', label: 'meeting.assembly.publish', color: 'primary' },
    { state: 'canceled', label: 'meeting.assembly.cancel', color: 'error' }
  ],
  published: [
    { state: 'opened', label: 'meeting.assembly.openvotes', color: 'primary' },
    { state: 'canceled', label: 'meeting.assembly.cancel', color: 'error' }
  ],
  opened: [
    { state: 'closed', label: 'meeting.assembly.close', color: 'primary' },
    { state: 'failed', label: 'meeting.assembly.fail', color: 'error' }
  ]
}

export default {
  name: 'Assembly',
  components: {
    AssemblyAgenda,
    AssemblyGuide,
    AssemblyPapers,
    AssemblyParticipants,
    AssemblyResults,
    AssemblyForm,
    EstateSharesDialog
  },
  data: () => ({
    tab: 'agenda',
    sending: false,
    statediag: false,
    minutesdiag: false,
    convocationdiag: false,
    sheetdiag: false,
    years: [],
    accounts: undefined,
    bureau: {},
    action: { state: 'published', label: 'meeting.assembly.publish' },
    assembly: {
      type: 'ordinary',
      refs: {}
    }
  }),
  computed: {
    ...mapStores(useAuthStore, useCondoStore),
    canWrite () {
      return this.condoStore.hasWritePermission
    },
    canEdit () {
      return this.canWrite && ['draft', 'published', 'canceled'].includes(this.assembly.state) && !this.assembly.convocation
    },
    /** The managers choose them, then the participants can read them until the end of the assembly. */
    hasPapers () {
      return this.condoStore.canAudit || (['published', 'opened'].includes(this.assembly.state) && this.assembly.papers?.length > 0)
    },
    withoutAddress () {
      return (this.assembly.participants || []).filter(({ refs }) => !refs?.owner?.contact?.address?.street).map(({ refs }) => getName(refs?.owner)).join(', ')
    },
    incomplete () {
      return !this.assembly.place || (this.assembly.region === 'fr' && !this.assembly.consultation)
    },
    actions () {
      return ACTIONS[this.assembly.state] || []
    },
    /** What the law expects, but the manager can have a good reason to continue */
    warning () {
      if (this.action.state === 'closed' && this.assembly.results?.items.some(({ secondvote }) => secondvote)) {
        return this.$t('meeting.assembly.secondvote_pending')
      }
      const days = (new Date(this.assembly.date) - new Date()) / (24 * 3600 * 1000)
      if (this.action.state === 'published' && this.assembly.region === 'fr' && days < 21) {
        return this.$t('meeting.assembly.notice_short')
      }
      return undefined
    },
    /** The ones the user still has to answer for. */
    ownParticipants () {
      const userid = this.authStore.user?._id
      return (this.assembly.participants || []).filter(({ owner, procuration, correspondence, attend, voted }) => (procuration || owner) === userid && !correspondence &&
        ((this.assembly.state === 'opened' && !voted) || (this.assembly.state === 'published' && !attend && !procuration)))
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    getName,
    getVoteLink ({ code }) {
      return '/condominium/' + this.assembly.condo + '/meeting/' + this.assembly._id + '/participant/' + encodeURIComponent(code) + '/vote'
    },
    refresh () {
      return CondominiumService.getAssembly(this.$route.params.condoid, this.$route.params.assemblyid, true).then(
        (assembly) => {
          this.assembly = assembly
        },
        UIService.showRestError
      )
    },
    openMinutes () {
      this.bureau = { ...this.assembly.bureau }
      this.minutesdiag = true
    },
    generateMinutes () {
      return this.generate('generateAssemblyMinutes', this.bureau)
    },
    generateConvocation () {
      return this.generate('generateAssemblyConvocation', { accounts: this.accounts || undefined })
    },
    /** The accounts of the last closed year are proposed when they still have to be approved. */
    async openConvocation () {
      try {
        const exercises = await CondominiumService.getAccountingExercises(this.assembly.condo)
        this.years = exercises.filter(({ state }) => state === 'closed').sort((a, b) => b.fromdate.localeCompare(a.fromdate))
        this.accounts = this.assembly.type === 'ordinary' && !this.years[0]?.approval ? this.years[0]?._id : undefined
        this.convocationdiag = true
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    openDocument (docid) {
      this.$router.push('/condominium/' + this.assembly.condo + '/document/' + docid)
    },
    async generateSheet () {
      if (await this.generate('generateAssemblyAttendanceSheet')) {
        this.openDocument(this.assembly.attendancesheet)
      }
    },
    async generate (method, ...params) {
      this.sending = true
      try {
        await CondominiumService[method](this.$route.params.condoid, this.$route.params.assemblyid, ...params)
        this.minutesdiag = false
        this.convocationdiag = false
        this.sheetdiag = false
        if (this.tab === 'properties') {
          this.tab = 'agenda'
        }
        await this.refresh()
        return true
      } catch (error) {
        UIService.showRestError(error, this.$t('error.creation'))
        return false
      } finally {
        this.sending = false
      }
    },
    askState (action) {
      this.action = action
      this.statediag = true
    },
    async changeState (state) {
      this.statediag = false
      this.sending = true
      try {
        await CondominiumService.updateAssemblyState(this.$route.params.condoid, this.$route.params.assemblyid, state)
        await this.refresh()
        if (state === 'closed') {
          this.tab = 'results'
        }
      } catch (error) {
        if (UIService.isMissingShares(error)) {
          this.$refs.shares.open(error.data)
        } else {
          UIService.showRestError(error, this.$t('error.form.update'))
        }
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
