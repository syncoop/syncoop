<template>
  <div>
    <ValidationProvider :name="$t('estate.num')" rules="required" v-slot="{ errors }">
      <md-field :class="{ 'md-invalid': errors[0] }">
        <label for="num">{{ $t('estate.num') }}</label>
        <md-input type="number" name="num" id="num" min="1" v-model="estate.num" />
        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
      </md-field>
    </ValidationProvider>
    <ValidationProvider :name="$t('estate.type')" rules="required" v-slot="{ errors }">
      <md-field :class="{ 'md-invalid': errors[0] }">
        <label for="type">{{ $t('estate.type') }}</label>
        <md-select name="type" id="type" v-model="estate.type">
          <md-option value="appartment">{{ $t('estate.type_appartment') }}</md-option>
          <md-option value="cellar">{{ $t('estate.type_cellar') }}</md-option>
          <md-option value="parking_space">{{ $t('estate.type_parking_space') }}</md-option>
          <md-option value="attic">{{ $t('estate.type_attic') }}</md-option>
          <md-option value="garden">{{ $t('estate.type_garden') }}</md-option>
        </md-select>
        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
      </md-field>
    </ValidationProvider>
    <ValidationProvider :name="$t('estate.surface')" rules="required" v-slot="{ errors }">
      <md-field :class="{ 'md-invalid': errors[0] }">
        <label for="area">{{ $t('estate.area') }}</label>
        <md-input type="number" name="area" id="area" min="0" v-model="estate.area" />
        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
      </md-field>
    </ValidationProvider>
    <ValidationProvider :name="$t('estate.fraction')" rules="required" v-slot="{ errors }">
      <md-field :class="{ 'md-invalid': errors[0] }">
        <label for="fraction">{{ $t('estate.fraction') }}</label>
        <md-input type="number" name="fraction" id="fraction" min="0" v-model="estate.fraction" />
        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
      </md-field>
    </ValidationProvider>
    <EstatesetSelection :condoid="condoid" :estate="estate" />
  </div>
</template>

<script>
import EstatesetSelection from './EstatesetSelection.vue'

export default {
  name: 'Estate',
  props: ['condoid', 'estate'],
  components: {
    EstatesetSelection
  }
}
</script>
