<template>
  <div>
    <div class="md-title">{{ $t('meeting.assembly.' + assembly.type) }}: {{ assembly.label }}</div>
    <div class="md-subhead">{{ $t('meeting.assembly.' + assembly.type + '_descr') }}</div>
    <md-tabs>
      <md-tab id="tab-agenda" :md-label="$t('meeting.assembly.agenda')">
        <AssemblyAgenda :assembly="assembly" />
      </md-tab>
      <md-tab id="tab-participants" :md-label="$t('meeting.assembly.participants')">
        <AssemblyParticipants :assembly="assembly" />
      </md-tab>
      <md-tab id="tab-edit" :md-label="$t('form.properties')">
        <AssemblyForm :condoid="$route.params.condoid" :assembly="assembly" />
      </md-tab>
    </md-tabs>
    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>

<script>
import AssemblyAgenda from '../../components/AssemblyAgenda.vue'
import AssemblyParticipants from '../../components/AssemblyParticipants.vue'
import AssemblyForm from '../../components/form/AssemblyForm.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Assembly',
  components: {
    AssemblyAgenda,
    AssemblyParticipants,
    AssemblyForm
  },
  data: () => ({
    assembly: {
      refs: {}
    },
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getAssembly(this.$route.params.condoid, this.$route.params.assemblyid, true).then(
      (assembly) => {
        this.assembly = assembly
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
