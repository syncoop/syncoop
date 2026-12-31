<template>
  <v-card>
    <v-card-title class="d-flex align-center flex-wrap">
      {{ $t('meeting.assembly.' + assembly.type) }}: {{ assembly.label }}
      <v-spacer></v-spacer>
      <v-chip class="ma-2" size="small" v-if="assembly.state">{{ $t('meeting.assembly.state.' + assembly.state) }}</v-chip>
      <template v-if="canWrite">
        <PosterDialog v-if="['draft', 'published'].includes(assembly.state)" :assembly="assembly" />
        <v-btn v-for="action in actions" :key="action.state" class="ma-2" :color="action.color" :disabled="sending" size="small" @click="askState(action)">{{ $t(action.label) }}</v-btn>
      </template>
      <v-btn v-if="canWrite && assembly.convocation" class="ma-2" color="primary" size="small" prepend-icon="mdi-email-open" @click="$router.push('/condominium/' + assembly.condo + '/document/' + assembly.convocation)">{{ $t('meeting.assembly.convocation') }}</v-btn>
      <v-btn v-else-if="canWrite && assembly.state === 'published'" class="ma-2" color="primary" size="small" prepend-icon="mdi-email-plus" :loading="sending" @click="openConvocation">{{ $t('meeting.assembly.convocation_generate') }}</v-btn>
      <v-btn v-if="canWrite && ['published', 'opened', 'closed'].includes(assembly.state)" class="ma-2" color="primary" size="small" prepend-icon="mdi-draw" :loading="sending" @click="openSheet">{{ $t('meeting.assembly.attendancesheet') }}</v-btn>
      <v-btn v-if="assembly.minutes" class="ma-2" color="primary" size="small" prepend-icon="mdi-file-document" @click="$router.push('/condominium/' + assembly.condo + '/document/' + assembly.minutes)">{{ $t('meeting.assembly.minutes') }}</v-btn>
      <v-btn v-else-if="canWrite && assembly.state === 'closed'" class="ma-2" color="primary" size="small" prepend-icon="mdi-file-document-plus" :loading="sending" @click="openMinutes">{{ $t('meeting.assembly.minutes_generate') }}</v-btn>
    </v-card-title>
    <v-card-subtitle v-if="assembly.date">{{ $datetime(assembly.date) }}<template v-if="assembly.place"> - {{ assembly.place }}</template> - {{ $t('meeting.assembly.' + assembly.type + '_descr') }}</v-card-subtitle>
    <v-card-text>
      <AssemblyLive :assembly="assembly" :refresh="refresh" :manager="canWrite" @connection="connected = $event">
        <div v-for="p in ownParticipants" :key="p.code + assembly.live.item" class="mb-4">
          <strong>{{ getName(p.refs?.owner) }} · {{ $t('meeting.assembly.votecount', { count: p.weight, total: assembly.totalweight }) }}</strong>
          <AssemblyBallot :assembly="assembly" :participant="p" :connected="connected" :sending="sending" @vote="(item, choice) => cast(p, item, choice)" />
        </div>
      </AssemblyLive>
      <v-alert v-if="ownParticipants.length > 0 && !assembly.live" type="info" variant="tonal" class="mb-4">
        {{ $t(assembly.state === 'opened' ? 'meeting.assembly.vote_todo' : 'meeting.assembly.attendance_todo') }}
        <div>
          <v-btn v-for="participant in ownParticipants" :key="participant.owner" class="mt-2 mr-2" color="primary" size="small" prepend-icon="mdi-vote" @click="$router.push(getVoteLink(participant))">{{ getName(participant.refs?.owner) }}</v-btn>
        </div>
      </v-alert>
      <SheetSignButton v-if="canSignSheet" :name="authStore.user?.contact ? authStore.user.contact.firstname + ' ' + authStore.user.contact.lastname : undefined" :save="signSheet" @signed="refresh" />
      <AssemblyChecks v-if="canWrite && ['draft', 'published'].includes(assembly.state)" :assembly="assembly" @go="tab = $event" />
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
        <v-tab v-if="canWrite && assembly.region === 'fr' && assembly.state === 'closed'" value="decisions">{{ $t('ag.decisions') }}</v-tab>
        <v-tab value="papers" v-if="hasPapers">
          {{ $t('meeting.assembly.papers') }}
        </v-tab>
        <v-tab value="sheet" v-if="hasSheet">
          {{ $t('meeting.assembly.attendancesheet') }}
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
        <v-tabs-window-item v-if="canWrite && assembly.region === 'fr' && assembly.state === 'closed'" value="decisions">
          <AssemblyDecisions :key="assembly._id" :assembly="assembly" />
        </v-tabs-window-item>
        <v-tabs-window-item value="papers" v-if="hasPapers">
          <AssemblyPapers :assembly="assembly" @changed="refresh" />
        </v-tabs-window-item>
        <v-tabs-window-item value="sheet" v-if="hasSheet">
          <AssemblySheet :key="assembly.state" :assembly="assembly" @changed="refresh" />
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
          <v-select v-if="contracts.length" v-model="contract" :items="contracts" item-title="name" item-value="_id" clearable
            :disabled="sending" :label="$t('office.enclose')" :hint="$t('office.encloseHint')" persistent-hint class="mt-4" />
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
          <v-radio-group v-if="!assembly.attendancesheet" v-model="screen" :label="$t('meeting.assembly.sheet_mode')" :disabled="sending">
            <v-radio :value="false" :label="$t('meeting.assembly.sheet_paper')"></v-radio>
            <v-radio :value="true" :label="$t('meeting.assembly.sheet_screen')"></v-radio>
          </v-radio-group>
          <p>{{ $t(screen ? 'meeting.assembly.sheet_screen_descr' : 'meeting.assembly.attendancesheet_descr') }}</p>
          <v-alert v-if="withoutAddress" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="mt-4">{{ $t('meeting.assembly.convocation_noaddress', { names: withoutAddress }) }}</v-alert>
        </v-card-text>
        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" :disabled="sending" @click="sheetdiag = false">{{ $t('form.cancel') }}</v-btn>
          <v-btn v-if="assembly.attendancesheet" variant="text" :disabled="sending" @click="openDocument(assembly.attendancesheet)">{{ $t('meeting.assembly.attendancesheet_view') }}</v-btn>
          <v-btn v-if="screen" color="primary" variant="text" :disabled="sending" @click="startSheet">{{ $t('meeting.assembly.sheet_start') }}</v-btn>
          <v-btn v-else color="primary" variant="text" :disabled="sending" @click="generateSheet">{{ $t(assembly.attendancesheet ? 'meeting.assembly.attendancesheet_replace' : 'meeting.assembly.attendancesheet_generate') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog v-model="minutesdiag" max-width="600" persistent>
      <v-card>
        <v-card-title>{{ $t('meeting.assembly.minutes') }}</v-card-title>
        <v-form @submit.prevent="$validated($event, generateMinutes)">
          <v-card-text>
            <p class="mb-4">{{ $t('meeting.assembly.minutes_descr') }}</p>
            <BureauFields v-model="bureau" :names="names" :disabled="sending" />
            <v-alert v-if="isSyndicChair" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="mt-4">{{ $t('meeting.assembly.names_syndic') }}</v-alert>
            <v-checkbox v-model="electronic" :label="$t('meeting.assembly.minutes_electronic')" :hint="$t('meeting.assembly.minutes_electronic_help')" persistent-hint :disabled="sending" class="mt-2"></v-checkbox>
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
import PosterDialog from '@/components/PosterDialog.vue'
import AssemblyDecisions from '@/components/AssemblyDecisions.vue'
import AssemblyChecks from '@/components/AssemblyChecks.vue'
import AssemblyBallot from '@/components/AssemblyBallot.vue'
import AssemblyLive from '@/components/AssemblyLive.vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import AssemblyAgenda from '../../components/AssemblyAgenda.vue'
import AssemblyGuide from '@/components/AssemblyGuide.vue'
import AssemblyPapers from '@/components/AssemblyPapers.vue'
import AssemblyParticipants from '../../components/AssemblyParticipants.vue'
import AssemblyResults from '../../components/AssemblyResults.vue'
import AssemblySheet from '@/components/AssemblySheet.vue'
import BureauFields from '@/components/BureauFields.vue'
import SheetSignButton from '@/components/SheetSignButton.vue'
import AssemblyForm from '../../components/form/AssemblyForm.vue'
import EstateSharesDialog from '../../components/form/EstateSharesDialog.vue'
import CondominiumService from '@/services/CondominiumService'
import SignatureService from '@/services/SignatureService'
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
    PosterDialog,
    AssemblyDecisions,
    AssemblyChecks,
    AssemblyLive,
    AssemblyBallot,
    AssemblyAgenda,
    AssemblyGuide,
    AssemblyPapers,
    AssemblyParticipants,
    AssemblyResults,
    AssemblyForm,
    AssemblySheet,
    BureauFields,
    EstateSharesDialog,
    SheetSignButton
  },
  data: () => ({
    connected: false,
    tab: 'agenda',
    sending: false,
    statediag: false,
    minutesdiag: false,
    convocationdiag: false,
    contracts: [],
    contract: null,
    sheetdiag: false,
    years: [],
    accounts: undefined,
    bureau: {},
    names: [],
    managers: [],
    electronic: false,
    screen: false,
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
    hasSheet () {
      return this.condoStore.canAudit && !!this.assembly.sheet?.electronic && ['published', 'opened', 'closed'].includes(this.assembly.state)
    },
    /** For themselves, or for those they represent. */
    canSignSheet () {
      const userid = this.authStore.user?._id
      const { state, sheet, attendancesheet, participants = [] } = this.assembly
      return state === 'opened' && !!sheet?.electronic && !attendancesheet && !sheet.signed.includes(userid) &&
        participants.some(({ owner, procuration, correspondence }) => procuration === userid || (!procuration && !correspondence && owner === userid))
    },
    /** The law only forbids it for a condominium. */
    isSyndicChair () {
      return this.assembly.region === 'fr' && this.condoStore.getCondo?.type !== 'sci' && this.managers.includes(this.bureau.president)
    },
    withoutAddress () {
      return (this.assembly.participants || []).filter(({ refs }) => !refs?.owner?.contact?.address?.street).map(({ refs }) => getName(refs?.owner)).join(', ')
    },
    incomplete () {
      return (!this.assembly.remoteOnly && !this.assembly.place) || (this.assembly.region === 'fr' && !this.assembly.consultation)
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
        ((this.assembly.state === 'opened' && (!voted || this.assembly.live)) || (this.assembly.state === 'published' && !attend && !procuration)))
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    getName,
    async cast (participant, item, choice) {
      this.sending = true
      try {
        await CondominiumService.setAssemblyParticipantVote(this.assembly.condo, this.assembly._id, participant.code, choice, item._id)
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        await this.refresh()
        this.sending = false
      }
    },
    getVoteLink ({ code }) {
      return '/condominium/' + this.assembly.condo + '/meeting/' + this.assembly._id + '/participant/' + encodeURIComponent(code) + '/vote'
    },
    async refresh (live = false) {
      const { condoid, assemblyid } = this.$route.params
      try {
        const reuse = live === true && this.assembly.state === 'opened'
        const assembly = await CondominiumService.getAssembly(condoid, assemblyid, !reuse)
        if (reuse) {
          const previous = this.assembly.participants
          if (assembly.participants.some((p, index) => previous[index]?.owner !== p.owner || previous[index]?.procuration !== p.procuration)) return this.refresh()
          assembly.participants.forEach((p, index) => { p.refs = previous[index].refs })
          assembly.refs = this.assembly.refs
        }
        if (this.assembly.live?.revision > assembly.live?.revision || (this.assembly.state === 'closed' && assembly.state === 'opened')) return
        this.assembly = assembly
      } catch (error) {
        if (live !== true) UIService.showRestError(error)
        return false
      }
    },
    async openMinutes () {
      try {
        const { names, managers } = await SignatureService.callAssembly(this.assembly.condo, this.assembly._id, 'get', '/names')
        Object.assign(this, { names, managers, bureau: { ...this.assembly.bureau }, electronic: !!this.assembly.sheet?.electronic, minutesdiag: true })
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    async generateMinutes () {
      if (await this.generate('generateAssemblyMinutes', { ...this.bureau, electronic: this.electronic }) && this.electronic) {
        this.$router.push('/condominium/' + this.assembly.condo + '/document/' + this.assembly.minutes + '?sign=1')
      }
    },
    openSheet () {
      if (this.hasSheet) {
        this.tab = 'sheet'
      } else {
        this.screen = false
        this.sheetdiag = true
      }
    },
    async startSheet () {
      this.sending = true
      try {
        await SignatureService.callAssembly(this.assembly.condo, this.assembly._id, 'put', '/sheet', { electronic: true })
        this.sheetdiag = false
        await this.refresh()
        this.tab = 'sheet'
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    },
    signSheet (image) {
      return SignatureService.callAssembly(this.assembly.condo, this.assembly._id, 'post', '/sheet/own', { image })
    },
    generateConvocation () {
      return this.generate('generateAssemblyConvocation', { accounts: this.accounts || undefined, contract: this.contract || undefined })
    },
    /** The accounts of the last closed year are proposed when they still have to be approved. */
    async openConvocation () {
      try {
        this.contract = null
        this.contracts = this.assembly.region === 'fr' ? await CondominiumService.assemblyContracts(this.assembly.condo, this.assembly._id) : []
        const exercises = await CondominiumService.getAccountingExercises(this.assembly.condo)
        this.years = exercises.filter(({ state }) => state === 'closed').sort((a, b) => b.fromdate.localeCompare(a.fromdate))
        this.accounts = this.years.find(year => year._id === this.assembly.preparedAccounts)?._id ??
          (this.assembly.type === 'ordinary' && !this.years[0]?.approval ? this.years[0]?._id : undefined)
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
