<template>
  <div>
    <md-table v-model="estates" md-sort="name" md-sort-order="asc" md-card>
      <md-table-row slot="md-table-row" slot-scope="{ item }">
        <md-table-cell :md-label="$t('estate.num')" md-sort-by="num" md-numeric>{{ item.num }}</md-table-cell>
        <md-table-cell :md-label="$t('user.name')" md-sort-by="name">{{ item.refs.owner.lastname }} {{ item.refs.owner.firstname }}</md-table-cell>
        <md-table-cell :md-label="$t('accounting.balance')" md-sort-by="balance" md-numeric>{{ item.refs.balance }}</md-table-cell>
        <md-table-cell :md-label="$t('user.email')" md-sort-by="email">{{ item.refs.owner.contact.email }}</md-table-cell>
        <md-table-cell :md-label="$t('user.mobile')" md-sort-by="mobile">{{ item.refs.owner.contact.mobile }}</md-table-cell>
      </md-table-row>
    </md-table>
  </div>
</template>

<script>
import HOAService from '../services/HOAService'

export default {
  name: 'HOAProperties',
  props: ['hoaid'],
  data: () => ({
    estates: [],
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    HOAService.getEstates(this.hoaid).then(
      (estates) => {
        this.estates = estates
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
