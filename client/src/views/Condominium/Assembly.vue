<template>
  <div>
    <h5 class="v-heading text-h5 mb-5">{{ $t('meeting.assembly.' + assembly.type) }}: {{ assembly.label }}</h5>
    <v-subheader>{{ $t('meeting.assembly.' + assembly.type + '_descr') }}</v-subheader>
    <v-tabs>
      <v-tab href="#agenda">
        {{ $t('meeting.assembly.agenda') }}
      </v-tab>
      <v-tab-item id="agenda" key="agenda">
        <AssemblyAgenda :assembly="assembly" />
      </v-tab-item>

      <v-tab href="#participants">
        {{ $t('meeting.assembly.participants') }}
      </v-tab>
      <v-tab-item id="participants" key="participants">
        <AssemblyParticipants :assembly="assembly" />
      </v-tab-item>

      <v-tab href="#properties">
        {{ $t('form.properties') }}
      </v-tab>
      <v-tab-item id="properties" key="properties">
        <AssemblyForm :condoid="$route.params.condoid" :assembly="assembly" />
      </v-tab-item>
    </v-tabs>
  </div>
</template>

<script>
import AssemblyAgenda from '../../components/AssemblyAgenda.vue'
import AssemblyParticipants from '../../components/AssemblyParticipants.vue'
import AssemblyForm from '../../components/form/AssemblyForm.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Assembly',
  components: {
    AssemblyAgenda,
    AssemblyParticipants,
    AssemblyForm
  },
  data: () => ({
    assembly: {
      type: 'ordinary',
      refs: {}
    }
  }),
  mounted: function () {
    CondominiumService.getAssembly(this.$route.params.condoid, this.$route.params.assemblyid, true).then(
      (assembly) => {
        this.assembly = assembly
      },
      UIService.showRestError
    )
  }
}
</script>
