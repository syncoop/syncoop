<template>
  <div class="home">
    <div class="md-layout md-gutter md-alignment-top-center sc-banner">
      <div class="md-layout-item md-layout md-size-25 md-alignment-center-right">
        <img src="../assets/img/logo.svg" alt="Syncoop" class="" />
      </div>
      <div class="md-layout-item md-size-25">
        <div class="md-title">Syncoop</div>
        <div class="md-subhead">{{ $t('catchMsg') }}</div>
      </div>
    </div>
    <br />
    <div class="md-layout md-gutter">
      <md-toolbar>
        <h3 class="md-title">Benefits</h3>
      </md-toolbar>
      <div class="md-layout-item md-size-30 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">Free as freedom</div>
              <div class="md-subhead">BlaBla BlaBla BLaBla BlaBla BlaBla BLaBla</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">lock_open</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
      <div class="md-layout-item md-size-30 md-small-size-100">
      <md-card>
        <md-card-header>
          <md-card-header-text>
            <div class="md-title">Tools that do your work</div>
            <div class="md-subhead">BlaBla BlaBla BLaBla BlaBla BlaBla BLaBla</div>
          </md-card-header-text>
          <md-card-media md-big>
            <md-icon class="md-size-5x">night_shelter</md-icon>
          </md-card-media>
        </md-card-header>
      </md-card>
      </div>
      <div class="md-layout-item md-size-30 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">Real time transparency</div>
              <div class="md-subhead">BlaBla BlaBla BLaBla BlaBla BlaBla BLaBla</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">search</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
      <div class="md-layout-item md-size-30 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">Free as in beer</div>
              <div class="md-subhead">BlaBla BlaBla BLaBla BlaBla BlaBla BLaBla</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">money_off</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
      <div class="md-layout-item md-size-30 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">Accountance with stats</div>
              <div class="md-subhead">BlaBla BlaBla BLaBla BlaBla BlaBla BLaBla</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">show_chart</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
      <div class="md-layout-item md-size-30 md-small-size-100">
        <md-card>
          <md-card-header>
            <md-card-header-text>
              <div class="md-title">Community driven</div>
              <div class="md-subhead">BlaBla BlaBla BLaBla BlaBla BlaBla BLaBla</div>
            </md-card-header-text>
            <md-card-media md-big>
              <md-icon class="md-size-5x">people</md-icon>
            </md-card-media>
          </md-card-header>
        </md-card>
      </div>
    </div>
    <br />
    <div class="md-layout">
      <md-empty-state
        md-rounded
        md-icon="grass"
        md-label="Time to grow"
        md-description="Free your condominium, valorize your estate."
        class="md-layout-item">
        <md-button class="md-primary md-raised" href="/register">Take control</md-button>
      </md-empty-state>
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
