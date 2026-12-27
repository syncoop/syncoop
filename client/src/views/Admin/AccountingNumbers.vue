<template>
  <v-card>
    <v-card-title>{{ $t('admin.accounting_numbers') }}</v-card-title>
    <v-card-subtitle><RegionSelection :region="region" @change="regionChanged" /></v-card-subtitle>
    <v-row>
      <v-col>
        <v-card-text>
          <v-treeview
            :key="version"
            v-model:activated="tree"
            :load-children="retrieveNumbers"
            :items="numbers"
            item-value="_id"
            item-title="label"
            selected-color="indigo"
            activatable
            return-object
            expand-icon="mdi-chevron-down"
          >
          </v-treeview>
        </v-card-text>
      </v-col>

      <v-divider vertical></v-divider>

      <v-col cols="12" md="6">
        <v-card-text>
          <div
            v-if="tree.length === 0"
            key="title"
            class="text-title-large font-weight-light text-grey pa-4 text-center"
          >
            <div>{{ $t('admin.accounting_numbers_description') }}</div>
            <div>
              <v-btn @click="createDefaultAccountingNumbers">{{ $t('admin.accounting_numbers_defaults') }}</v-btn>
            </div>
          </div>

          <v-scroll-x-transition group hide-on-leave>
            <v-list lines="two" v-for="(number, i) in tree" :key="i">
              <v-list-item>
                  <v-list-item-title>{{ $t('accounting.class') }}</v-list-item-title>
                  <v-list-item-subtitle>{{ $t('accounting.class_' + number.nclass) }}</v-list-item-subtitle>
              </v-list-item>
              <v-list-item>
                  <v-list-item-title>{{ $t('accounting.label') }}</v-list-item-title>
                  <v-list-item-subtitle>{{ number.label }}</v-list-item-subtitle>
              </v-list-item>
              <v-list-item v-if="number.code">
                  <v-list-item-title>{{ $t('accounting.code') }}</v-list-item-title>
                  <v-list-item-subtitle>{{ number.code }}</v-list-item-subtitle>
              </v-list-item>

              <v-divider></v-divider>

              <v-list-item link v-if="!number.computed" @click="$router.push('/admin/accountingnumber/' + number._id)">
                  <v-list-item-title>{{ $t('form.edit') }}</v-list-item-title>
                <template v-slot:append>
                  <v-btn icon size="small">
                    <v-icon>mdi-pencil-outline</v-icon>
                  </v-btn>
                </template>
              </v-list-item>
              <v-list-item link @click="$router.push({ path: '/admin/accountingnumber/create', query: { nclass: number.nclass, parent: (number.computed ? undefined : number._id) } })">
                  <v-list-item-title>{{ $t('form.create') }}</v-list-item-title>
                <template v-slot:append>
                  <v-btn color="primary" icon size="small">
                    <v-icon>mdi-plus</v-icon>
                  </v-btn>
                </template>
              </v-list-item>
            </v-list>
          </v-scroll-x-transition>
        </v-card-text>
      </v-col>
    </v-row>
  </v-card>
</template>
<script>
import RegionSelection from '@/components/form/RegionSelection.vue'
import AccountingService from '../../services/AccountingService'
import UIService from '@/services/UIService'

export default {
  name: 'AdminAccountingNumbers',
  components: {
    RegionSelection
  },
  data: () => ({
    tree: [],
    loading: false,
    version: 0, // Another tree each time: it remembers what it already read
    numbers: [],
    region: 'en'
  }),
  mounted: function () {
    this.setClasses()
  },
  methods: {
    /** The numbers of a class are read when it is opened. */
    setClasses () {
      this.tree = []
      this.version++
      this.numbers = [
        { label: this.$t('accounting.class_advance'), nclass: 'advance', _id: 'advance', computed: true, children: [] },
        { label: this.$t('accounting.class_asset'), nclass: 'asset', _id: 'asset', computed: true, children: [] },
        { label: this.$t('accounting.class_thirdparty'), nclass: 'thirdparty', _id: 'thirdparty', computed: true, children: [] },
        { label: this.$t('accounting.class_financial'), nclass: 'financial', _id: 'financial', computed: true, children: [] },
        { label: this.$t('accounting.class_expense'), nclass: 'expense', _id: 'expense', computed: true, children: [] },
        { label: this.$t('accounting.class_income'), nclass: 'income', _id: 'income', computed: true, children: [] }
      ]
    },
    regionChanged (region) {
      this.region = region
      this.setClasses()
    },
    async retrieveNumbers (parent) {
      return AccountingService.getAccountingNumbers(parent, this.region).then(
        (numbers) => {
          parent.children.push(...numbers)
        },
        UIService.showRestError
      )
    },
    createDefaultAccountingNumbers () {
      return AccountingService.createDefaultAccountingNumbers(this.region).then(
        () => {
          this.setClasses()
        },
        UIService.showRestError
      )
    }
  }
}
</script>
