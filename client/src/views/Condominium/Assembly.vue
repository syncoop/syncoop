<template>
  <v-card>
    <v-card-title>
      {{ $t('meeting.assembly.' + assembly.type) }}: {{ assembly.label }}
      <v-subheader>{{ $t('meeting.assembly.' + assembly.type + '_descr') }}</v-subheader>
      <v-spacer></v-spacer>
      <v-chip class="ma-2" small>{{ $t('meeting.assembly.state.' + assembly.state) }}</v-chip>
      <v-btn class="ma-2" v-if="assembly.state === 'draft'" @click="changeState('published')" color="primary" small>{{ $t('form.publish') }}</v-btn>
      <v-btn class="ma-2" v-if="assembly.state === 'published'" @click="changeState('opened')" color="primary" small>{{ $t('form.open') }}</v-btn>
      <v-btn class="ma-2" v-if="assembly.state === 'draft'" @click="changeState('canceled')" color="error" small>{{ $t('form.cancel') }}</v-btn>
    </v-card-title>
    <v-card-text>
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
    </v-card-text>
  </v-card>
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
  },
  methods: {
    changeState (state) {
      CondominiumService.updateAssemblyState(this.$route.params.condoid, this.$route.params.assemblyid, state).then(
        () => {
          this.assembly.state = state
        },
        error => {
          UIService.showRestError(error, this.$t('error.form.update'))
        }
      )
    }
  }
}
</script>
