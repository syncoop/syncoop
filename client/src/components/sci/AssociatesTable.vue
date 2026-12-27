<template>
  <v-table density="compact">
    <thead>
      <tr>
        <th>{{ $t('sci.associate') }}</th>
        <th class="text-right">{{ $t('sci.right_full') }}</th>
        <th class="text-right" v-if="split">{{ $t('sci.right_usufruct') }}</th>
        <th class="text-right" v-if="split">{{ $t('sci.right_bare') }}</th>
        <th class="text-right">%</th>
        <th v-if="$slots.actions"></th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="associate in associates" :key="associate._id">
        <td>{{ associate.name }}<v-chip v-if="associate.professional" size="small" class="ml-2">LMP</v-chip><div class="text-medium-emphasis">{{ associate.email }}</div></td>
        <td class="text-right">{{ getFull(associate) }}</td>
        <td class="text-right" v-if="split">{{ associate.usufruct - getFull(associate) }}</td>
        <td class="text-right" v-if="split">{{ associate.bare - getFull(associate) }}</td>
        <td class="text-right">{{ associate.total > 0 ? (Math.round(associate.bare / associate.total * 10000) / 100).toLocaleString($i18n.locale) : 0 }}</td>
        <td class="text-right" v-if="$slots.actions"><slot name="actions" :associate="associate"></slot></td>
      </tr>
    </tbody>
  </v-table>
</template>

<script>
export default {
  name: 'AssociatesTable',
  props: {
    associates: { type: Array, required: true }
  },
  computed: {
    split () {
      return this.associates.some(({ usufruct, bare }) => usufruct !== bare)
    }
  },
  methods: {
    getFull ({ usufruct, bare }) {
      return Math.min(usufruct, bare)
    }
  }
}
</script>
