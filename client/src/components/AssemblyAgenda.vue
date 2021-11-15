<template>
  <div class="d-flex flex-column">
    <div v-for="(item, index) in assembly.agenda" :key="index" :md-label="item.label" md-done.sync="agendaIsDone(item)">
      <div>
        <AssemblyAgendaItem :section="getSection(index, item.level)" :agendaitem="item" :meetingstate="assembly.state" :canEdit="canEdit()" :canVote="canVote" :voted="hasVoted(item._id)"/>
      </div>
      <div class="d-flex justify-end ma-5" v-if="canEdit()">
        <v-btn color="error" @click="removeAgendaItem(index)">{{ $t("form.remove") }}</v-btn>
        <v-dialog v-model="deldiag" width="80vh">
          <v-card>
            <v-card-title>
              <span class="headline">{{ $t('form.delete.title') }}</span>
            </v-card-title>
            <v-card-text>
              <p v-html="$t('form.delete.description')"></p>
            </v-card-text>
            <v-card-actions>
              <v-spacer></v-spacer>
              <v-btn color="darken-1" text @click="deldiag = false">
                {{ $t('form.no') }}
              </v-btn>
              <v-btn color="red" text @click="removeAgendaItemConfirm">
                {{ $t('form.yes') }}
              </v-btn>
            </v-card-actions>
          </v-card>
        </v-dialog>
      </div>
    </div>
    <div>
      <v-btn color="primary" @click="createAgendaItem" v-if="canEdit()">{{ $t("form.add") }}</v-btn>
    </div>
  </div>
</template>
<script>
import AssemblyAgendaItem from '@/components/AssemblyAgendaItem.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  props: ['assembly', 'readOnly', 'canVote'],
  components: {
    AssemblyAgendaItem
  },
  data: () => ({
    latestsection: [0, 0],
    agendaindex: -1,
    deldiag: false,
    sending: false
  }),
  mounted: () => {
  },
  methods: {
    agendaIsDone (item) {
      return (item.state !== 'opened')
    },
    removeAgendaItem (index) {
      this.agendaindex = index
      this.deldiag = true
    },
    removeAgendaItemConfirm () {
      this.deldiag = false
      this.showSuccess = false
      this.showError = false
      this.sending = true

      if (this.agendaindex > -1) {
        CondominiumService.deleteAssemblyAgendaItem(this.$route.params.condoid, this.$route.params.assemblyid, this.assembly.agenda[this.agendaindex]._id).then(
          (assembly) => {
            this.sending = false
            this.assembly.agenda.splice(this.agendaindex, 1)
          },
          error => {
            UIService.showRestError(error)
            this.sending = false
          }
        )
      }
    },
    createAgendaItem () {
      const agendaitem = {
        level: 0,
        label: 'New Section',
        description: 'My new section description.',
        majority: 'simple',
        state: 'opened'
      }
      this.sending = true

      CondominiumService.createAssemblyAgendaItem(this.$route.params.condoid, this.$route.params.assemblyid, agendaitem).then(
        (item) => {
          this.sending = false
          agendaitem._id = item._id
          this.assembly.agenda.push(agendaitem)
        },
        error => {
          UIService.showRestError(error)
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
    },
    hasVoted (agendaitemid) {
      if (this.assembly && this.$route.params.code) {
        const participant = this.assembly.participants.find(p => p.code === this.$route.params.code)
        if (participant) {
          return (participant.votes.find(v => v.agendaitem.toString() === agendaitemid.toString()) !== undefined)
        }
      }

      return false
    }
  }
}
</script>
