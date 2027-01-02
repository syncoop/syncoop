<template>
  <v-chip v-if="dfc" :color="dfc.available ? 'success' : 'warning'">
    DossierFacile · {{ dfc.preproduction ? 'Test · ' : '' }}{{ labels[dfc.status] || dfc.status }}
  </v-chip>
</template>
<script setup>
import { useOfficeText } from '@/views/HOA/officeText'
defineProps({ dfc: Object })
const { tr } = useOfficeText()
const labels = {
  VALIDATED: tr('Validé', 'Verified'),
  INCOMPLETE: tr('Incomplet', 'Incomplete'),
  TO_PROCESS: tr('En cours de vérification', 'Under review'),
  DECLINED: tr('À corriger', 'Changes required'),
  REVOKED: tr('Accès retiré', 'Access withdrawn'),
  ARCHIVED: tr('Archivé', 'Archived')
}
</script>
