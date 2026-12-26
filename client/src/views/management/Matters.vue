<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('matter.title') }}</h3>
    <p class="mb-4">{{ $t(condoStore.canAudit ? 'matter.help' : 'matter.help_member') }}</p>
    <v-card>
      <div class="d-flex flex-wrap ga-4 pa-4 align-center">
        <v-switch v-model="over" :label="$t('matter.over')" color="primary" density="compact" hide-details></v-switch>
        <v-spacer></v-spacer>
        <v-btn v-if="condoStore.canParticipate" color="primary" prepend-icon="mdi-plus" @click="create">{{ $t(canWrite ? 'matter.new' : 'matter.report') }}</v-btn>
      </div>
      <v-list v-if="shown.length > 0" lines="two">
        <v-list-item v-for="item in shown" :key="item._id" :to="link + 'matter/' + item._id" :prepend-icon="icons[item.type]" :title="'n° ' + item.num + ' - ' + item.title"
          :subtitle="[$t('matter.types.' + item.type), formatDay(item.created), item.place || getPlace(item.target), item.authorname].filter(Boolean).join(' - ')">
          <template v-slot:append>
            <v-chip v-if="item.urgent && !isOver(item)" size="small" color="red" class="ml-2">{{ $t('matter.urgent') }}</v-chip>
            <v-chip size="small" class="ml-2" :color="colors[item.state]">{{ $t('matter.states.' + item.state) }}</v-chip>
          </template>
        </v-list-item>
      </v-list>
      <v-card-text v-else-if="loaded">{{ $t('matter.empty') }}</v-card-text>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import management from '@/utils/management'
import { MATTER_COLORS, MATTER_FILES, MATTER_ICONS, getMatterFields, isOver, uploadFiles } from '@/utils/matter'

export default {
  name: 'Matters',
  mixins: [management],
  components: {
    FormDialog
  },
  data: () => ({
    items: [],
    over: false,
    loaded: false,
    icons: MATTER_ICONS,
    colors: MATTER_COLORS
  }),
  computed: {
    shown () {
      return this.items.filter(item => this.over || !isOver(item))
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    isOver,
    async refresh () {
      try {
        const [items] = await Promise.all([this.call('get', '/matters'), this.loadPlaces()])
        Object.assign(this, { items, loaded: true })
      } catch (error) {
        this.showError(error)
      }
    },
    create () {
      let created
      this.openForm({
        title: this.$t(this.canWrite ? 'matter.new' : 'matter.report'),
        fields: [...getMatterFields(this, this.canWrite), { key: 'photos', label: this.$t('matter.photos'), type: 'file', multiple: true, accept: MATTER_FILES, hint: this.$t('matter.photos_help') }],
        values: { type: 'incident', urgent: false, shared: false },
        save: async ({ photos, ...values }) => {
          // After an error on a photo, only the photos are sent again
          created = created || await this.call('post', '/matters', values)
          await uploadFiles(this.condoid, created._id, photos)
          return created
        },
        saved: ({ _id }) => this.$router.push(this.link + 'matter/' + _id)
      })
    }
  }
}
</script>
