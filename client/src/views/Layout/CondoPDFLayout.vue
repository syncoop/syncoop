<template>
  <v-app id="syncoop">
    <v-app-bar app color="primary" flat>
      <v-container class="py-0 fill-height">
        <img src="../../assets/img/logo_48x.png" alt="Syncoop">
      </v-container>
    </v-app-bar>
    <v-main class="grey lighten-3">
      <v-container>
        <router-view v-if="condo"></router-view>
      </v-container>
      <v-footer class="footer">
        <div class="container">
          Powered by Syncoop <a href="//www.syncoop.org">www.syncoop.org</a>
        </div>
      </v-footer>
    </v-main>
  </v-app>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'

export default {
  data: () => ({
    condo: undefined,
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getCondo(this.$route.params.condoid, true).then(
      (condo) => {
        this.condo = condo
        this.$store.dispatch('condo/changeCondo', { condo: condo })
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
