<template>
  <v-card>
    <v-card-title>{{ $t('admin.expensecategories') }}</v-card-title>
    <v-card-subtitle><RegionSelection :region="region" /></v-card-subtitle>

    <v-row>
      <v-col>
        <v-card-text>
          <v-list>
            <v-list-item v-for="(category, i) in categories" :key="i">
              <v-list-item-content>
                <v-list-item-title v-text="category.label"></v-list-item-title>
              </v-list-item-content>
            </v-list-item>
            <v-list-item link>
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
        </v-card-text>
      </v-col>
    </v-row>
  </v-card>
</template>
<script>
import RegionSelection from '@/components/form/RegionSelection.vue'
export default {
  components: {
    RegionSelection
  },
  data: () => ({
    region: 'en'
  })
}
</script>
