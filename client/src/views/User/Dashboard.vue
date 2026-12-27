<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('home.entities') }}</h3>
    <Condominiums />
    <h3 class="text-headline-large mt-8 mb-5">{{ $t('hoa.title') }}</h3>
    <Hoas />
    <h3 class="text-headline-large mt-8 mb-5">{{ $t('user.account') }}</h3>
    <div class="card-grid">
      <LinkCard :title="$t('user.profile.title')" :text="$t('user.profile.description')" icon="mdi-account" to="/user/profile" :action="$t('form.edit')" />
      <LinkCard :title="$t('user.security.title')" :text="$t('user.security.description')" icon="mdi-security" to="/user/security" :action="$t('form.setup')" />
      <LinkCard :title="$t('privacy.title')" :text="$t('privacy.description')" icon="mdi-account-lock" to="/user/data" :action="$t('form.view')" />
      <LinkCard :title="$t('drive.title')" :text="$t('drive.description')" icon="mdi-cloud-upload" to="/user/drive" :action="$t('form.setup')" />
      <LinkCard :title="$t('agenda.title')" :text="$t('agenda.description')" icon="mdi-calendar-sync" to="/user/calendar" :action="$t('form.setup')" />
    </div>
  </div>
</template>

<script>
import LinkCard from '@/components/LinkCard.vue'
import Hoas from '../../components/HOAs.vue'
import Condominiums from '../../components/Condominiums.vue'

export default {
  components: {
    LinkCard,
    Hoas,
    Condominiums
  }
}
</script>
