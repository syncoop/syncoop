<template>
  <div class="d-flex flex-column">
    <ResolutionLibrary v-if="!readOnly" :assembly="assembly" @changed="$emit('changed')" />
    <v-alert v-if="isDraft && proposals.length" type="info" variant="tonal" class="mb-3">
      {{ $t('ob.proposals') }}
      <div v-for="{ item, reasons } in proposals" :key="item.label" class="my-2">
        {{ reasons.join(', ') }}
        <v-btn size="small" variant="text" :disabled="sending" @click="addProposal(item)">{{ $t('form.add') }} · {{ item.label }}</v-btn>
      </div>
    </v-alert>
    <AssemblyPreparation v-if="isDraft" :assembly="assembly" @changed="$emit('changed')" />
    <div v-for="(item, index) in assembly.agenda" :key="item._id">
      <AssemblyAgendaItem :section="sections[index]" :agendaitem="item" :meetingstate="assembly.state" :live="assembly.live" :canEdit="!readOnly"
        :result="getResult(item)" :participants="assembly.participants" @changed="$emit('changed')" />
      <AssemblyAttachments :assembly="assembly" :item="item" />
      <div class="d-flex justify-end ma-5" v-if="isDraft">
        <v-btn color="error" @click="removeAgendaItem(index)">{{ $t("form.remove") }}</v-btn>
      </div>
    </div>
    <p v-if="assembly.agenda?.length === 0" class="ma-4">{{ $t('meeting.assembly.agenda_empty') }}</p>
    <div>
      <v-btn color="primary" @click="createAgendaItem" :disabled="sending" v-if="isDraft">{{ $t("form.add") }}</v-btn>
    </div>
    <v-dialog v-model="deldiag" max-width="600">
      <v-card>
        <v-card-title>
          <span class="text-headline-small">{{ $t('form.delete.title') }}</span>
        </v-card-title>
        <v-card-text>
          <p v-html="$t('form.delete.description')"></p>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="deldiag = false">
            {{ $t('form.no') }}
          </v-btn>
          <v-btn color="red" variant="text" @click="removeAgendaItemConfirm">
            {{ $t('form.yes') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
<script>
import ConnectorService from '@/services/ConnectorService'
import { profile } from '@/demo'
import AssemblyAttachments from '@/components/AssemblyAttachments.vue'
import ResolutionLibrary from '@/components/ResolutionLibrary.vue'
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import AssemblyPreparation from './AssemblyPreparation.vue'
import AssemblyAgendaItem from '@/components/AssemblyAgendaItem.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getSections } from '@/utils/assembly'

export default {
  props: ['assembly', 'readOnly'],
  emits: ['changed'],
  components: {
    AssemblyAttachments,
    ResolutionLibrary,
    AssemblyAgendaItem,
    AssemblyPreparation
  },
  data: () => ({
    proposals: [],
    agendaindex: -1,
    deldiag: false,
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    // The agenda cannot change anymore once the co-owners received it
    isDraft () {
      return !this.readOnly && this.assembly.state === 'draft'
    },
    sections () {
      return getSections(this.assembly.agenda)
    }
  },
  watch: {
    assembly: {
      immediate: true,
      async handler (assembly) {
        this.proposals = []
        if (!this.isDraft || profile || assembly.region !== 'fr' || assembly.type !== 'ordinary') return
        try {
          const list = await ConnectorService.call(assembly.condo, 'get', '/obligations/assembly/' + assembly._id)
          if (this.assembly === assembly) this.proposals = list
        } catch (error) {
          UIService.showRestError(error)
        }
      }
    }
  },
  methods: {
    addProposal (item) {
      return this.send(CondominiumService.createAssemblyAgendaItem(this.assembly.condo, this.assembly._id, item))
    },
    getResult (item) {
      return this.assembly.results?.items.find(result => result.agendaitem === item._id)
    },
    removeAgendaItem (index) {
      this.agendaindex = index
      this.deldiag = true
    },
    removeAgendaItemConfirm () {
      this.deldiag = false
      return this.send(CondominiumService.deleteAssemblyAgendaItem(this.$route.params.condoid, this.$route.params.assemblyid, this.assembly.agenda[this.agendaindex]._id))
    },
    createAgendaItem () {
      return this.send(CondominiumService.createAssemblyAgendaItem(this.$route.params.condoid, this.$route.params.assemblyid, {
        level: 0,
        label: this.$t('meeting.assembly.newitem'),
        description: this.$t('meeting.assembly.newitem_descr'),
        majority: this.condoStore.properties.company?.majorities?.[this.assembly.type] || 'simple',
        state: 'opened'
      }))
    },
    async send (request) {
      this.sending = true
      try {
        await request
        this.$emit('changed')
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
