<template>
  <div>
    <v-list subheader two-line>
      <v-subheader>{{ $t('estate.owner') }}</v-subheader>
      <ContactSheet :contact="owner.contact" :username="owner.username" :ownerid="owner._id" />
    </v-list>
  </div>
</template>

<script>
import ContactSheet from '../../components/ContactSheet.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'EstateOwner',
  components: {
    ContactSheet
  },
  data: () => ({
    owner: {}
  }),
  mounted: function () {
    CondominiumService.getOwnerDetails(this.$route.params.condoid, this.$route.params.userid, this.$route.params.guestid).then(
      (owner) => {
        this.owner = owner
      },
      UIService.showRestError
    )
  }
}
</script>
