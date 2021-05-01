<template>
  <div>
    <v-list subheader two-line>
      <v-subheader>{{ $t('estate.owner') }}</v-subheader>
      <ContactSheet :contact="owner.contact" :username="owner.username" :ownerid="owner._id" />
      <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
    </v-list>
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
