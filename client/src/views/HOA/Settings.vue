<template>
  <div class="w-100">
    <h3 class="text-display-small mb-5">{{ $t('hoa.title') }} {{ $t('menu.settings') }}</h3>
    <v-tabs v-model="tab">
      <v-tab value="managers">
        {{ $t('hoa.managers.title') }}
      </v-tab>
      <v-tab value="properties">
        {{ $t('form.properties') }}
      </v-tab>
      <v-tab value="providers">
        {{ $t('hoa.providers') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="managers">
        <HOAManagers :hoaid="$route.params.hoaid" />
      </v-tabs-window-item>
      <v-tabs-window-item value="properties">
        <HOAForm :hoaid="$route.params.hoaid" />
      </v-tabs-window-item>
      <v-tabs-window-item value="providers">
        <MailProviders :hoaid="$route.params.hoaid" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>
<script>
import HOAManagers from '../../components/HOAManagers.vue'
import MailProviders from '../../components/MailProviders.vue'
import HOAForm from '../../components/form/HOAForm.vue'

export default {
  data: () => ({
    tab: 'managers'
  }),
  components: {
    HOAForm,
    HOAManagers,
    MailProviders
  }
}
</script>
