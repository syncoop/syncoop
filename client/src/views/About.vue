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
    </ol>
    <p><strong>Syncoop</strong> {{ $t('about.name.cure') }}</p>
  </div>
</template>
