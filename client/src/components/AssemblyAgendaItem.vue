<template>
<div class="card-expansion">
  <md-card>
    <md-card-header>
      <div class="md-title">{{ section }} {{ agendaitem.label }}</div>
      <div class="md-subhead">{{ $t('meeting.assembly.majority_' + agendaitem.majority) }}</div>
    </md-card-header>

    <md-card-expand>
      <md-card-actions md-alignment="space-between">
        <div>
          <md-button v-if="meetingstate === 'open'" class="md-primary" :disabled="sending">
            <md-icon>how_to_vote</md-icon>
            {{ $t('meeting.assembly.vote') }}
          </md-button>
          <md-button v-if="(meetingstate === 'draft' || meetingstate === 'published' || meetingstate === 'open') && canEdit" @click="showMotionDialog = true" :disabled="sending">
            <md-icon>text_snippet</md-icon>
            {{ $t('meeting.assembly.addmention') }}
          </md-button>
          <md-button v-if="meetingstate === 'draft' && canEdit" @click="showEditDialog = true" :disabled="sending">
            <md-icon>edit</md-icon>
            {{ $t('form.edit') }}
          </md-button>

          <md-dialog-prompt
            :md-active.sync="showMotionDialog"
            v-model="agendaitem.mention"
            :md-title="$t('meeting.assembly.mention')"
            md-input-maxlength="2096"
            :md-input-placeholder="$t('meeting.assembly.addmention')"
            :md-confirm-text="$t('form.done')" />

          <md-dialog :md-active.sync="showEditDialog">
            <md-dialog-title>{{ $t('form.edit') }}</md-dialog-title>
            <md-tabs md-dynamic-height>
              <md-tab :md-label="$t('form.general')">
                <md-card class="md-size-100">
                  <md-card-header>
                    <div class="md-title">{{ $t('meeting.assembly.agenda_item') }}</div>
                  </md-card-header>
                  <md-card-content>
                    <ValidationProvider :name="$t('meeting.assembly.label')" rules="required" v-slot="{ errors }">
                      <md-field :class="{ 'md-invalid': errors[0] }">
                        <label for="label">{{ $t('meeting.assembly.label') }}</label>
                        <md-input name="label" id="label" v-model="agendaitem.label" :disabled="sending" />
                        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                      </md-field>
                    </ValidationProvider>
                    <ValidationProvider :name="$t('meeting.assembly.majority')" rules="required" v-slot="{ errors }">
                      <md-field :class="{ 'md-invalid': errors[0] }">
                        <label for="majority">{{ $t('meeting.assembly.majority') }}</label>
                        <md-select name="majority" id="majority" v-model="agendaitem.majority">
                          <md-option value="none">{{ $t('meeting.assembly.majority_none') }}</md-option>
                          <md-option value="simple">{{ $t('meeting.assembly.majority_simple') }}</md-option>
                          <md-option value="absolute">{{ $t('meeting.assembly.majority_absolute') }}</md-option>
                        </md-select>
                        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                      </md-field>
                    </ValidationProvider>
                    <ValidationProvider :name="$t('meeting.assembly.description')" rules="required" v-slot="{ errors }">
                      <md-field :class="{ 'md-invalid': errors[0] }">
                        <label for="description">{{ $t('meeting.assembly.description') }}</label>
                        <md-textarea name="description" id="description" v-model="agendaitem.description" :disabled="sending" />
                        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                      </md-field>
                    </ValidationProvider>
                  </md-card-content>
                </md-card>
              </md-tab>
            </md-tabs>
            <md-dialog-actions>
              <md-button class="md-primary" @click="showEditDialog = false">{{ $t('form.update.button') }}</md-button>
            </md-dialog-actions>
          </md-dialog>
        </div>

        <md-card-expand-trigger>
          <md-button class="md-icon-button">
            <md-icon>keyboard_arrow_down</md-icon>
          </md-button>
        </md-card-expand-trigger>
      </md-card-actions>

      <md-card-expand-content>
        <md-card-content>
          <div>{{ agendaitem.description }}</div>
          <div class="md-subhead">{{ agendaitem.mention }}</div>
        </md-card-content>
      </md-card-expand-content>
    </md-card-expand>
  </md-card>
</div>
</template>
<script>
export default {
  props: ['section', 'agendaitem', 'meetingstate', 'canEdit'],
  data: () => ({
    showEditDialog: false,
    showMotionDialog: false
  })
}
</script>
