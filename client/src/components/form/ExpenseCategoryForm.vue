<template>
  <div>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('expense.category.title') }}</v-card-title>

          <v-card-text>
            <validation-provider :name="$t('expense.category.code')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="expense.code" :disabled="sending" :label="$t('expense.category.code')"
              :error-messages="errors" required></v-text-field>
            </validation-provider>
            <TranslatableFieldForm field="expense.label" />
          </v-card-text>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="!update" text>{{ $t('form.create') }}</v-btn>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="update" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <div v-if="update">
      <GenericDeleteButton @delete="onDelete" />
    </div>
  </div>
</template>
<script>
import TranslatableFieldForm from './TranslatableFieldForm.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'

export default {
  props: ['expense'],
  components: {
    TranslatableFieldForm,
    GenericDeleteButton
  }
}
</script>
