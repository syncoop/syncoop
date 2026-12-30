<template>
  <div class="card-grid">
    <LinkCard v-for="hoa in hoas" :key="hoa._id" :title="hoa.name" :text="profileLabel(hoa)" icon="mdi-account-group" :to="'/hoa/' + hoa._id + '/dashboard'">
      <template v-slot:icon><OrganisationIcon :hoa="hoa" /></template>
    </LinkCard>
    <LinkCard :title="$t('hoa.new.title')" :text="$t('hoa.new.description')" icon="mdi-plus" to="/user/create/hoa" :action="$t('form.create')" />
  </div>
</template>

<script>
import LinkCard from '@/components/LinkCard.vue'
import OrganisationIcon from '@/components/OrganisationIcon.vue'

export default {
  components: {
    LinkCard,
    OrganisationIcon
  },
  name: 'HOAs',
  methods: {
    profileLabel (hoa) {
      const profile = hoa.profile || (hoa.personal ? 'personal' : 'unspecified')
      return this.$t(profile === 'personal' ? 'hoa.personal_label' : 'hoa.profiles.' + profile)
    }
  },
  props: { hoas: { type: Array, required: true } }
}
</script>
