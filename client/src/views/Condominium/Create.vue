<template>
  <div class="w-100">
    <v-card>
      <v-card-title>{{ $t('condo.new.title') }}</v-card-title>

      <v-card-text>
        <v-stepper v-model="steppos" :mobile="$vuetify.display.xs">
          <v-stepper-header>
            <v-stepper-item :value="1" :complete="steppos > 1" :title="$t('form.properties')"></v-stepper-item>
            <v-divider></v-divider>
            <v-stepper-item :value="2" :complete="steppos > 2" :title="$t('estateset.title')"></v-stepper-item>
            <v-divider></v-divider>
            <v-stepper-item :value="3" :title="$t('form.finish')"></v-stepper-item>
          </v-stepper-header>

          <v-stepper-window>
            <v-stepper-window-item :value="1">
              <v-form ref="obs_1" @submit.prevent="setDone">
                <v-text-field v-model="form.condo.name" :disabled="sending" :label="$t('condo.name')"
                :rules="$rules('required', $t('condo.name'))" required></v-text-field>
                <v-text-field v-model="form.nbestates" :disabled="sending" :label="$t('condo.nbestates')"
                type="number" min="0" max="2000" :rules="[() => count !== null || $t('estate.shares.range')]"></v-text-field>
                <template v-if="count">
                  <v-switch v-model="editShares" :label="$t('estate.shares.optional')" density="compact" hide-details class="mb-3" />
                  <EstateSharesEditor v-if="editShares" ref="editor" :key="count" :rows="rows" creating class="mb-4" />
                </template>
                <v-btn type="submit" color="primary">{{ $t('form.continue') }}</v-btn>
              </v-form>
            </v-stepper-window-item>

            <v-stepper-window-item :value="2">
              <v-form ref="obs_2" @submit.prevent="setDone">
                <section v-for="(item, index) in form.estatesets" :key="index" :aria-labelledby="'set-' + index">
                  <v-divider v-if="index" class="mb-4"></v-divider>
                  <div class="d-flex align-center ga-2 mb-3">
                    <h3 :id="'set-' + index" class="text-title-medium">{{ $t('estateset.numbered', { number: index + 1 }) }}</h3>
                    <ProfileAddress compact class="ms-auto" :disabled="sending" @load="item.address = $event" />
                    <v-btn :disabled="!!count && form.estatesets.length === 1" type="button" variant="text" color="error" icon="mdi-delete-outline" size="small"
                      :title="$t('form.remove')" :aria-label="$t('estateset.remove', { number: index + 1 })" @click="removeEstateset(index)"></v-btn>
                  </div>
                  <Estateset :estateset="item" />
                </section>
                <v-btn type="button" variant="outlined" color="primary" prepend-icon="mdi-plus" class="text-wrap" height="auto" min-height="40"
                  @click="createEstateset">{{ $t('estateset.add') }}</v-btn>
                <v-divider class="my-5"></v-divider>
                <div class="d-flex justify-end">
                  <v-btn type="submit" color="primary" append-icon="mdi-arrow-right" :block="$vuetify.display.xs">{{ $t('form.continue') }}</v-btn>
                </div>
              </v-form>
            </v-stepper-window-item>

            <v-stepper-window-item :value="3">
              <v-form ref="obs_3" @submit.prevent="setDone">
                <DateField v-model="form.exercise.fromdate" :disabled="sending" :label="$t('accounting.exercise.fromdate')" :rules="$rules('required', $t('accounting.exercise.fromdate'))"></DateField>
                <RegionSelection :region="form.condo.region" @change="regionChanged" />
                <OrganisationTarget v-if="!$route.params.hoaid" ref="target" condominium :disabled="sending" @ready="ready = true" />
                <v-switch v-model="reference" :label="$t('docs.after_rules')" hide-details density="compact" class="mb-3" />
                <v-btn type="submit" color="primary" :disabled="sending || !ready">{{ $t("form.done") }}</v-btn>
              </v-form>
            </v-stepper-window-item>
          </v-stepper-window>
        </v-stepper>
      </v-card-text>

      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
    </v-card>
  </div>
</template>

<script>
import EstateSharesEditor from '@/components/form/EstateSharesEditor.vue'
import ProfileAddress from '@/components/form/ProfileAddress.vue'
import OrganisationTarget from '@/components/form/OrganisationTarget.vue'
import config from '@/config'
import Estateset from '../../components/form/Estateset.vue'
import RegionSelection from '../../components/form/RegionSelection.vue'
import HOAService from '../../services/HOAService'
import UIService from '@/services/UIService'
import { useLangStore } from '@/store/lang'

const newEstateset = () => ({ type: 'building', address: { country: config.VITE_DEFAULT_COUNTRY } })

export default {
  name: 'CondoCreate',
  components: {
    EstateSharesEditor,
    Estateset,
    OrganisationTarget,
    ProfileAddress,
    RegionSelection
  },
  data: () => ({
    reference: false,
    editShares: false,
    rows: [],
    form: {
      condo: {
        name: null,
        region: useLangStore().language // The law and the chart of accounts
      },
      estatesets: [newEstateset()],
      exercise: {},
      nbestates: null
    },
    steppos: 1,
    ready: false,
    sending: false
  }),
  computed: {
    count () {
      const count = Number(this.form.nbestates)
      return Number.isInteger(count) && count >= 0 && count <= 2000 ? count : null
    }
  },
  watch: {
    count () {
      if (this.editShares) this.resizeRows()
    },
    editShares (enabled) {
      if (enabled) this.resizeRows()
    }
  },
  created () {
    this.ready = !!this.$route.params.hoaid
  },
  methods: {
    resizeRows () {
      if (this.count) {
        this.rows = Array.from({ length: this.count }, (_, i) => this.rows[i] || { num: i + 1, type: '' })
      }
    },
    async setDone () {
      const obs = this.$refs['obs_' + this.steppos]

      if ((await obs.validate()).valid) {
        if (this.steppos === 3) {
          if (!this.ready || this.sending) return
          this.sending = true
          try {
            const hoaid = this.$route.params.hoaid || await this.$refs.target.resolve(this.form.condo.name, this.form.estatesets[0]?.address)
            const estates = this.editShares && this.count
              ? this.rows.map(({ type, area, fraction, resident }) => ({
                type: type || undefined,
                area: Number(area) || 0,
                fraction: Number(fraction) || 0,
                resident: Number(resident) || 0
              }))
              : undefined
            const condo = await HOAService.createCondo(hoaid, { ...this.form, estates })
            this.$router.push('/condominium/' + condo._id + '/dashboard' + (this.reference ? '?reference=condominium_rules' : ''))
          } catch (error) {
            UIService.showRestError(error, this.$t('error.creation'))
          } finally {
            this.sending = false
          }
        } else {
          if (this.steppos === 1) this.form.condo.shareTotal = this.$refs.editor?.shareTotal || undefined
          this.steppos++
        }
      }
    },
    createEstateset () {
      this.form.estatesets.push(newEstateset())
    },
    removeEstateset (index) {
      this.form.estatesets.splice(index, 1)
    },
    regionChanged (region) {
      this.form.condo.region = region
    }
  }
}
</script>
