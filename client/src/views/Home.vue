<template>
  <div class="home">
    <v-sheet rounded="lg" class="hero">
      <div>
        <h1 class="text-headline-large font-weight-bold">{{ $t('home.title') }}</h1>
        <p class="text-title-large font-weight-regular my-5">{{ $t('home.catchMsg') }}</p>
        <div class="d-flex flex-wrap ga-3">
          <v-btn v-if="authStore.status.loggedIn" color="primary" size="large" to="/user/dashboard">{{ $t('home.dashboard_button') }}</v-btn>
          <template v-else>
            <v-btn v-if="$i18n.locale.startsWith('fr')" color="primary" variant="tonal" size="large" href="/fr/">{{ $t('home.explore') }}</v-btn>
            <v-btn color="primary" size="large" to="/register">{{ $t('home.action_button') }}</v-btn>
            <v-btn color="primary" size="large" variant="outlined" to="/login">{{ $t('home.login_button') }}</v-btn>
          </template>
        </div>
      </div>
      <div class="hero-wall" aria-hidden="true">
        <div v-for="row in 6" :key="row" class="brickrow">
          <div v-for="brick in 6" :key="brick" class="brick" :class="{ broken: broken.includes(row + '-' + brick), blinking: blinking === row + '-' + brick }" @click="breakBrick(row + '-' + brick)"></div>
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
    <p class="text-medium-emphasis">{{ $t('home.optional') }} <router-link v-if="catalog?.enabled" to="/tarifs">{{ $t('plan.pricing') }}</router-link></p>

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

    <v-dialog v-model="playing" fullscreen @after-leave="rebuild">
      <WallGame @close="playing = false" />
    </v-dialog>
  </div>
</template>

<script>
import { defineAsyncComponent } from 'vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { usePricing } from '@/services/pricing'

const BROKEN = 5 // Bricks before the hidden game
const BLINK_DELAY = 15000 // After the opening of the page, or the last broken brick

export default {
  name: 'Home',
  setup: usePricing,
  components: {
    WallGame: defineAsyncComponent(() => import('@/components/WallGame.vue'))
  },
  data: () => ({
    broken: [],
    blinking: undefined, // Until a brick is broken
    playing: false,
    kinds: { condo: 'mdi-home-city', sci: 'mdi-domain', owner: 'mdi-sofa', agent: 'mdi-account-tie-outline', agency: 'mdi-briefcase-outline' },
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
  },
  mounted: function () {
    this.waitBlink()
  },
  beforeUnmount: function () {
    clearTimeout(this.timer)
    clearTimeout(this.blink)
  },
  methods: {
    rebuild () {
      this.broken = []
      this.waitBlink()
    },
    waitBlink () {
      clearTimeout(this.blink)
      this.blink = setTimeout(() => {
        if (!this.playing) {
          const bricks = Array.from({ length: 36 }, (_, index) => (Math.floor(index / 6) + 1) + '-' + (index % 6 + 1)).filter(brick => !this.broken.includes(brick))
          this.blinking = bricks[Math.floor(Math.random() * bricks.length)]
        }
      }, BLINK_DELAY)
    },
    breakBrick (brick) {
      if (this.broken.includes(brick)) {
        return
      }
      this.broken.push(brick)
      this.blinking = undefined
      this.waitBlink()
      if (this.broken.length === BROKEN) {
        // The last one has the time to fall
        this.timer = setTimeout(() => { this.playing = true }, 700)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.home {
  container-type: inline-size;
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

.brick {
  position: relative;
  user-select: none;
}

.broken {
  z-index: 1; // Its pieces fall in front of the others
  background: none;
  box-shadow: none;

  // Its two pieces
  &::before,
  &::after {
    position: absolute;
    inset: 0;
    content: '';
    background: #448aff;
    border-radius: 2px;
    box-shadow: 0 0 19px 1px #005bf5 inset;
    animation: fall 0.7s ease-in forwards;
  }

  &::before {
    --turn: -50deg;
    --side: -14px;

    clip-path: polygon(0 0, 55% 0, 42% 35%, 58% 60%, 46% 100%, 0 100%);
  }

  &::after {
    --turn: 65deg;
    --side: 14px;

    clip-path: polygon(55% 0, 100% 0, 100% 100%, 46% 100%, 58% 60%, 42% 35%);
  }
}

.blinking {
  cursor: pointer;
  animation: blink 3s ease-in-out infinite;
}

@keyframes blink {
  50% {
    opacity: 0.35;
  }
}

@keyframes fall {
  15% {
    transform: translate(calc(var(--side) / 4), -4px);
  }

  100% {
    opacity: 0;
    transform: translate(var(--side), 140px) rotate(var(--turn));
  }
}

@media (prefers-reduced-motion: reduce) {
  .blinking {
    opacity: 0.6;
    animation: none;
  }

  .broken::before,
  .broken::after {
    animation: none;
    opacity: 0;
  }
}

.kinds {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;

  .v-card-title {
    white-space: normal;
    overflow-wrap: anywhere;
  }
}

@container (width >= 684px) {
  .kinds {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .kinds > :nth-child(3) {
    grid-column: span 2;
  }
}

@container (width >= 1038px) {
  .kinds {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .kinds > * {
    grid-column: span 2;
  }

  .kinds > :nth-last-child(-n + 2) {
    grid-column: span 3;
  }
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
