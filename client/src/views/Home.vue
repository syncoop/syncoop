<template>
  <div class="home">
    <v-sheet rounded="lg" class="hero">
      <div>
        <h1 class="text-headline-large font-weight-bold">{{ $t('home.title') }}</h1>
        <p class="text-title-large font-weight-regular my-5">{{ $t('home.catchMsg') }}</p>
        <div class="d-flex flex-wrap ga-3">
          <v-btn v-if="authStore.status.loggedIn" color="primary" size="large" to="/user/dashboard">{{ $t('home.dashboard_button') }}</v-btn>
          <template v-else>
            <v-btn color="primary" size="large" to="/register">{{ $t('home.action_button') }}</v-btn>
            <v-btn color="primary" size="large" variant="outlined" to="/login">{{ $t('home.login_button') }}</v-btn>
          </template>
        </div>
      </div>
      <div class="hero-wall" aria-hidden="true">
        <div v-for="row in 6" :key="row" class="brickrow">
          <div v-for="brick in 6" :key="brick" class="brick"></div>
        </div>
      </div>
    </v-sheet>

    <div class="kinds">
      <v-card v-for="(icon, kind) in kinds" :key="kind">
        <v-card-title class="d-flex align-center ga-3 text-headline-small pt-5">
          <v-icon color="primary" size="36" :icon="icon"></v-icon>{{ $t('home.' + kind + '.title') }}
        </v-card-title>
        <v-card-text>
          <p class="text-body-large mb-4">{{ $t('home.' + kind + '.text') }}</p>
          <ul class="features">
            <li v-for="(feature, index) in $tm('home.' + kind + '.features')" :key="index"><v-icon color="primary" size="20" icon="mdi-check"></v-icon><span>{{ $rt(feature) }}</span></li>
          </ul>
        </v-card-text>
      </v-card>
    </div>

    <h2 class="text-headline-medium">{{ $t('home.both_title') }}</h2>
    <div class="card-grid both">
      <v-card v-for="(icon, key) in both" :key="key" :prepend-icon="icon" :title="$t('home.both.' + key + '.title')" :text="$t('home.both.' + key + '.text')"></v-card>
    </div>
    <p class="text-medium-emphasis">{{ $t('home.optional') }}</p>

    <h2 class="text-headline-medium">{{ $t('home.values_title') }}</h2>
    <div class="card-grid">
      <v-card v-for="(icon, key) in values" :key="key" variant="tonal" color="primary" :prepend-icon="icon" :title="$t('home.values.' + key + '.title')" :text="$t('home.values.' + key + '.text')"></v-card>
    </div>

    <v-sheet v-if="!authStore.status.loggedIn" color="primary" rounded="lg" class="start">
      <div>
        <h2 class="text-headline-small">{{ $t('home.start_title') }}</h2>
        <p class="mt-2">{{ $t('home.start_text') }}</p>
      </div>
      <div class="d-flex flex-wrap ga-3">
        <v-btn color="white" to="/register">{{ $t('home.action_button') }}</v-btn>
        <v-btn variant="outlined" to="/help">{{ $t('menu.help') }}</v-btn>
      </div>
    </v-sheet>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'

export default {
  name: 'Home',
  data: () => ({
    kinds: { condo: 'mdi-home-city', sci: 'mdi-domain', owner: 'mdi-sofa' },
    both: {
      bank: 'mdi-bank',
      invoice: 'mdi-receipt-text',
      late: 'mdi-clock-alert',
      letters: 'mdi-email-fast',
      daily: 'mdi-tools',
      documents: 'mdi-folder-multiple',
      einvoice: 'mdi-file-send',
      assistant: 'mdi-robot',
      phone: 'mdi-cellphone'
    },
    values: {
      freedom: 'mdi-lock-open-outline',
      transparency: 'mdi-home-search',
      tools: 'mdi-bed',
      pro: 'mdi-briefcase'
    }
  }),
  computed: {
    ...mapStores(useAuthStore)
  }
}
</script>

<style lang="scss" scoped>
.home {
  display: flex;
  flex-direction: column;
  gap: 24px;

  > h2 {
    margin-top: 16px;
  }
}

.hero {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  align-items: center;
  gap: 40px;
  padding: 48px;

  @media (max-width: 839px) {
    grid-template-columns: minmax(0, 1fr);
    padding: 24px;
  }
}

.hero-wall {
  overflow: hidden;

  @media (max-width: 839px) {
    display: none;
  }
}

.kinds {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(330px, 100%), 1fr));
  gap: 24px;
}

@media (min-width: 1145px) {
  .both {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.features {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    gap: 12px;
  }
}

.start {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 32px;
}
</style>
