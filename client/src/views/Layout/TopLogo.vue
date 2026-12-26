<template>
  <div class="d-flex align-center top-logo">
    <router-link to="/" class="d-flex">
      <img src="../../assets/img/logo_48x.png" alt="Syncoop" height="48" class="top-logo-image d-none d-sm-block">
      <img src="../../assets/img/logo_icon.png" alt="Syncoop" height="36" class="top-logo-image d-sm-none">
    </router-link>
    <v-breadcrumbs divider=">" :items="crumbs" class="d-none d-sm-flex py-0"></v-breadcrumbs>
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
