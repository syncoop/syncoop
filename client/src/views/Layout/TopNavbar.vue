<template>
  <div class="d-flex align-center flex-shrink-0">
    <v-btn @click="$router.push('/')" variant="text" class="d-none d-sm-inline-flex">
      {{ $t('menu.home') }}
    </v-btn>

    <v-btn v-if="catalog?.enabled" to="/tarifs" variant="text" class="px-2">
      {{ $t('plan.pricing') }}
    </v-btn>

    <v-btn @click="$router.push('/login')" variant="text" class="px-2">
      {{ $t('menu.login') }}
    </v-btn>

    <v-btn @click="$router.push('/register')" variant="text" class="px-2">
      {{ $t('menu.register') }}
    </v-btn>

    <LocalChanger />
  </div>
</template>

<script setup>
import LocalChanger from '@/components/LocalChanger.vue'
import { usePricing } from '@/services/pricing'

const { catalog } = usePricing()
</script>
