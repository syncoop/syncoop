<template>
  <div>
    <div v-for="(item, index) in assembly.agenda" :key="index" :md-label="item.label" md-done.sync="agendaIsDone(item)" class="md-layout">
      <div class="md-layout-item md-size-100">
        <AssemblyAgendaItem :section="getSection(index, item.level)" :agendaitem="item" :meetingstate="assembly.state" :canEdit="canEdit()" />
      </div>
      <div class="md-layout-item md-size-33 md-alignment-top-right" v-if="canEdit()">
        <md-button class="md-accent" @click="removeAgendaItem(index)">{{ $t("form.remove") }}</md-button>
        <md-dialog-confirm
          :md-active.sync="deldiag"
          :md-title="$t('form.delete.title')"
          :md-content="$t('form.delete.description')"
          :md-confirm-text="$t('form.yes')"
          :md-cancel-text="$t('form.no')"
          @md-confirm="removeAgendaItemConfirm" />
      </div>
    </div>
    <div>
      <md-button class="md-primary md-raised" @click="createAgendaItem" v-if="canEdit()">{{ $t("form.add") }}</md-button>
    </div>
  </div>
</template>
<script>
import AssemblyAgendaItem from '@/components/AssemblyAgendaItem.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  props: ['assembly', 'readOnly'],
  components: {
    AssemblyAgendaItem
  },
  data: () => ({
    latestsection: [0, 0],
    agendaindex: -1,
    deldiag: false
  }),
  mounted: () => {
    this.latestsection = [0, 0]
  },
  methods: {
    agendaIsDone (item) {
      return (item.state !== 'open')
    },
    removeAgendaItem (index) {
      this.agendaindex = index
      this.deldiag = true
    },
    removeAgendaItemConfirm () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.deleteAssemblyAgendaItem(this.$route.params.condoid, this.$route.params.assemblyid, this.agendaindex).then(
        (assembly) => {
          this.sending = false
          this.assembly.agenda.splice(this.agendaindex, 1)
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    },
    createAgendaItem () {
      const agendaitem = {
        level: 0,
        label: 'New Section',
        majority: 'simple',
        state: 'open'
      }

      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.createAssemblyAgendaItem(this.$route.params.condoid, this.$route.params.assemblyid, agendaitem).then(
        (item) => {
          this.sending = false
          this.assembly.agenda.push(item)
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    },
    getSection (index, level) {
      if (index === 0 && level === 0) {
        this.latestsection[level] = 0
      }
      this.latestsection[level]++
      let section = this.latestsection[0]
      for (let i = 1; i <= level; ++i) {
        section += '.' + this.latestsection[i]
      }
      for (let i = level + 1; i < this.latestsection.length; ++i) {
        this.latestsection[i] = 0
      }
      return section
    },
    canEdit () {
      return !this.readOnly
    }
  }
}
</script>
