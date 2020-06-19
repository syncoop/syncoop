<template>
  <div class="md-layout">
    <md-card class="md-layout-item md-size-50 md-small-size-100">
      <md-card-header>
        <div class="md-title">{{ $t('hoa.new.title') }}</div>
      </md-card-header>

      <md-card-content>
        <md-steppers :md-active-step.sync="steppers.active" md-linear>
          <md-step id="first" :md-label="$t('hoa.properties')" :md-editable="false" :md-done.sync="steppers.first">
            <ValidationObserver tag="form" ref="obs_first" @submit.prevent="setDone('first', 'second')">
              <ValidationProvider :name="$t('hoa.name')" rules="required" v-slot="{ errors }">
                <md-field :class="{ 'md-invalid': errors[0] }">
                  <label for="name">{{ $t('hoa.name') }}</label>
                  <md-input name="name" id="name" v-model="form.hoa.name" :disabled="sending" />
                  <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                </md-field>
              </ValidationProvider>
              <ValidationProvider :name="$t('hoa.nbestates')" rules="numeric" v-slot="{ errors }">
                <md-field :class="{ 'md-invalid': errors[0] }">
                  <label for="nbestates">{{ $t("hoa.nbestates") }}</label>
                  <md-input name="nbestates" id="nbestates" v-model="form.nbestates" type="number" min="0" :disabled="sending" />
                  <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                </md-field>
              </ValidationProvider>
              <md-button type="submit" class="md-raised md-primary">Continue</md-button>
            </ValidationObserver>
          </md-step>
          <md-step id="second" :md-label="$t('address.title')" :md-editable="false" :md-done.sync="steppers.second">
            <ValidationObserver tag="form" ref="obs_second" @submit.prevent="setDone('second', 'last')">
            <div class="md-layout md-gutter">
              <md-checkbox class="md-layout-item md-small-size-100" v-model="address_unique">{{ $t("hoa.address_unique") }}</md-checkbox>
              <md-button class="md-layout-item md-small-size-100 md-raised" @click="loadAddressFromProfile">{{ $t("hoa.address_useprofile") }}</md-button>
            </div>
              <div class="md-subheader">{{ $t("hoa.address") }}</div>
              <Address :address="form.hoa.address" />
              <div v-if="!address_unique">
                <div class="md-title">{{ $t("estateset.title") }}</div>
                <div v-for="(item, index) in form.estatesets" :key="index" class="md-elevation-2 md-layout">
                  <Estateset :estateset="item" class="md-layout-item" />
                  <div class="md-layout md-layout-item md-size-20 md-alignment-top-right">
                    <md-button class="md-accent" @click="removeEstateset(index)">{{ $t("form.remove") }}</md-button>
                  </div>
                </div>
                <div class="md-layout md-alignment-bottom-right">
                  <md-button class="md-primary" @click="createEstateset">{{ $t("form.add") }}</md-button>
                </div>
              </div>
              <md-button type="submit" class="md-raised md-primary">Continue</md-button>
            </ValidationObserver>
          </md-step>
          <md-step id="last" :md-label="$t('form.finish')" :md-editable="false" :md-done.sync="steppers.last">
            <ValidationObserver tag="form" ref="obs_last" @submit.prevent="setDone('last')">
              <md-button type="submit" class="md-raised md-primary" :disabled="sending">{{ $t("form.done") }}</md-button>
            </ValidationObserver>
          </md-step>
        </md-steppers>
      </md-card-content>

      <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />
    </md-card>

    <md-snackbar :md-active.sync="showError">{{ $t('error.creation') }}<br />{{ latestError }}</md-snackbar>
  </div>
</template>

<script>
import Address from '../../components/Address.vue'
import Estateset from '../../components/Estateset.vue'
import HOAService from '../../services/HOAService'
import UserService from '../../services/UserService'

export default {
  name: 'HOACreate',
  components: {
    Address,
    Estateset
  },
  data: () => ({
    form: {
      hoa: {
        name: null,
        address: {}
      },
      estatesets: [
        {
          type: 'building',
          address: {}
        }
      ],
      nbestates: null
    },
    address_unique: true,
    steppers: {
      active: 'first',
      first: false,
      second: false,
      last: false
    },
    showError: false,
    latestError: null,
    sending: false
  }),
  methods: {
    async setDone (id, index) {
      const obs = this.$refs['obs_' + id]

      if (await obs.validate()) {
        this.steppers[id] = true
        if (index) {
          this.steppers.active = index
        }

        if (id === 'last') {
          this.showSuccess = false
          this.showError = false
          this.sending = true

          if (this.address_unique) {
            this.form.estatesets = [
              {
                type: 'building',
                address: this.form.hoa.address
              }
            ]
          }

          HOAService.createHOA(this.form).then(
            () => {
              this.$router.push('/user/dashboard')
              this.sending = false
            },
            error => {
              this.showError = true
              this.latestError = error
              this.sending = false
            }
          )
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
    loadAddressFromProfile () {
      UserService.getProfile().then(
        (user) => {
          this.form.hoa.address = user.contact.address
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    }
  }
}
</script>
