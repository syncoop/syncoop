<template>
  <div class="d-flex flex-column">
    <hoas />

    <h3 class="v-heading text-h3 mb-5">{{ $t('user.account') }}</h3>
    <v-layout row wrap child-flex justify-space-between>
      <v-flex xs12 sm5>
        <v-card>
          <div class="d-flex flex-no-wrap justify-space-between">
            <div>
              <v-card-title>{{ $t('user.profile.title') }}</v-card-title>
              <v-card-subtitle>{{ $t('user.profile.description') }}</v-card-subtitle>
            </div>
            <v-icon color="blue" size="15vh">person</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/user/profile')" text>{{ $t('form.edit') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
      <v-flex xs12 sm5>
        <v-card>
          <div class="d-flex flex-no-wrap justify-space-between">
            <div>
              <v-card-title>{{ $t('user.security.title') }}</v-card-title>
              <v-card-subtitle>{{ $t('user.security.description') }}</v-card-subtitle>
            </div>
            <v-icon color="blue" size="15vh">security</v-icon>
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

export default {
  components: {
    Hoas
  }
}
</script>
