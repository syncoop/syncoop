<template>
  <div class="d-flex flex-column">
    <h3 class="v-heading text-h3 mt-5 mb-5">{{ $t('admin.title') }}</h3>
    <v-layout row wrap child-flex justify-space-around>
      <v-flex xs12 sm5 class="ma-5">
        <v-card height="100%">
          <div class="d-flex flex-no-wrap justify-space-between">
            <div>
              <v-card-title>{{ $t('admin.users') }}</v-card-title>
              <v-card-subtitle>{{ $t('admin.users_description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-account-multiple</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/admin/users')" text>{{ $t('form.manage') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
      <v-flex xs12 sm5 class="ma-5">
        <v-card height="100%">
          <div class="d-flex flex-no-wrap justify-space-between">
            <div>
              <v-card-title>{{ $t('admin.accounting_numbers') }}</v-card-title>
              <v-card-subtitle>{{ $t('admin.accounting_numbers_description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-bank</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/admin/accountingnumbers')" text>{{ $t('form.manage') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
      <v-flex xs12 sm5 class="ma-5">
        <v-card height="100%">
          <div class="d-flex flex-no-wrap justify-space-between">
            <div>
              <v-card-title>{{ $t('admin.expensecategories') }}</v-card-title>
              <v-card-subtitle>{{ $t('admin.expensecategories_description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-bookmark</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/admin/expensecategories')" text>{{ $t('form.manage') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
    </v-layout>
  </div>
</template>

<script>
export default {
}
</script>
