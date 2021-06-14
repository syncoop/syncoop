<template>
  <v-card>
    <v-card-title>{{ $t('admin.accounting_numbers') }}</v-card-title>
    <v-card-subtitle><RegionSelection :region="region" @change="regionChanged" /></v-card-subtitle>
    <v-row>
      <v-col>
        <v-card-text>
          <v-treeview
            :active.sync="tree"
            :load-children="retrieveNumbers"
            :items="numbers"
            item-key="_id"
            item-text="label"
            selected-color="indigo"
            activatable
            return-object
            expand-icon="mdi-chevron-down"
            on-icon="mdi-bookmark"
            off-icon="mdi-bookmark-outline"
            indeterminate-icon="mdi-bookmark-minus"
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
            class="title font-weight-light grey--text pa-4 text-center"
          >
            <div>{{ $t('admin.accounting_numbers_description') }}</div>
            <div>
              <v-btn @click="createDefaultAccountingNumbers">{{ $t('admin.accounting_numbers_defaults') }}</v-btn>
            </div>
          </div>

          <v-scroll-x-transition
            group
            hide-on-leave
          >
            <v-list two-line v-for="(number, i) in tree" :key="i">
              <v-list-item>
                <v-list-item-content>
                  <v-list-item-title v-text="$t('accounting.class')"></v-list-item-title>
                  <v-list-item-subtitle>{{ $t('accounting.class_' + number.nclass) }}</v-list-item-subtitle>
                </v-list-item-content>
              </v-list-item>
              <v-list-item>
                <v-list-item-content>
                  <v-list-item-title v-text="$t('accounting.label')"></v-list-item-title>
                  <v-list-item-subtitle v-text="number.label"></v-list-item-subtitle>
                </v-list-item-content>
              </v-list-item>
              <v-list-item v-if="number.code">
                <v-list-item-content>
                  <v-list-item-title v-text="$t('accounting.code')"></v-list-item-title>
                  <v-list-item-subtitle v-text="number.code"></v-list-item-subtitle>
                </v-list-item-content>
              </v-list-item>

              <v-divider></v-divider>

              <v-list-item link v-if="!number.computed" @click="$router.push('/admin/accountingnumber/' + number._id)">
                <v-list-item-content>
                  <v-list-item-title v-text="$t('form.edit')"></v-list-item-title>
                </v-list-item-content>
                <v-list-item-action>
                  <v-btn class="text--primary" fab small>
                    <v-icon>mdi-pencil-outline</v-icon>
                  </v-btn>
                </v-list-item-action>
              </v-list-item>
              <v-list-item link @click="$router.push({ path: '/admin/accountingnumber/create', query: { nclass: number.nclass, parent: (number.computed ? undefined : number._id) } })">
                <v-list-item-content>
                  <v-list-item-title v-text="$t('form.create')"></v-list-item-title>
                </v-list-item-content>
                <v-list-item-action>
                  <v-btn color="primary" class="text--primary" fab small>
                    <v-icon>mdi-plus</v-icon>
                  </v-btn>
                </v-list-item-action>
              </v-list-item>
            </v-list>
          </v-scroll-x-transition>
        </v-card-text>
      </v-col>
    </v-row>

    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </v-card>
</template>
<script>
import RegionSelection from '@/components/form/RegionSelection.vue'
import AccountingService from '../../services/AccountingService'

export default {
  name: 'AdminAccountingNumbers',
  components: {
    RegionSelection
  },
  data: () => ({
    showError: false,
    latestError: null,
    tree: [],
    loading: false,
    numbers: [],
    region: 'en'
  }),
  mounted: function () {
    this.numbers = [
      { label: this.$t('accounting.class_advance'), nclass: 'advance', _id: 'advance', computed: true, children: [] },
      { label: this.$t('accounting.class_thirdparty'), nclass: 'thirdparty', _id: 'thirdparty', computed: true, children: [] },
      { label: this.$t('accounting.class_financial'), nclass: 'financial', _id: 'financial', computed: true, children: [] },
      { label: this.$t('accounting.class_expense'), nclass: 'expense', _id: 'expense', computed: true, children: [] },
      { label: this.$t('accounting.class_income'), nclass: 'income', _id: 'income', computed: true, children: [] }
    ]
  },
  methods: {
    regionChanged (region) {
      this.region = region
    },
    async retrieveNumbers (parent) {
      return AccountingService.getAccountingNumbers(parent, this.region).then(
        (numbers) => {
          parent.children.push(...numbers)
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    },
    createDefaultAccountingNumbers () {
      return AccountingService.createDefaultAccountingNumbers(this.region).then(
        () => {
          window.location.reload()
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    }
  }
}
</script>
