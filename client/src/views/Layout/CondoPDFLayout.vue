<template>
  <v-app id="syncoop">
    <v-app-bar color="primary" flat>
      <v-container class="py-0 fill-height">
        <img src="../../assets/img/logo_48x.png" alt="Syncoop">
      </v-container>
    </v-app-bar>
    <v-main class="bg-grey-lighten-3">
      <v-container>
        <router-view v-if="condo"></router-view>
      </v-container>
      <v-footer class="footer">
        <div class="container">
          {{ $t('form.poweredby') }} Syncoop <a href="//www.syncoop.org">www.syncoop.org</a>
        </div>
      </v-footer>
    </v-main>
  </v-app>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  data: () => ({
    condo: undefined
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    CondominiumService.getCondo(this.$route.params.condoid, true).then(
      (condo) => {
        this.condo = condo
        this.condoStore.changeCondo(condo)
      },
      UIService.showRestError
    )
  }
}
</script>
<style>
/* A fixed bar is printed on every page, over the text */
@media print {
  .v-app-bar.v-toolbar {
    position: absolute !important;
  }
}
</style>
