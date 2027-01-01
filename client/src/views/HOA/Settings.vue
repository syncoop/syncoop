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
      <v-tab v-if="professional" value="invoices">{{ $t('einvoice.title') }}</v-tab>
      <v-tab value="providers">
        {{ $t('hoa.providers') }}
      </v-tab>
      <v-tab v-if="owner" value="audit">{{ $t('auditLog.title') }}</v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item v-if="owner" value="audit">
        <AuditLog class="mt-4" :hoa="organisation._id" />
      </v-tabs-window-item>
      <v-tabs-window-item value="managers">
        <HOAManagers :hoaid="$route.params.hoaid" />
      </v-tabs-window-item>
      <v-tabs-window-item value="properties">
        <HOAForm :hoaid="$route.params.hoaid" />
        <OrganisationIdentifier class="mt-5" :id="$route.params.hoaid" />
      </v-tabs-window-item>
      <v-tabs-window-item v-if="professional" value="invoices">
        <EInvoices :hoaid="$route.params.hoaid" />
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
        <ConnectorAccounts v-if="owner" :hoaid="$route.params.hoaid" kind="aiprovider" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>
<script>
import OrganisationIdentifier from '@/components/OrganisationIdentifier.vue'
import AuditLog from '@/components/AuditLog.vue'
import HOAManagers from '../../components/HOAManagers.vue'
import EInvoices from '../Condominium/EInvoices.vue'
import { useAuthStore } from '@/store/auth'
import ConnectorAccounts from '../../components/ConnectorAccounts.vue'
import HOAForm from '../../components/form/HOAForm.vue'

export default {
  inject: ['organisation'],
  computed: {
    owner () {
      return this.organisation.owner === useAuthStore().user?._id
    },
    professional () {
      return this.organisation.profile === 'professional' && this.organisation.owner === useAuthStore().user?._id
    }
  },
  data: function () {
    return { tab: this.$route.query.tab === 'invoices' ? 'invoices' : 'managers' }
  },
  components: {
    OrganisationIdentifier,
    AuditLog,
    EInvoices,
    ConnectorAccounts,
    HOAForm,
    HOAManagers
  }
}
</script>
