<template>
  <div class="d-flex flex-column">
    <Condominiums />
    <hoas />

    <h3 class="text-display-small mt-5 mb-5">{{ $t('user.account') }}</h3>
    <v-row justify="space-around">
      <v-col cols="12" sm="5">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('user.profile.title') }}</v-card-title>
              <v-card-subtitle>{{ $t('user.profile.description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-account</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/user/profile')" variant="text">{{ $t('form.edit') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
      <v-col cols="12" sm="5">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('user.security.title') }}</v-card-title>
              <v-card-subtitle>{{ $t('user.security.description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-security</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/user/security')" variant="text">{{ $t('form.setup') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
      <v-col cols="12" sm="5">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('privacy.title') }}</v-card-title>
              <v-card-subtitle class="text-wrap">{{ $t('privacy.description') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-account-lock</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/user/data')" variant="text">{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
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
