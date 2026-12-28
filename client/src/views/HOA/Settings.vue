<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('menu.settings') }}</h3>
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
        <ConnectorAccounts :hoaid="$route.params.hoaid" kind="mail" />
        <h4 class="text-title-large mt-6">{{ $t('sign.providers.title') }}</h4>
        <ConnectorAccounts :hoaid="$route.params.hoaid" kind="sign" />
        <ConnectorAccounts :hoaid="$route.params.hoaid" kind="pdfsign" />
        <h4 class="text-title-large mt-6">{{ $t('sms.title') }}</h4>
        <ConnectorAccounts :hoaid="$route.params.hoaid" kind="sms" />
        <h4 class="text-title-large mt-6">{{ $t('drive.title') }}</h4>
        <ConnectorAccounts :hoaid="$route.params.hoaid" kind="drive" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>
<script>
import HOAManagers from '../../components/HOAManagers.vue'
import ConnectorAccounts from '../../components/ConnectorAccounts.vue'
import HOAForm from '../../components/form/HOAForm.vue'

export default {
  data: () => ({
    tab: 'managers'
  }),
  components: {
    ConnectorAccounts,
    HOAForm,
    HOAManagers
  }
}
</script>
