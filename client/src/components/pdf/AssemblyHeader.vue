<template>
  <div>
    <h1 class="pdf-title">{{ title }}</h1>
    <p class="pdf-subtitle">{{ assembly.label }}</p>
    <div class="pdf-details">
      <div>
        <span>{{ $t('meeting.assembly.' + assembly.type) }}</span>
        <strong>{{ $moment(assembly.date) }}</strong>
        <div v-if="assembly.place">{{ assembly.place }}</div>
      </div>
      <div>
        <span>{{ $t('hoa.title') }}</span>
        <strong>{{ hoa.name }}</strong>
        <div v-if="hoa.address">{{ hoa.address.street }}<br />{{ hoa.address.postalcode }} {{ hoa.address.city }}</div>
      </div>
      <slot></slot>
    </div>
  </div>
</template>

<script>
/** Title and details of the documents of an assembly. */
export default {
  name: 'AssemblyHeader',
  props: {
    assembly: { type: Object, required: true },
    hoa: { type: Object, required: true },
    title: { type: String, required: true }
  }
}
</script>
