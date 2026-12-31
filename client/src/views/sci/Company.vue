<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ condoStore.properties.name }}</h3>
    <v-tabs v-model="tab">
      <v-tab value="company">{{ $t('sci.company') }}</v-tab>
      <v-tab value="associates">{{ $t('sci.associates') }}</v-tab>
      <v-tab value="properties">{{ $t('sci.properties') }}</v-tab>
      <v-tab value="loans">{{ $t('sci.loans') }}</v-tab>
      <v-tab value="keys">{{ $t('sharekey.list') }}</v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab" class="mt-4">
      <v-tabs-window-item value="company">
        <v-card>
          <v-table density="compact">
            <tbody>
              <tr v-for="[label, value] in details" :key="label"><th>{{ label }}</th><td>{{ value }}</td></tr>
            </tbody>
          </v-table>
          <v-card-actions v-if="canWrite">
            <v-btn color="primary" variant="text" @click="editCompany">{{ $t('form.edit') }}</v-btn>
            <v-spacer></v-spacer>
            <v-btn color="error" variant="text" @click="removeCompany">{{ $t('form.delete.button') }}</v-btn>
          </v-card-actions>
        </v-card>
        <OrganisationTransfer v-if="canWrite" :key="condoid" :entity="condoStore.properties" />
      </v-tabs-window-item>

      <v-tabs-window-item value="associates">
        <v-card>
          <AssociatesTable :associates="associates">
            <template #actions="{ associate }" v-if="canWrite">
              <BookletDialog v-if="!condoStore.isOwner && (associate.bare || associate.usufruct)" :owner="associate.user || associate.guest" />
              <v-btn v-if="associate.guest && !alreadyLinked" variant="text" color="primary" size="small" prepend-icon="mdi-account-check-outline"
                @click="linkSelf(associate)">{{ $t('sci.owner.me') }}</v-btn>
              <v-btn icon="mdi-pencil" variant="text" size="small" :title="$t('form.edit')" @click="editAssociate(associate)"></v-btn>
              <v-btn icon="mdi-delete" variant="text" size="small" :title="$t('form.remove')" @click="askRemoval(associate.name, '/associate/' + associate._id)"></v-btn>
            </template>
          </AssociatesTable>
          <v-card-actions v-if="canWrite">
            <v-btn color="primary" variant="text" @click="editAssociate()">{{ $t('sci.associate_add') }}</v-btn>
            <v-btn color="primary" variant="text" @click="moveShares" :disabled="associates.length === 0">{{ $t('sci.move') }}</v-btn>
          </v-card-actions>
        </v-card>
        <v-card class="mt-6">
          <v-card-title>{{ $t('sci.moves') }}</v-card-title>
          <v-table density="compact">
            <tbody>
              <tr v-for="move in moves" :key="move._id">
                <td>{{ formatDay(move.date) }}</td>
                <td>{{ getAssociateName(move.from) || $t('sci.move_created') }} → {{ getAssociateName(move.to) || $t('sci.move_canceled') }}</td>
                <td>{{ move.count }} ({{ $t('sci.right_' + move.right) }})</td>
                <td>{{ move.note }}</td>
                <td class="text-right" v-if="canWrite">
                  <v-btn icon="mdi-delete" variant="text" size="small" :title="$t('form.remove')" @click="askRemoval($t('sci.move') + ' ' + formatDay(move.date), '/move/' + move._id)"></v-btn>
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-card>
        <OwnerAccounts v-if="isOwner" :key="accounts" />
      </v-tabs-window-item>

      <v-tabs-window-item value="properties">
        <v-card v-for="{ building, lots } in propertyGroups" :key="building?._id || 'other'" :id="building && 'building-' + building._id" class="mb-6" :variant="building ? 'outlined' : 'flat'">
          <template v-if="building">
            <v-card-title><router-link :to="'/condominium/' + condoid + '/building/' + building._id">{{ building.label }}</router-link></v-card-title>
            <v-card-subtitle v-if="building.address">{{ building.address.street }}, {{ building.address.postalcode }} {{ building.address.city }}</v-card-subtitle>
          </template>
          <h4 v-else-if="buildings.length" class="text-title-large mb-4">{{ $t('sci.building.others') }}</h4>
          <v-card-text>
            <p v-if="building?.note" class="mb-4 text-pre-line">{{ building.note }}</p>
            <PortfolioList v-if="lots.length" :items="lots" preference="properties" :scope="'properties-' + (building?._id || 'other')" :focus="$route.query.property" :texts="propertyTexts" :columns="['sci.property', 'sci.type', 'sci.area']">
              <template #property="{ item }">{{ item.label }}</template>
              <template #type="{ item }">{{ $t('sci.type_' + item.type) }}</template>
              <template #area="{ item }">{{ item.area ? item.area + ' m²' : '—' }}</template>
              <template #card="{ item: property }">
                <div :id="'property-' + property._id" :class="{ 'bg-surface-variant': $route.query.property === property._id }">
                  <PropertyCard :condoid="condoid" :property="property" :part="building ? getPart(building, property) : undefined" :picture="pictures[property._id]" :search="searchPictures" :canWrite="canWrite" @change="loadPictures" @edit="editProperty(property)" @remove="askRemoval(property.label, '/property/' + property._id)" :privateFiles="privateFiles" @files="loadPrivateFiles" @owners="tab = 'associates'" />
                </div>
              </template>
            </PortfolioList>
            <p v-else>{{ $t('sci.building.empty') }}</p>
          </v-card-text>
          <v-card-actions v-if="building && canWrite">
            <v-btn color="primary" variant="text" @click="editProperty(undefined, building)">{{ $t('sci.property_add') }}</v-btn>
            <v-btn variant="text" @click="$refs.lots.open(building)">{{ $t('sci.building.join') }}</v-btn>
            <v-btn variant="text" @click="editBuilding(building)">{{ $t('sci.building.edit') }}</v-btn>
            <v-btn v-if="lots.length === 0" variant="text" @click="askRemoval(building.label, '/building/' + building._id)">{{ $t('form.remove') }}</v-btn>
          </v-card-actions>
        </v-card>
        <template v-if="canWrite">
          <v-btn class="mt-4 mr-2" color="primary" @click="editProperty()">{{ $t('sci.property_add') }}</v-btn>
          <v-btn class="mt-4" color="primary" variant="tonal" prepend-icon="mdi-office-building" @click="$refs.lots.open()">{{ $t('sci.building.add') }}</v-btn>
        </template>
      </v-tabs-window-item>

      <v-tabs-window-item value="loans">
        <v-card>
          <v-table density="compact" v-if="loans.length > 0">
            <thead>
              <tr>
                <th>{{ $t('sci.loan') }}</th><th class="text-right">{{ $t('sci.amount') }}</th><th class="text-right">{{ $t('sci.rate') }}</th>
                <th class="text-right">{{ $t('sci.payment') }}</th><th class="text-right">{{ $t('sci.remaining') }}</th><th>{{ $t('sci.enddate') }}</th><th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="loan in loans" :key="loan._id">
                <td>{{ loan.label }}</td>
                <td class="text-right"><MoneyValue :value="loan.amount" nomark /></td>
                <td class="text-right">{{ loan.rate }} %</td>
                <td class="text-right"><MoneyValue :value="loan.payment" nomark /></td>
                <td class="text-right"><MoneyValue :value="loan.remaining" nomark /></td>
                <td>{{ formatDay(loan.enddate) }}</td>
                <td class="text-right text-no-wrap">
                  <PrivateFiles kind="loan" :target="loan" :files="privateFiles" @change="loadPrivateFiles" @owners="tab = 'associates'" />
                  <v-btn icon="mdi-table" variant="text" size="small" :title="$t('sci.schedule')" @click="showSchedule(loan)"></v-btn>
                  <template v-if="canWrite">
                    <v-btn icon="mdi-pencil" variant="text" size="small" :title="$t('form.edit')" @click="editLoan(loan)"></v-btn>
                    <v-btn icon="mdi-delete" variant="text" size="small" :title="$t('form.remove')" @click="askRemoval(loan.label, '/loan/' + loan._id)"></v-btn>
                  </template>
                </td>
              </tr>
            </tbody>
          </v-table>
          <v-card-text>{{ $t('sci.loans_help') }}</v-card-text>
          <v-card-actions v-if="canWrite"><v-btn color="primary" variant="text" @click="editLoan()">{{ $t('form.add') }}</v-btn></v-card-actions>
        </v-card>
      </v-tabs-window-item>

      <v-tabs-window-item value="keys">
        <ShareKeys ref="keys" :condoid="condoid" :items="properties" :readOnly="!canWrite" />
      </v-tabs-window-item>
    </v-tabs-window>

    <v-dialog v-model="scheduleShown" max-width="800" scrollable>
      <v-card>
        <v-card-title>{{ $t('sci.schedule') }}</v-card-title>
        <v-card-text>
          <v-table density="compact">
            <thead><tr><th>#</th><th>{{ $t('sci.date') }}</th><th v-for="key in scheduleKeys" :key="key" class="text-right">{{ $t('sci.schedule_' + key) }}</th></tr></thead>
            <tbody>
              <tr v-for="line in schedule" :key="line.n">
                <td>{{ line.n }}</td><td>{{ formatDay(line.date) }}</td>
                <td v-for="key in scheduleKeys" :key="key" class="text-right"><MoneyValue :value="line[key]" nomark /></td>
              </tr>
            </tbody>
          </v-table>
        </v-card-text>
        <v-card-actions><v-spacer></v-spacer><v-btn variant="text" @click="scheduleShown = false">{{ $t('form.close') }}</v-btn></v-card-actions>
      </v-card>
    </v-dialog>
    <BuildingLots ref="lots" :condoid="condoid" :properties="properties" @saved="refresh" />
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import OrganisationTransfer from '@/components/OrganisationTransfer.vue'
import BookletDialog from '@/components/BookletDialog.vue'
import BuildingLots from '@/components/sci/BuildingLots.vue'
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import PrivateFiles from '@/components/sci/PrivateFiles.vue'
import PropertyCard from '@/components/sci/PropertyCard.vue'
import PortfolioList from '@/components/PortfolioList.vue'
import AssociatesTable from '@/components/sci/AssociatesTable.vue'
import OwnerAccounts from '@/components/sci/OwnerAccounts.vue'
import ShareKeys from '@/components/ShareKeys.vue'
import CondominiumService from '@/services/CondominiumService'
import SCIService from '@/services/SCIService'
import { useAuthStore } from '@/store/auth'
import { support } from '@/services/support'
import { formatAmount } from '@/plugins/format'
import pictures from '@/utils/pictures'
import { getPlace, getPlaceItems, readPlace } from '@/utils/place'
import sci, { getToday } from '@/utils/sci'

export default {
  name: 'SCICompany',
  mixins: [sci, pictures],
  components: {
    OrganisationTransfer,
    BookletDialog,
    PrivateFiles,
    PropertyCard,
    PortfolioList,
    BuildingLots,
    FormDialog,
    MoneyValue,
    AssociatesTable,
    OwnerAccounts,
    ShareKeys
  },
  data: () => ({
    tab: 'company',
    accounts: 0, // To read them again
    associates: [],
    moves: [],
    privateFiles: undefined,
    properties: [],
    buildings: [],
    keys: [],
    loans: [],
    schedule: [],
    scheduleShown: false,
    scheduleKeys: ['capital', 'interest', 'insurance', 'total', 'remaining']
  }),
  computed: {
    propertyGroups () {
      const groups = new Map(this.buildings.map(building => [building._id, { building, lots: [] }]))
      const other = { lots: [] }
      for (const property of this.properties) {
        const group = groups.get(property.building) || other
        group.lots.push(property)
      }
      return [...groups.values(), ...(other.lots.length ? [other] : [])]
    },
    alreadyLinked () {
      const userid = useAuthStore().user?._id
      return !userid || this.associates.some(person => person.user === userid)
    },
    company () {
      const company = this.condoStore.properties.company || {}
      const manager = company.managerAssociate && this.getAssociateName(company.managerAssociate)
      return manager ? { ...company, manager } : company
    },
    details () {
      const { siren, regime, capital, manager, address, majorities, reducedrate, vat, vatscope, micro, previouslosses, previousdeferred, previousproperty } = this.company
      const majority = key => majorities && this.$t('meeting.assembly.majority_' + majorities[key])
      const money = value => value ? formatAmount(value) + ' €' : undefined
      const vatlabel = this.$t('sci.vat.' + (vat || 'none')) + (vat && vatscope === 'commissions' ? ' - ' + this.$t('sci.vat.scope_commissions') : '')
      const place = address && address.street + ', ' + address.postalcode + ' ' + address.city
      if (this.isOwner) {
        return [
          [this.$t('sci.name'), this.condoStore.properties.name],
          [this.$t('sci.manager'), manager],
          [this.$t('sci.siren'), siren],
          [this.$t('sci.regime'), this.$t(micro ? 'sci.owner.micro' : 'sci.owner.real')],
          [this.$t('sci.owner.previouslosses'), money(previouslosses)],
          [this.$t('sci.owner.previousdeferred'), money(previousdeferred)],
          [this.$t('sci.owner.previousproperty'), money(previousproperty)],
          [this.$t('sci.vat.title'), vatlabel],
          [this.$t('sci.address'), place]
        ]
      }
      return [
        [this.$t('sci.name'), this.condoStore.properties.name],
        [this.$t('sci.siren'), siren],
        [this.$t('sci.regime'), regime && this.$t('sci.regime_' + regime)],
        [this.$t('sci.capital'), capital && formatAmount(capital) + ' €'],
        [this.$t('sci.manager'), manager],
        [this.$t('sci.address'), place],
        [this.$t('sci.majority_ordinary'), majority('ordinary')],
        [this.$t('sci.majority_extraordinary'), majority('extraordinary')],
        [this.$t('sci.vat.title'), vatlabel],
        ...(regime === 'is' ? [[this.$t('sci.reducedrate'), this.$t(reducedrate ? 'form.yes' : 'form.no')], [this.$t('sci.owner.previouslosses'), money(previouslosses)]] : [])
      ]
    }
  },
  watch: {
    // A link to another tab of the same page
    '$route.query.tab' (tab) {
      if (tab) {
        this.tab = tab
      }
    }
  },
  mounted: function () {
    this.tab = this.$route.query.tab || (this.canWrite ? 'associates' : 'company')
    this.refresh().then(async () => {
      await this.$nextTick()
      const property = this.$route.query.property
      if (property) document.getElementById('property-' + property)?.scrollIntoView({ block: 'center' })
      else if (this.$route.query.building) document.getElementById('building-' + this.$route.query.building)?.scrollIntoView({ block: 'start' })
    })
    this.loadPictures()
  },
  methods: {
    async loadPrivateFiles () {
      if (support.value) {
        this.privateFiles = undefined
        return
      }
      try {
        this.privateFiles = await this.get('/private-files')
      } catch (error) {
        this.privateFiles = undefined
        this.showError(error)
      }
    },
    async refresh () {
      this.loadPrivateFiles()
      try {
        const [associates, moves, properties, buildings, loans, keys] = await Promise.all([...['/associates', '/moves', '/properties', '/buildings', '/loans'].map(path => this.get(path)), SCIService.getShareKeys(this.condoid)])
        ++this.accounts
        Object.assign(this, { associates, moves, properties, buildings, loans, keys })
        this.$refs.keys?.refresh()
      } catch (error) {
        this.showError(error)
      }
    },
    getAssociateName (associateid) {
      return this.associates.find(({ _id }) => _id === associateid)?.name
    },
    editCompany () {
      const majorities = ['simple', 'absolute', 'double', 'unanimity'].map(value => ({ value, label: this.$t('meeting.assembly.majority_' + value) }))
      const { majorities: current, ...company } = this.company
      this.openForm({
        title: this.$t('sci.company'),
        fields: ({ vat, managerAssociate }) => [
          { key: 'name', label: this.$t('sci.name'), required: true },
          { key: 'siren', label: this.$t('sci.siren'), hint: this.isOwner ? this.$t('sci.owner.siren_help') : undefined },
          ...(this.isOwner ? [] : [{ key: 'capital', label: this.$t('sci.capital'), type: 'money' }]),
          ...(!this.isOwner && this.associates.length ? [{
            key: 'managerAssociate', type: 'select', label: this.$t('sci.manager_associate'), hint: this.$t('sci.manager_free'),
            items: this.associates.map(({ _id, name, num }) => ({ value: _id, label: name + ' · ' + num }))
          }] : []),
          ...(managerAssociate ? [] : [{ key: 'manager', label: this.$t('sci.manager') }]),
          ...(this.isOwner ? [
            { key: 'micro', label: this.$t('sci.owner.micro'), hint: this.$t('sci.owner.micro_help'), type: 'checkbox' }
          ] : []),
          ...(this.regime === 'ir' ? [] : [{ key: 'previouslosses', label: this.$t('sci.owner.previouslosses'), hint: this.$t('sci.owner.previous_help'), type: 'money' }]),
          ...(this.isOwner ? [{ key: 'previousdeferred', label: this.$t('sci.owner.previousdeferred'), hint: this.$t('sci.owner.previous_help'), type: 'money' }, { key: 'previousproperty', label: this.$t('sci.owner.previousproperty'), hint: this.$t('sci.owner.previousproperty_help'), type: 'money' }] : []),
          ...(this.regime === 'is' ? [{ key: 'reducedrate', label: this.$t('sci.reducedrate'), hint: this.$t('sci.reducedrate_help'), type: 'checkbox' }] : []),
          { key: 'vat', label: this.$t('sci.vat.title'), type: 'select', items: ['month', 'quarter'].map(value => ({ value, label: this.$t('sci.vat.' + value) })), hint: this.$t('sci.vat.help') },
          ...(vat ? [{ key: 'vatscope', label: this.$t('sci.vat.scope'), type: 'select', items: ['all', 'commissions'].map(value => ({ value, label: this.$t('sci.vat.scope_' + value) })), hint: this.$t('sci.vat.scope_help') }] : []),
          ...(this.isOwner ? [] : [
            { key: 'ordinary', label: this.$t('sci.majority_ordinary'), type: 'select', items: majorities, required: true, hint: this.$t('sci.majority_help') },
            { key: 'extraordinary', label: this.$t('sci.majority_extraordinary'), type: 'select', items: majorities, required: true }
          ]),
          { key: 'address', label: this.$t('sci.address'), type: 'address' }
        ],
        values: { vatscope: this.isOwner ? 'commissions' : 'all', ...company, ...current, name: this.condoStore.properties.name, address: company.address || { country: 'FR' } },
        save: async ({ name, ordinary, extraordinary, vat, vatscope, ...values }) => {
          await SCIService.put(this.condoid, '/company', { name, company: { ...values, ...(vat && { vat, vatscope }), majorities: { ordinary, extraordinary } } })
          this.condoStore.changeCondo(await CondominiumService.getCondo(this.condoid, true))
        }
      })
    },
    removeCompany () {
      this.$refs.dialog.open({
        title: this.$t('form.delete.title'),
        text: this.$t('sci.removal_company', { name: this.condoStore.properties.name }) + '\n\n' + this.$t('books.archive_text'),
        confirm: true,
        save: () => CondominiumService.deleteCondo(this.condoid),
        saved: () => this.$router.push('/user/dashboard')
      })
    },
    linkSelf (associate) {
      this.openForm({
        title: this.$t('sci.owner.me'),
        text: this.$t('sci.owner.link', { name: associate.name }),
        confirm: true,
        save: () => SCIService.put(this.condoid, '/associate/' + associate._id, { self: true })
      })
    },
    editAssociate (associate = undefined) {
      const [firstname, ...lastname] = (associate?.name || '').split(' ')
      const path = '/associate' + (associate ? '/' + associate._id : '')
      this.openForm({
        title: this.$t('sci.associate'),
        text: this.$t('sci.associates_help'),
        fields: [
          { key: 'firstname', label: this.$t('sci.firstname') },
          { key: 'lastname', label: this.$t('sci.lastname') },
          { key: 'email', label: this.$t('user.email') },
          ...(this.isOwner ? [{ key: 'professional', label: this.$t('sci.owner.professional'), hint: this.$t('sci.owner.professional_help'), type: 'checkbox' }] : [])
        ],
        values: { firstname, lastname: lastname.join(' '), email: associate?.email, ...(this.isOwner && { professional: !!associate?.professional }) },
        save: values => associate ? SCIService.put(this.condoid, path, values) : SCIService.post(this.condoid, path, values)
      })
    },
    moveShares () {
      const items = this.associates.map(({ _id, name }) => ({ value: _id, label: name }))
      this.openForm({
        title: this.$t('sci.move'),
        text: this.$t('sci.move_help'),
        fields: ({ from, to }) => [
          { key: 'date', label: this.$t('sci.date'), type: 'date', required: true },
          { key: 'from', label: this.$t('sci.move_from'), type: 'select', items, required: !to },
          { key: 'to', label: this.$t('sci.move_to'), type: 'select', items, required: !from },
          { key: 'count', label: this.$t('sci.shares'), type: 'number', step: 1, min: 1, required: true },
          ...(from && to ? [{ key: 'right', label: this.$t('sci.right'), type: 'select', required: true, items: ['full', 'usufruct', 'bare'].map(value => ({ value, label: this.$t('sci.right_' + value) })) }] : []),
          { key: 'note', label: this.$t('sci.note'), type: 'textarea' }
        ],
        values: { date: getToday(), right: 'full' },
        save: values => SCIService.post(this.condoid, '/move', { ...values, right: values.from && values.to ? values.right : 'full' })
      })
    },
    propertyTexts (property) {
      const { street, postalcode, city } = property.address || {}
      return [property.label, this.$t('sci.type_' + property.type), street, postalcode, city]
    },
    /** Percent of the building. */
    getPart ({ key }, { _id }) {
      const shares = this.keys.find(item => item._id === key)?.shares || []
      const value = shares.find(({ item }) => item === _id)?.value
      return value ? Math.round(value / shares.reduce((total, share) => total + share.value, 0) * 1000) / 10 : undefined
    },
    editBuilding (building) {
      this.openForm({
        title: this.$t('sci.building.edit'), width: 900, text: this.$t('sci.building.help'),
        fields: [
          { key: 'label', label: this.$t('sci.label'), required: true },
          { key: 'address', label: this.$t('sci.address_property'), type: 'address' },
          { key: 'purchasedate', label: this.$t('sci.purchasedate'), type: 'date' },
          { key: 'note', label: this.$t('sci.note'), type: 'textarea' }
        ],
        values: { ...building, address: building.address || { country: 'FR' } },
        save: values => SCIService.put(this.condoid, '/building/' + building._id, values)
      })
    },
    async editProperty (property = undefined, parent = undefined) {
      let linkable = []
      try {
        linkable = await this.get('/linkable')
      } catch (error) {
        this.showError(error)
      }
      const current = property?.link
      for (const estate of current ? [current.estate, ...(current.annexes || [])] : []) {
        if (!linkable.some(item => item.estate === estate)) {
          linkable.push({ estate, condo: current.condo, label: this.$t('sci.linked') })
        }
      }
      const options = items => items.map(({ estate, label }) => ({ value: estate, label }))
      const annexOptions = estate => {
        const condo = linkable.find(item => item.estate === estate)?.condo
        return linkable.filter(item => item.condo === condo && item.estate !== estate)
      }
      this.openForm({
        title: this.$t('sci.property'),
        fields: ({ type, tourist, mainhome, building, estate, ownaddress }) => [
          { key: 'label', label: this.$t('sci.label'), required: true },
          ...(this.buildings.length > 0 ? [{ key: 'building', label: this.$t('sci.building.title'), type: 'select', items: this.buildings.map(({ _id, label }) => ({ value: _id, label })) }] : []),
          ...(building ? [{ key: 'share', label: this.$t('sci.building.share'), type: 'number', hint: this.$t('sci.building.share_help') }] : []),
          { key: 'type', label: this.$t('sci.type'), type: 'select', required: true, items: ['dwelling', 'commercial', 'parking', 'other'].map(value => ({ value, label: this.$t('sci.type_' + value) })) },
          { key: 'area', label: this.$t('sci.area'), type: 'number', suffix: 'm²' },
          ...(type === 'dwelling' ? [{ key: 'dwellingtype', label: this.$t('sci.market.dwellingtype'), type: 'select', items: ['house', 'flat'].map(value => ({ value, label: this.$t('sci.market.' + value) })) }] : []),
          ...(type === 'dwelling' ? [{ key: 'energyclass', label: this.$t('sci.energyclass'), type: 'select', items: [...'ABCDEFG'].map(value => ({ value, label: value })), hint: this.$t('sci.energyclass_help') }] : []),
          { key: 'purchasedate', label: this.$t('sci.purchasedate'), type: 'date' },
          { key: 'purchaseprice', label: this.$t('sci.purchaseprice'), type: 'money' },
          ...(type === 'dwelling' ? [{ key: 'tourist', label: this.$t('sci.seasonal.tourist'), type: 'checkbox' }] : []),
          ...(type === 'dwelling' && tourist ? [
            { key: 'number', label: this.$t('sci.seasonal.number'), hint: this.$t('sci.seasonal.number_help') },
            { key: 'classifieduntil', label: this.$t('sci.seasonal.classifieduntil'), hint: this.$t('sci.seasonal.classifieduntil_help'), type: 'date' },
            { key: 'services', label: this.$t('sci.seasonal.services'), hint: this.$t('sci.seasonal.services_help'), type: 'checkbox' },
            { key: 'mainhome', label: this.$t('sci.seasonal.mainhome'), type: 'checkbox' },
            ...(mainhome ? [{ key: 'limit', label: this.$t('sci.seasonal.limit'), hint: this.$t('sci.seasonal.limit_help'), type: 'number', step: 1, min: 1, max: 366 }] : [])
          ] : []),
          ...(linkable.length > 0 ? [{ key: 'estate', label: this.$t('sci.link'), type: 'select', items: options(linkable), hint: this.$t('sci.link_help') }] : []),
          ...(estate && annexOptions(estate).length ? [{ key: 'annexes', label: this.$t('sci.annexes'), type: 'select', multiple: true, items: options(annexOptions(estate)) }] : []),
          ...(building ? [{ key: 'ownaddress', label: this.$t('sci.building.ownAddress'), type: 'checkbox' }] : []),
          ...(building && !ownaddress ? [] : [{ key: 'address', label: this.$t('sci.address_property'), type: 'address' }])
        ],
        values: { type: 'dwelling', limit: 120, building: parent?._id, ownaddress: !!property && !property.building, purchasedate: parent?.purchasedate, ...property, ...property?.tourism, tourist: !!property?.tourism, estate: current?.estate, annexes: current?.annexes || [], address: property?.address || { country: 'FR' } },
        changed: values => {
          const valid = annexOptions(values.estate)
          if (values.annexes?.some(key => !valid.some(item => item.estate === key))) {
            values.annexes = values.annexes.filter(key => valid.some(item => item.estate === key))
          }
        },
        save: ({ estate, annexes, link, tourist, tourism, number, classifieduntil, services, mainhome, limit, ...values }) => {
          const target = linkable.find(item => item.estate === estate) || (estate && link)
          if (!values.address?.street) delete values.address
          if (values.type !== 'dwelling') delete values.dwellingtype
          const isTourist = tourist && values.type === 'dwelling'
          const body = { ...values, ...(isTourist && { tourism: { number: (number || '').replace(/\s/g, ''), classifieduntil, services: !!services, mainhome: !!mainhome, ...(mainhome && { limit }) } }), ...(target && { link: { condo: target.condo, estate: target.estate, annexes: annexes || [] } }) }
          return property ? SCIService.put(this.condoid, '/property/' + property._id, body) : SCIService.post(this.condoid, '/property', body)
        }
      })
    },
    editLoan (loan = undefined) {
      this.openForm({
        title: this.$t('sci.loan'),
        text: this.$t('sci.loans_help'),
        fields: [
          { key: 'label', label: this.$t('sci.label'), required: true },
          { key: 'place', label: this.$t('sci.building.place'), type: 'select', items: getPlaceItems(this.$t, this.properties, this.keys) },
          { key: 'amount', label: this.$t('sci.amount'), type: 'money', required: true },
          { key: 'rate', label: this.$t('sci.rate'), type: 'number', suffix: '%', required: true },
          { key: 'months', label: this.$t('sci.months'), type: 'number', step: 1, min: 1, required: true },
          { key: 'firstdate', label: this.$t('sci.firstdate'), type: 'date', required: true },
          { key: 'insurance', label: this.$t('sci.insurance'), type: 'money' }
        ],
        values: { ...loan, place: getPlace(loan) },
        save: ({ place, property, key, ...values }) => {
          const body = { ...values, ...readPlace(place) }
          return loan ? SCIService.put(this.condoid, '/loan/' + loan._id, body) : SCIService.post(this.condoid, '/loan', body)
        }
      })
    },
    async showSchedule ({ _id }) {
      try {
        this.schedule = await this.get('/loan/' + _id + '/schedule')
        this.scheduleShown = true
      } catch (error) {
        this.showError(error)
      }
    }
  }
}
</script>
