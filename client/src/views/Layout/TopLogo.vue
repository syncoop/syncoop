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
      const pathArray = this.$route.path.split('/')
      pathArray.shift()
      const breadcrumbs = pathArray.reduce((breadcrumbArray, path, idx) => {
        if (this.$route.matched[idx]) {
          breadcrumbArray.push({
            path: path,
            to: breadcrumbArray[idx - 1]
              ? '/' + breadcrumbArray[idx - 1].path + '/' + path
              : '/' + path,
            text: this.$route.matched[idx].meta.breadCrumb || this.$route.matched[idx].name || path
          })
        }
        return breadcrumbArray
      }, [])
      return breadcrumbs
    }
  }
}
</script>
