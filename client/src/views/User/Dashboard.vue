<template>
  <div class="d-flex flex-column">
    <Condominiums />
    <hoas />

    <h3 class="v-heading text-h3 mt-5 mb-5">{{ $t('user.account') }}</h3>
    <v-layout row wrap child-flex justify-space-around>
      <v-flex xs12 sm5 class="ma-5">
        <v-card height="100%">
          <div class="d-flex flex-no-wrap justify-space-between">
            <div>
              <v-card-title>{{ $t('user.profile.title') }}</v-card-title>
              <v-card-subtitle>{{ $t('user.profile.description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-account</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/user/profile')" text>{{ $t('form.edit') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
      <v-flex xs12 sm5 class="ma-5">
        <v-card height="100%">
          <div class="d-flex flex-no-wrap justify-space-between">
            <div>
              <v-card-title>{{ $t('user.security.title') }}</v-card-title>
              <v-card-subtitle>{{ $t('user.security.description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-security</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/user/security')" text>{{ $t('form.setup') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
    </v-layout>
  </div>
</template>

<script>
import Hoas from '../../components/HOAs.vue'
import Condominiums from '../../components/Condominiums.vue'

export default {
  components: {
    Hoas,
    Condominiums
  }
}
</script>
