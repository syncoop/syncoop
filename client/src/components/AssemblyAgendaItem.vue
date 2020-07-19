<template>
<div class="card-expansion">
  <md-card>
    <md-card-header>
      <div class="md-title">{{ section }} {{ agendaitem.label }}</div>
      <div class="md-subhead">{{ $t('meeting.assembly.' + agendaitem.majority) }}</div>
    </md-card-header>

    <md-card-expand>
      <md-card-actions md-alignment="space-between">
        <div>
          <md-button>Action</md-button>
          <md-button>Action</md-button>
        </div>

        <md-card-expand-trigger>
          <md-button class="md-icon-button">
            <md-icon>keyboard_arrow_down</md-icon>
          </md-button>
        </md-card-expand-trigger>
      </md-card-actions>

      <md-card-expand-content>
        <md-card-content>
          {{ agendaitem.description }}
        </md-card-content>
      </md-card-expand-content>
    </md-card-expand>
  </md-card>
</div>
</template>
<script>
export default {
  props: ['section', 'agendaitem']
}
</script>
