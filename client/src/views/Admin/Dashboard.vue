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
  </div>
</template>

<script>
import LinkCard from '@/components/LinkCard.vue'

export default {
  name: 'AdminDashboard',
  components: {
    LinkCard
  }
}
</script>
