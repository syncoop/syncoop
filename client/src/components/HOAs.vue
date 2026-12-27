<template>
  <div class="card-grid">
    <LinkCard v-for="hoa in hoas" :key="hoa._id" :title="hoa.name" icon="mdi-account-group" :to="'/hoa/' + hoa._id + '/dashboard'">
      <template v-slot:icon><OrganisationIcon :hoa="hoa" /></template>
    </LinkCard>
    <LinkCard :title="$t('hoa.new.title')" :text="$t('hoa.new.description')" icon="mdi-plus" to="/user/create/hoa" :action="$t('form.create')" />
  </div>
</template>

<script>
import LinkCard from '@/components/LinkCard.vue'
import OrganisationIcon from '@/components/OrganisationIcon.vue'
import HOAService from '../services/HOAService'
import UIService from '@/services/UIService'

export default {
  components: {
    LinkCard,
    OrganisationIcon
  },
  name: 'HOAs',
  data: () => ({
    hoas: []
  }),
  mounted: function () {
    HOAService.getHOAs().then(
      (hoas) => {
        this.hoas = hoas
      },
      error => {
        UIService.showRestError(error, this.$t('error.dataloading'))
      }
    )
  }
}
</script>
