<template>
  <v-flex xs12>
    <h3 class="v-heading text-h3 mb-5">{{ $t('hoa.title') }} {{ $t('menu.settings') }}</h3>
    <v-tabs>
      <v-tab href="#users">
        {{ $t('hoa.users') }}
      </v-tab>
      <v-tab-item id="users" key="users">
        Not yet available.
      </v-tab-item>

      <v-tab href="#properties">
        {{ $t('form.properties') }}
      </v-tab>
      <v-tab-item id="properties" key="properties">
        <HOAForm :hoaid="$route.params.hoaid" />
      </v-tab-item>
    </v-tabs>
  </v-flex>
</template>
<script>
import HOAForm from '../../components/form/HOAForm.vue'

export default {
  components: {
    HOAForm
  }
}
</script>
