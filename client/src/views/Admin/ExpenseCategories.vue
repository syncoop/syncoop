<template>
  <v-card>
    <v-card-title>{{ $t('admin.expensecategories') }}</v-card-title>
    <v-card-subtitle><RegionSelection :region="region" @change="regionChanged" /></v-card-subtitle>

    <v-row>
      <v-col>
        <v-card-text>
          <v-list v-model="catindex">
            <v-list-item-group>
              <v-list-item v-for="(category, i) in categories" :key="i" @click="cat = category">
                <v-list-item-content>
                  <v-list-item-title v-text="category.label"></v-list-item-title>
                </v-list-item-content>
              </v-list-item>
            </v-list-item-group>
            <v-list-item link @click="cat = { region: region, accountnumber: {} }">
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
        </v-card-text>
      </v-col>
      <v-col cols="12" md="6">
        <v-card-text>
          <div
            v-if="categories.length === 0"
            key="title"
            class="title font-weight-light grey--text pa-4 text-center"
          >
            <div>
              <v-btn @click="createDefaultCategories">{{ $t('admin.expensecategories_defaults') }}</v-btn>
            </div>
          </div>
          <ExpenseCategoryForm :category="cat" v-if="cat !== undefined" @created="created" @updated="updated" @deleted="deleted" />
        </v-card-text>
      </v-col>
    </v-row>

    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </v-card>
</template>
<script>
import RegionSelection from '@/components/form/RegionSelection.vue'
import ExpenseCategoryForm from '@/components/form/ExpenseCategoryForm.vue'
import ExpenseService from '@/services/ExpenseService'

export default {
  components: {
    RegionSelection,
    ExpenseCategoryForm
  },
  data: () => ({
    region: 'en',
    catindex: -1,
    cat: undefined,
    categories: [],
    showError: false,
    latestError: null
  }),
  mounted: function () {
    this.getCategories()
  },
  methods: {
    regionChanged (region) {
      this.region = region
      this.getCategories()
    },
    getCategories () {
      ExpenseService.getCategories(this.region).then(
        (categories) => {
          this.categories = categories
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    },
    created (category) {
      this.categories.push(category)
      this.cat = undefined
    },
    updated (category) {
      this.categories[this.catindex] = category
      this.cat = undefined
    },
    deleted () {
      this.categories.splice(this.catindex, 1)
      this.cat = undefined
    },
    createDefaultCategories () {
      return ExpenseService.createDefaultCategories(this.region).then(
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
