<template>
  <div class="home">
    <div class="md-layout md-gutter md-alignment-center-center sc-banner">
      <div class="md-layout-item md-size-40">
        <div class="md-display-1">Syncoop</div>
        <br />
        <div class="md-headline">{{ $t('home.catchMsg') }}</div>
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
      </div>
      <div class="md-layout-item md-layout md-size-25 md-alignment-center-right">
        <md-empty-state
          md-rounded
          md-icon="grass"
          :md-label="$t('home.action_title')"
          :md-description="$t('home.action_text')"
          class="md-layout-item">
          <md-button class="md-primary md-raised" href="/register">{{ $t('home.action_button') }}</md-button>
        </md-empty-state>
      </div>
    </div>
    <br />
    <div class="md-layout md-gutter">
      <md-toolbar>
        <h3 class="md-title">Benefits</h3>
      </md-toolbar>
      <div class="md-layout-item md-size-33 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">{{ $t('home.freedom_title') }}</div>
              <div class="md-subhead">{{ $t('home.freedom_text') }}</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">lock_open</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
      <div class="md-layout-item md-size-33 md-small-size-100">
      <md-card>
        <md-card-header>
          <md-card-header-text>
            <div class="md-title">{{ $t('home.tools_title') }}</div>
            <div class="md-subhead">{{ $t('home.tools_text') }}</div>
          </md-card-header-text>
          <md-card-media md-big>
            <md-icon class="md-size-5x">night_shelter</md-icon>
          </md-card-media>
        </md-card-header>
      </md-card>
      </div>
      <div class="md-layout-item md-size-33 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">{{ $t('home.transparency_title') }}</div>
              <div class="md-subhead">{{ $t('home.transparency_text') }}</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">search</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
      <div class="md-layout-item md-size-33 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">{{ $t('home.freebeer_title') }}</div>
              <div class="md-subhead">{{ $t('home.freebeer_text') }}</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">money_off</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
      <div class="md-layout-item md-size-33 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">{{ $t('home.accounting_title') }}</div>
              <div class="md-subhead">{{ $t('home.accounting_text') }}</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">show_chart</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
      <div class="md-layout-item md-size-33 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">{{ $t('home.community_title') }}</div>
              <div class="md-subhead">{{ $t('home.community_text') }}</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">people</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
      <div class="md-layout-item md-size-33 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">{{ $t('home.pro_title') }}</div>
              <div class="md-subhead">{{ $t('home.pro_text') }}</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">work</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
    </div>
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
