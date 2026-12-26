<template>
  <div class="d-flex flex-column">
    <h3 class="text-display-small mt-5 mb-5">{{ $t('admin.title') }}</h3>
    <v-row justify="space-around">
      <v-col cols="12" sm="5">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('admin.users') }}</v-card-title>
              <v-card-subtitle>{{ $t('admin.users_description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-account-multiple</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/admin/users')" variant="text">{{ $t('form.manage') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
      <v-col cols="12" sm="5">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('admin.accounting_numbers') }}</v-card-title>
              <v-card-subtitle>{{ $t('admin.accounting_numbers_description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-bank</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/admin/accountingnumbers')" variant="text">{{ $t('form.manage') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
      <v-col cols="12" sm="5">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('admin.expensecategories') }}</v-card-title>
              <v-card-subtitle>{{ $t('admin.expensecategories_description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-bookmark</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/admin/expensecategories')" variant="text">{{ $t('form.manage') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
      <v-col cols="12" sm="5">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('plan.title') }}</v-card-title>
              <v-card-subtitle>{{ $t('plan.operator') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-star-circle</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/admin/plan')" variant="text">{{ $t('form.manage') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
      <v-col cols="12" sm="5">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('legalrate.title') }}</v-card-title>
              <v-card-subtitle>{{ $t('legalrate.description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-percent</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/admin/legalrates')" variant="text">{{ $t('form.manage') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
  </div>
</template>

<script>
export default {
}
</script>
