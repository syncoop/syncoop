<template>
  <div class="text-center py-12">
    <h1 class="text-headline-large mb-4">{{ $t('notfound.title') }}</h1>
    <p class="mb-8">{{ $t('notfound.text') }}</p>
    <v-btn color="primary" to="/home">{{ $t('notfound.back') }}</v-btn>
  </div>
</template>
