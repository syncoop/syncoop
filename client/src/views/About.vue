<template>
  <div class="text-page">
    <h1 class="text-headline-large">Syncoop</h1>
    <p>{{ $t('about.text') }}</p>
    <p>{{ $t('about.license') }} <router-link to="/license">{{ $t('menu.license') }}</router-link></p>
    <p>{{ $t('about.limits') }}</p>
    <h2 class="text-title-large mt-8 mb-2">{{ $t('about.name.title') }}</h2>
    <p><em>{{ $t('about.name.word') }}</em></p>
    <ol class="ml-6 mb-4">
      <li>{{ $t('about.name.faint') }}</li>
      <li>{{ $t('about.name.letters') }}</li>
      <li>
        {{ $t('about.name.saint') }}
        <img src="../assets/img/logo_print.png" alt="Syncoop" class="logo">
      </li>
    </ol>
    <p><strong>Syncoop</strong> {{ $t('about.name.cure') }}</p>
  </div>
</template>

<style scoped>
/* The logo is dark: it stays readable with the dark theme */
.logo {
  display: block;
  padding: 8px;
  margin: 8px 0;
  background: #fff;
  border-radius: 8px;
}
</style>
