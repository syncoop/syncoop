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
        <router-link :to="'/hoa/' + item._id + '/dashboard'">{{ item.name }}</router-link>
        <span v-if="item.personal" class="ml-2 text-medium-emphasis">{{ $t('hoa.personal_label') }}</span>
      </template>
    </v-data-table>
  </div>
</template>

<script>
import LinkCard from '@/components/LinkCard.vue'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'

export default {
  name: 'AdminDashboard',
  data: () => ({ organisations: [], search: '', loading: true }),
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
    LinkCard
  }
}
</script>
