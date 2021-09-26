<template>
  <v-flex xs12>
    <v-row justify="center">
      <v-col md="4">
        <h4 class="v-heading text-h4 mb-5">{{ this.condo.name }}</h4>
        <h5 class="v-heading text-h5 mb-5">{{ this.fundraising.label }}</h5>
      </v-col>
    </v-row>
    <v-row justify="start">
      <v-col md="4">
        <div v-if="hoa">
          {{ hoa.name }}<br />
          {{ hoa.address.street }}<br />
          {{ hoa.address.postalcode }} {{ hoa.address.city }}<br />
        </div>
      </v-col>
    </v-row>
    <v-row justify="end">
      <v-col md="4">
        <div v-if="estate">
          {{ estate.refs.owner.contact.firstname }} {{ estate.refs.owner.contact.lastname }}<br />
          {{ estate.refs.owner.contact.address.street }}<br />
          {{ estate.refs.owner.contact.address.postalcode }} {{ estate.refs.owner.contact.address.city }}<br />
        </div>
      </v-col>
    </v-row>
  </v-flex>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'
import HOAService from '@/services/HOAService'

export default {
  data: () => ({
    condo: {},
    hoa: undefined,
    fundraising: {},
    estate: undefined,
    showError: false,
    latestError: null
  }),
  mounted: function () {
    this.condo = this.$store.getters['condo/getCondo']

    HOAService.getHOA(this.condo.hoa).then(
      (hoa) => {
        this.hoa = hoa
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )

    CondominiumService.getFundraising(this.$route.params.condoid, this.$route.params.fundraisingid).then(
      (fundraising) => {
        this.fundraising = fundraising
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )

    CondominiumService.getEstate(this.$route.params.condoid, this.$route.params.estateid, true).then(
      (estate) => {
        this.estate = estate
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
