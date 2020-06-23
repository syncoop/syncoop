<template>
  <div>
    <ValidationProvider :name="$t('address.street')" rules="required" v-slot="{ errors }">
      <md-field :class="{ 'md-invalid': errors[0] }">
        <label for="street">{{ $t('address.street') }}</label>
        <md-input name="street" id="street" v-model="address.street" />
        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
      </md-field>
    </ValidationProvider>

    <div class="md-layout md-gutter">
      <div class="md-layout-item md-small-size-100">
        <ValidationProvider :name="$t('address.city')" rules="required" v-slot="{ errors }">
          <md-field :class="{ 'md-invalid': errors[0] }">
            <label for="city">{{ $t('address.city') }}</label>
            <md-input name="city" id="city" v-model="address.city" />
            <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
          </md-field>
        </ValidationProvider>
      </div>
      <div class="md-layout-item md-small-size-100">
        <ValidationProvider :name="$t('address.postalcode')" rules="required" v-slot="{ errors }">
          <md-field :class="{ 'md-invalid': errors[0] }">
            <label for="postalcode">{{ $t('address.postalcode') }}</label>
            <md-input name="postalcode" id="postalcode" v-model="address.postalcode" />
            <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
          </md-field>
        </ValidationProvider>
      </div>
    </div>

    <div class="md-layout md-gutter">
      <div class="md-layout-item md-small-size-100">
        <ValidationProvider :name="$t('address.state')" rules="" v-slot="{ errors }">
          <md-field :class="{ 'md-invalid': errors[0] }">
            <label for="state">{{ $t('address.state') }}</label>
            <md-input name="state" id="state" v-model="address.state" />
            <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
          </md-field>
        </ValidationProvider>
      </div>

      <div class="md-layout-item md-small-size-100">
        <ValidationProvider :name="$t('address.country')" rules="required" v-slot="{ errors }">
          <md-field :class="{ 'md-invalid': errors[0] }">
            <label for="country">{{ $t('address.country') }}</label>
            <md-input name="country" id="country" v-model="address.country" />
            <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
          </md-field>
        </ValidationProvider>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  name: 'Address',
  props: ['address']
}
</script>
