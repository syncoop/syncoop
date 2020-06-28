<template>
  <div>
    <md-list class="md-double-line">
      <md-subheader>{{ $t('estate.owner') }}</md-subheader>
      <ContactSheet :contact="owner.contact" :username="owner.username" :ownerid="owner._id" />
      <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
    </md-list>
  </div>
</template>

<script>
import ContactSheet from '../../components/ContactSheet.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'EstateOwner',
  components: {
    ContactSheet
  },
  data: () => ({
    owner: {},
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getOwnerDetails(this.$route.params.condoid, this.$route.params.userid, this.$route.params.guestid).then(
      (owner) => {
        this.owner = owner
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
