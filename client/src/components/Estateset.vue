<template>
  <div>
    <ValidationProvider :name="$t('estateset.type')" rules="required" v-slot="{ errors }">
      <md-field :class="{ 'md-invalid': errors[0] }">
        <label for="street">{{ $t('estateset.type') }}</label>
        <md-select name="street" id="street" v-model="estateset.type">
          <md-option value="house">{{ $t('estateset.type_house') }}</md-option>
          <md-option value="building">{{ $t('estateset.type_building') }}</md-option>
          <md-option value="parking">{{ $t('estateset.type_parking') }}</md-option>
        </md-select>
        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
      </md-field>
    </ValidationProvider>

    <Address :address="estateset.address" />
  </div>
</template>

<script>
import Address from './Address.vue'

export default {
  name: 'Estateset',
  components: {
    Address
  },
  props: ['estateset']
}
</script>
