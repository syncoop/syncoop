<template>
  <div>
    <div v-for="(item, index) in assembly.agenda" :key="index" :md-label="item.label" md-done.sync="agendaIsDone(item)" class="md-layout">
      <div class="md-layout-item md-size-100">
        <AssemblyAgendaItem :section="getSection(index, item.level)" :agendaitem="item" />
      </div>
      <div class="md-layout-item md-size-33 md-alignment-top-right">
        <md-button class="md-accent" @click="removeAgendaItem(index)">{{ $t("form.remove") }}</md-button>
      </div>
    </div>
    <div>
      <md-button class="md-primary md-raised" @click="createAgendaItem">{{ $t("form.add") }}</md-button>
    </div>
  </div>
</template>
<script>
import AssemblyAgendaItem from '@/components/AssemblyAgendaItem.vue'

export default {
  props: ['assembly'],
  components: {
    AssemblyAgendaItem
  },
  data: () => ({
    latestsection: [0, 0]
  }),
  mounted: () => {
    this.latestsection = [0, 0]
  },
  methods: {
    agendaIsDone (item) {
      return (item.state !== 'open')
    },
    removeAgendaItem (index) {
      this.assembly.agenda.splice(index, 1)
    },
    createAgendaItem () {
      this.assembly.agenda.push({
        level: 0,
        label: 'New Section',
        majority: 'simple',
        state: 'open'
      })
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
    }
  }
}
</script>
