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
                type="number" min="0" :rules="$rules('numeric', $t('condo.nbestates'))"></v-text-field>
                <v-btn type="submit" color="primary">{{ $t('form.continue') }}</v-btn>
              </v-form>
            </v-stepper-window-item>

            <v-stepper-window-item :value="2">
              <v-form ref="obs_2" @submit.prevent="setDone">
                <div>
                  <div class="text-title-large">{{ $t("estateset.title") }}</div>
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
                <v-btn type="submit" color="primary">{{ $t('form.continue') }}</v-btn>
              </v-form>
            </v-stepper-window-item>

            <v-stepper-window-item :value="3">
              <v-form ref="obs_3" @submit.prevent="setDone">
                <DateField v-model="form.exercise.fromdate" :disabled="sending" :label="$t('accounting.exercise.fromdate')" :rules="$rules('required', $t('accounting.exercise.fromdate'))"></DateField>
                <RegionSelection :region="form.condo.region" @change="regionChanged" />
                <v-btn type="submit" color="primary" :disabled="sending">{{ $t("form.done") }}</v-btn>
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
import Estateset from '../../components/form/Estateset.vue'
import RegionSelection from '../../components/form/RegionSelection.vue'
import HOAService from '../../services/HOAService'
import UserService from '../../services/UserService'
import UIService from '@/services/UIService'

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
    sending: false
  }),
  methods: {
    async setDone () {
      const obs = this.$refs['obs_' + this.steppos]

      if ((await obs.validate()).valid) {
        if (this.steppos === 3) {
          this.showSuccess = false
          this.sending = true

          HOAService.createCondo(this.$route.params.hoaid, this.form).then(
            (condo) => {
              this.$router.push('/condominium/' + condo._id + '/dashboard')
              this.sending = false
            },
            error => {
              UIService.showRestError(error, this.$t('error.creation'))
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
        UIService.showRestError
      )
    },
    regionChanged (region) {
      this.form.condo.region = region
    }
  }
}
</script>
