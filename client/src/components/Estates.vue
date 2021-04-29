<template>
  <div>
    <md-table v-model="estates" md-sort="name" md-sort-order="asc" md-card>
      <md-table-row slot="md-table-row" slot-scope="{ item }">
        <md-table-cell :md-label="$t('estate.num')" md-sort-by="num" md-numeric>{{ item.num }}</md-table-cell>
        <md-table-cell :md-label="$t('user.name')" md-sort-by="name"><label v-if="item.refs.owner && item.refs.owner.contact">{{ item.refs.owner.contact.firstname }} {{ item.refs.owner.contact.lastname }}</label></md-table-cell>
        <md-table-cell :md-label="$t('accounting.balance')" md-sort-by="balance" md-numeric>{{ item.refs.balance }} €</md-table-cell>
        <md-table-cell :md-label="$t('user.email')" md-sort-by="email"><label v-if="item.refs.owner && item.refs.owner.contact">{{ item.refs.owner.contact.email }}</label></md-table-cell>
        <md-table-cell :md-label="$t('user.mobile')" md-sort-by="mobile"><label v-if="item.refs.owner && item.refs.owner.contact">{{ item.refs.owner.contact.mobile }}</label></md-table-cell>
        <md-table-cell :md-label="$t('form.actions')"><md-button class="md-icon-button md-primary" @click="$router.push('/condominium/' + condoid + '/estate/' + item._id)"><md-icon>visibility</md-icon></md-button></md-table-cell>
      </md-table-row>
    </md-table>
    <div class="md-layout md-alignment-bottom-right">
      <md-button class="md-primary" @click="$router.push('/condominium/' + condoid + '/estate/create')">{{ $t("form.add") }}</md-button>
    </div>
  </div>
</template>

<script>
import CondominiumService from '../services/CondominiumService'

export default {
  name: 'Estates',
  props: ['condoid', 'estatesetid'],
  data: () => ({
    estates: [],
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    CondominiumService.getEstates(this.condoid, this.estatesetid).then(
      (estates) => {
        this.estates = estates
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    getEstateLink (estateid) {
      return '/condominium/' + this.condoid + '/estate/' + estateid
    }
  }
}
</script>
