import js from '@eslint/js'
import globals from 'globals'
import vue from 'eslint-plugin-vue'

export default [
  { ignores: ['dist/**'] },
  js.configs.recommended,
  ...vue.configs['flat/essential'],
  {
    languageOptions: {
      globals: globals.browser
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none' }],
      'vue/no-reserved-component-names': ['error', { htmlElementCaseSensitive: true }],
      'vue/multi-word-component-names': 'off',
      // Vuetify components are imported by vite-plugin-vuetify
      'vue/no-undef-components': ['error', { ignorePatterns: ['v-.+', 'router-.+', 'DateField'] }],
      // Data table columns are named like `item.v-date`
      'vue/valid-v-slot': ['error', { allowModifiers: true }],
      // The form components edit the object given by their parent view
      'vue/no-mutating-props': ['error', { shallowOnly: true }]
    }
  }
]
