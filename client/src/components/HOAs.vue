<template>
  <div class="card-grid">
    <LinkCard v-for="hoa in hoas" :key="hoa._id" :title="hoa.name" :text="profileLabel(hoa)" icon="mdi-account-group" :to="'/hoa/' + hoa._id + '/dashboard'">
      <template v-slot:icon><OrganisationIcon :hoa="hoa" /></template>
      <template #actions>
        <v-spacer />
        <v-dialog max-width="420">
          <template #activator="{ props }">
            <v-btn v-bind="props" icon="mdi-information-outline" variant="text" size="small" :title="$t('hoa.info', { name: hoa.name })" :aria-label="$t('hoa.info', { name: hoa.name })" />
          </template>
          <template #default="{ isActive }">
            <v-card>
              <v-card-title class="d-flex align-center">
                <span class="text-wrap">{{ hoa.name }}</span>
                <v-spacer />
                <v-btn icon="mdi-close" variant="text" size="small" :aria-label="$t('form.close')" @click="isActive.value = false" />
              </v-card-title>
              <v-card-subtitle>{{ profileLabel(hoa) }}</v-card-subtitle>
              <v-card-text><OrganisationIdentifier :id="hoa._id" /></v-card-text>
            </v-card>
          </template>
        </v-dialog>
      </template>
    </LinkCard>
    <LinkCard :title="$t('hoa.new.title')" :text="$t('hoa.new.description')" icon="mdi-plus" to="/user/create/hoa" :action="$t('form.create')" />
  </div>
</template>

<script>
import LinkCard from '@/components/LinkCard.vue'
import OrganisationIcon from '@/components/OrganisationIcon.vue'
import OrganisationIdentifier from '@/components/OrganisationIdentifier.vue'

export default {
  components: {
    LinkCard,
    OrganisationIdentifier,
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
