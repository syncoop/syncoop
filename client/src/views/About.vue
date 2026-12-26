<template>
  <div class="text-page">
    <h1 class="text-headline-large">Syncoop</h1>
    <p>{{ $t('about.text') }}</p>
    <p>{{ $t('about.license') }} <router-link to="/license">{{ $t('menu.license') }}</router-link></p>
    <p>{{ $t('about.limits') }}</p>
  </div>
</template>
