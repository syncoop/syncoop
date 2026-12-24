<template>
  <div>
    <v-row>
      <router-link to="/">
        <img src="../../assets/img/logo_48x.png" alt="Syncoop">
      </router-link>

      <v-breadcrumbs divider=">" :items="crumbs" class="d-inline align-center"></v-breadcrumbs>
    </v-row>
  </div>
</template>
<script>
export default {
  computed: {
    crumbs: function () {
      const pages = this.$route.matched.filter(record => record.meta.breadCrumb)
      return pages.map((record, idx) => {
        const current = idx === pages.length - 1
        return {
          title: this.$t(record.meta.breadCrumb),
          disabled: current,
          // Only the parameters of this page, such as :condoid
          to: current ? undefined : record.path.replace(/:(\w+)/g, (_, param) => this.$route.params[param])
        }
      })
    }
  }
}
</script>
