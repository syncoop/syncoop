<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('admin.title') }}</h3>
    <div class="card-grid">
      <LinkCard :title="$t('admin.users')" :text="$t('admin.users_description')" icon="mdi-account-multiple" to="/admin/users" :action="$t('form.manage')" />
      <LinkCard :title="$t('admin.accounting_numbers')" :text="$t('admin.accounting_numbers_description')" icon="mdi-bank" to="/admin/accountingnumbers" :action="$t('form.manage')" />
      <LinkCard :title="$t('admin.expensecategories')" :text="$t('admin.expensecategories_description')" icon="mdi-bookmark" to="/admin/expensecategories" :action="$t('form.manage')" />
      <LinkCard :title="$t('plan.title')" :text="$t('plan.operator')" icon="mdi-star-circle" to="/admin/plan" :action="$t('form.manage')" />
      <LinkCard :title="$t('legalrate.title')" :text="$t('legalrate.description')" icon="mdi-percent" to="/admin/legalrates" :action="$t('form.manage')" />
      <LinkCard :title="$t('module.title')" :text="$t('module.description')" icon="mdi-puzzle" to="/admin/modules" :action="$t('form.manage')" />
    </div>
    <h3 class="text-headline-large mt-8 mb-5">{{ $t('hoa.title') }}</h3>
    <v-text-field v-model="search" :label="$t('form.search')" prepend-inner-icon="mdi-magnify" clearable density="compact" />
    <v-data-table :headers="headers" :items="organisations" :search="search" :loading="loading">
      <template v-slot:item.name="{ item }">
        <v-btn variant="text" color="primary" :disabled="!!support" @click="selected = item; reason = ''; denied = false">{{ item.name }}</v-btn>
        <span v-if="item.personal" class="ml-2 text-medium-emphasis">{{ $t('hoa.personal_label') }}</span>
      </template>
    </v-data-table>
    <v-dialog :model-value="!!selected" max-width="560" @update:model-value="selected = null">
      <v-card :title="selected?.name">
        <v-card-text>
          <p class="mb-4">{{ $t('auditLog.info') }}</p>
          <v-text-field v-model="reason" :hint="$t('auditLog.reason')" persistent-hint maxlength="300" counter />
          <v-alert v-if="denied" class="mt-4" type="warning">{{ $t('auditLog.denied') }}</v-alert>
        </v-card-text>
        <v-card-actions>
          <v-btn @click="selected = null">{{ $t('form.cancel') }}</v-btn>
          <v-btn color="primary" :loading="opening" :disabled="reason.trim().length < 5" @click="open">{{ $t('auditLog.open') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <AuditLog class="mt-8" />
  </div>
</template>

<script>
import LinkCard from '@/components/LinkCard.vue'
import AuditLog from '@/components/AuditLog.vue'
import { setSupport, support } from '@/services/support'
import { useAuthStore } from '@/store/auth'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'

export default {
  name: 'AdminDashboard',
  setup: () => ({ support }),
  data: () => ({ organisations: [], search: '', loading: true, selected: null, reason: '', denied: false, opening: false }),
  methods: {
    async open () {
      const { _id, name } = this.selected
      this.opening = true
      try {
        const grant = await HOAService.openSupport(_id, this.reason.trim())
        setSupport({ ...grant, name, actor: useAuthStore().user._id })
        this.selected = null
        this.$router.push('/hoa/' + _id + '/dashboard')
      } catch (error) {
        if (error.message === 'Unauthorized request') this.denied = true
        else UIService.showRestError(error)
      } finally {
        this.opening = false
      }
    }
  },
  computed: {
    headers () {
      return [
        { key: 'name', title: this.$t('hoa.title') },
        { key: 'city', title: this.$t('address.city') },
        { key: '_id', title: 'ID' }
      ]
    }
  },
  async mounted () {
    try {
      this.organisations = await HOAService.listOrganisations()
    } catch (error) {
      UIService.showRestError(error, this.$t('error.dataloading'))
    } finally {
      this.loading = false
    }
  },
  components: {
    AuditLog,
    LinkCard
  }
}
</script>
