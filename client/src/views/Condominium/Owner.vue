<template>
  <div>
    <v-list lines="two">
      <v-list-subheader>{{ $t('estate.owner') }}</v-list-subheader>
      <ContactSheet v-if="owner.contact" :contact="owner.contact" :username="owner.username" :ownerid="owner._id" :limited="owner.limited" />
    </v-list>
    <BookletDialog v-if="owner._id" :owner="owner._id" />
  </div>
</template>

<script>
import BookletDialog from '@/components/BookletDialog.vue'
import ContactSheet from '../../components/ContactSheet.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'EstateOwner',
  components: {
    BookletDialog,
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
