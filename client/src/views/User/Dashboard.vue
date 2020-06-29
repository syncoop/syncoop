<template>
  <div class="md-layout-item md-size-60">
    <h1>{{ $t('user.title') }} {{ $t('menu.dashboard') }}</h1>

    <div>
        <hoas />
    </div>

    <div>
      <h2>{{ $t('user.account') }}</h2>
      <div class="md-layout">
        <md-card class="md-layout-item md-size-33 md-small-size-66">
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">{{ $t('user.profile.title') }}</div>
              <div class="md-subhead">{{ $t('user.profile.description') }}</div>
            </md-card-header-text>
            <md-card-media>
              <md-icon class="md-size-5x">person</md-icon>
            </md-card-media>
          </md-card-header>
          <md-card-actions>
            <md-button @click="$router.push('/user/profile')">{{ $t('form.edit') }}</md-button>
          </md-card-actions>
        </md-card>

        <md-card class="md-layout-item md-size-33 md-small-size-66">
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">{{ $t('user.security.title') }}</div>
              <div class="md-subhead">{{ $t('user.security.description') }}</div>
            </md-card-header-text>
            <md-card-media>
              <md-icon class="md-size-5x">security</md-icon>
            </md-card-media>
          </md-card-header>
          <md-card-actions>
            <md-button @click="$router.push('/user/security')">{{ $t('form.setup') }}</md-button>
          </md-card-actions>
        </md-card>
      </div>
    </div>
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
