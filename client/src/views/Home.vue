<template>
  <div>
    <v-row>
      <v-col cols="2" md="8">
        <v-sheet rounded="lg" min-height="50vh" class="pa-5">
          <h1 class="text-display-large">Syncoop</h1>
          <br />
          <div class="text-headline-small">{{ $t('home.catchMsg') }}</div>
          <br />
          <div>
            <div class="brickrow">
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
            </div>
            <div class="brickrow">
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
            </div>
            <div class="brickrow">
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
              <div class="brick"></div>
            </div>
          </div>
        </v-sheet>
      </v-col>
      <v-col md="4" class="justify-center align-center" align="center">
        <v-sheet class="rounded-circle" min-height="50vh">
          <h3 class="text-headline-small pt-5 mb-5">{{ $t('home.action_title') }}</h3>
          <p><v-icon color="primary" size="20vh">mdi-grass</v-icon></p>
          <p>{{ $t('home.action_text') }}</p>
          <p><v-btn @click="$router.push('/register')" color="primary">{{ $t('home.action_button') }}</v-btn></p>
        </v-sheet>
      </v-col>
    </v-row>

    <v-banner lines="one" bg-color="primary" rounded="lg" class="mt-5 mb-2">
      <h4 class="text-headline-large">{{ $t('home.benefits') }}</h4>
    </v-banner>

    <v-row>
      <v-col cols="3" md="4">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('home.freedom_title') }}</v-card-title>
              <v-card-subtitle>{{ $t('home.freedom_text') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-lock-open-outline</v-icon>
          </div>
        </v-card>
      </v-col>
      <v-col md="4">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('home.tools_title') }}</v-card-title>
              <v-card-subtitle>{{ $t('home.tools_text') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-bed</v-icon>
          </div>
        </v-card>
      </v-col>
      <v-col md="4">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('home.transparency_title') }}</v-card-title>
              <v-card-subtitle>{{ $t('home.transparency_text') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-home-search</v-icon>
          </div>
        </v-card>
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="3" md="4">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('home.freebeer_title') }}</v-card-title>
              <v-card-subtitle>{{ $t('home.freebeer_text') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-currency-usd</v-icon>
          </div>
        </v-card>
      </v-col>
      <v-col md="4">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('home.accounting_title') }}</v-card-title>
              <v-card-subtitle>{{ $t('home.accounting_text') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-chart-timeline-variant</v-icon>
          </div>
        </v-card>
      </v-col>
      <v-col md="4">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('home.community_title') }}</v-card-title>
              <v-card-subtitle>{{ $t('home.community_text') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-account-multiple</v-icon>
          </div>
        </v-card>
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="3" md="4">
      </v-col>
      <v-col cols="3" md="4">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('home.pro_title') }}</v-card-title>
              <v-card-subtitle>{{ $t('home.pro_text') }}</v-card-subtitle>
            </div>
            <v-icon color="primary" size="15vh">mdi-briefcase</v-icon>
          </div>
        </v-card>
      </v-col>
    </v-row>
  </div>
</template>

<script>
export default {
  name: 'Home'
}
</script>
<style lang="scss" scoped>
.sc-banner{
  padding: 5vh;
}

.sc-strike{
  text-decoration: line-through;
}

.sc-banner img{
  width: 20vh;
  height: auto;
}

</style>
