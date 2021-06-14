<template>
  <v-flex xs12>
    <v-card>
      <v-card-title>{{ $t('condo.new.title') }}</v-card-title>

      <v-card-text>
        <v-stepper v-model="steppos">
          <v-stepper-header>
            <v-stepper-step :complete="steppos > 1" step="1">
              {{ $t('form.properties') }}
            </v-stepper-step>
            <v-divider></v-divider>
            <v-stepper-step :complete="steppos > 2" step="2">
              {{ $t('estateset.title') }}
            </v-stepper-step>
            <v-divider></v-divider>
            <v-stepper-step step="3">
              {{ $t('form.finish') }}
            </v-stepper-step>
          </v-stepper-header>

          <v-stepper-items>
            <v-stepper-content step="1">
              <validation-observer tag="form" ref="obs_1" @submit.prevent="setDone">
                <validation-provider :name="$t('condo.name')" rules="required" v-slot="{ errors }">
                  <v-text-field v-model="form.condo.name" :disabled="sending" :label="$t('condo.name')"
                  :error-messages="errors" required></v-text-field>
                </validation-provider>
                <validation-provider :name="$t('condo.nbestates')" rules="numeric" v-slot="{ errors }">
                  <v-text-field v-model="form.nbestates" :disabled="sending" :label="$t('condo.nbestates')"
                  type="number" min="0" :error-messages="errors"></v-text-field>
                </validation-provider>
                <v-btn type="submit" color="primary">Continue</v-btn>
              </validation-observer>
            </v-stepper-content>

            <v-stepper-content step="2">
              <validation-observer tag="form" ref="obs_2" @submit.prevent="setDone">
                <div>
                  <div class="md-title">{{ $t("estateset.title") }}</div>
                  <div v-for="(item, index) in form.estatesets" :key="index" class="d-flex flex-wrap justify-space-between">
                    <Estateset :estateset="item" />
                    <div>
                      <v-btn color="error" @click="removeEstateset(index)">{{ $t("form.remove") }}</v-btn>
                      <v-btn @click="loadAddressFromProfile(index)">{{ $t("hoa.address_useprofile") }}</v-btn>
                    </div>
                  </div>
                  <div>
                    <v-btn color="primary" @click="createEstateset">{{ $t("form.add") }}</v-btn>
                  </div>
                </div>
                <v-btn type="submit" color="primary">Continue</v-btn>
              </validation-observer>
            </v-stepper-content>

            <v-stepper-content step="3">
              <validation-observer tag="form" ref="obs_3" @submit.prevent="setDone">
                <validation-provider :name="$t('accounting.exercise.fromdate')" rules="required" v-slot="{ errors }">
                  <v-menu v-model="showMenuFromDate" :close-on-content-click="false" :nudge-right="40"
                    transition="scale-transition" offset-y min-width="auto">
                    <template v-slot:activator="{ on, attrs }">
                      <v-text-field v-model="form.exercise.fromdate" :disabled="sending" :label="$t('accounting.exercise.fromdate')"
                        :error-messages="errors" required prepend-icon="mdi-calendar"
                        readonly v-bind="attrs" v-on="on"></v-text-field>
                    </template>
                    <v-date-picker v-model="form.exercise.fromdate" @input="showMenuFromDate = false"></v-date-picker>
                  </v-menu>
                </validation-provider>
                <RegionSelection :region="form.condo.region" @change="regionChanged" />
                <v-btn type="submit" color="primary" :disabled="sending">{{ $t("form.done") }}</v-btn>
              </validation-observer>
            </v-stepper-content>
          </v-stepper-items>
        </v-stepper>
      </v-card-text>

      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
    </v-card>

    <v-snackbar v-model="showError">{{ $t('error.creation') }}<br />{{ latestError }}</v-snackbar>
  </v-flex>
</template>

<script>
import Estateset from '../../components/form/Estateset.vue'
import RegionSelection from '../../components/form/RegionSelection.vue'
import HOAService from '../../services/HOAService'
import UserService from '../../services/UserService'

export default {
  name: 'CondoCreate',
  components: {
    Estateset,
    RegionSelection
  },
  data: () => ({
    form: {
      condo: {
        name: null,
        region: 'en'
      },
      estatesets: [
        {
          type: 'building',
          address: {}
        }
      ],
      exercise: {},
      nbestates: null
    },
    steppos: 1,
    showMenuFromDate: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  methods: {
    async setDone () {
      const obs = this.$refs['obs_' + this.steppos]

      if (await obs.validate()) {
        if (this.steppos === 3) {
          this.showSuccess = false
          this.showError = false
          this.sending = true

          HOAService.createCondo(this.$route.params.hoaid, this.form).then(
            (condo) => {
              this.$router.push('/condominium/' + condo._id + '/dashboard')
              this.sending = false
            },
            error => {
              this.showError = true
              this.latestError = error
              this.sending = false
            }
          )
        } else {
          this.steppos++
        }
      }
    },
    createEstateset () {
      this.form.estatesets.push({
        type: 'building',
        address: {}
      })
    },
    removeEstateset (index) {
      this.form.estatesets.splice(index, 1)
    },
    loadAddressFromProfile (index) {
      UserService.getProfile().then(
        (user) => {
          this.form.estatesets[index].address = user.contact.address
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    },
    regionChanged (region) {
      this.form.condo.region = region
    }
  }
}
</script>
