<template>
  <div v-if="owner && (joint.length > 0 || !readOnly)">
    <v-list-subheader inset>{{ $t('estate.joint.title') }}</v-list-subheader>
    <template v-if="joint.length > 0">
      <v-list-item v-for="(person, index) in people" :key="person.key" :title="person.firstname + ' ' + person.lastname" :subtitle="index === 0 ? $t('estate.joint.representative') : undefined">
        <template v-slot:prepend><v-icon color="primary">{{ index === 0 ? 'mdi-account-star' : 'mdi-account' }}</v-icon></template>
      </v-list-item>
      <v-alert v-if="!owner.mandated" class="mx-4 my-2" type="warning" variant="tonal" density="compact">{{ $t('estate.joint.missing') }}</v-alert>
    </template>
    <v-btn v-if="!readOnly" class="mx-4 my-2" color="primary" variant="tonal" @click="edit">{{ $t(joint.length > 0 ? 'estate.joint.edit' : 'estate.joint.add') }}</v-btn>
    <v-divider></v-divider>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import CondominiumService from '@/services/CondominiumService'

/** Lot of a condominium with several owners at once: one of them is their representative. */
export default {
  name: 'JointOwners',
  props: {
    estate: { type: Object, required: true },
    readOnly: Boolean
  },
  components: {
    FormDialog
  },
  emits: ['change'],
  computed: {
    owner () {
      return this.estate.owners?.findLast(({ toDate }) => !toDate || new Date(toDate) > new Date())
    },
    joint () {
      return this.owner.joint || []
    },
    people () {
      return [this.owner, ...this.joint].map(({ user, guest, refs = {} }) => {
        const { firstname, lastname, email } = (refs.user || refs.guest)?.contact || {}
        return { key: user ? 'user:' + user : 'guest:' + guest, firstname, lastname, email }
      })
    }
  },
  methods: {
    edit () {
      this.$refs.dialog.open({
        title: this.$t('estate.joint.title'), text: this.$t('estate.joint.help') + '\n\n' + this.$t('estate.joint.name_help'), width: 900,
        fields: ({ people }) => [
          {
            key: 'people', label: this.$t('estate.joint.people'), type: 'people',
            columns: [{ key: 'firstname', label: this.$t('sci.firstname') }, { key: 'lastname', label: this.$t('sci.lastname') }, { key: 'email', label: this.$t('user.email'), type: 'email' }]
          },
          {
            key: 'first', label: this.$t('estate.joint.representative'), type: 'select', required: true,
            items: people.map((person, index) => ({ value: index, label: [person.firstname, person.lastname].filter(Boolean).join(' ') || person.email || String(index + 1) }))
          },
          { key: 'mandated', label: this.$t('estate.joint.mandated'), hint: this.$t('estate.joint.mandated_help'), type: 'checkbox' }
        ],
        values: { people: [...this.people.map(person => ({ ...person })), ...(this.joint.length > 0 ? [] : [{}])], first: 0, mandated: !!this.owner.mandated },
        save: ({ people, first, mandated }) => {
          const chosen = people[first] || people[0]
          return CondominiumService.saveJointOwners(this.estate.condo, this.estate._id, { people: [chosen, ...people.filter(person => person !== chosen)], mandated: !!mandated })
        },
        saved: () => this.$emit('change')
      })
    }
  }
}
</script>
