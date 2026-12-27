<template>
  <div class="pdf-header">
    <img v-if="hoa?.look?.logo" :src="hoa.look.logo" :alt="hoa.name">
    <img v-else src="../../assets/img/logo_print.png" alt="Syncoop">
    <div class="pdf-header-name">
      <strong v-if="hoa">{{ hoa.name }}</strong>
      <div v-if="name && name !== hoa?.name">{{ name }}</div>
    </div>
  </div>
</template>

<script>
/** Top of the documents: the logo of the organisation, or the one of Syncoop. */
export default {
  name: 'PDFHeader',
  props: {
    hoa: { type: Object, default: undefined },
    name: { type: String, default: undefined }
  }
}
</script>
<style>
.pdf-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding-bottom: 10px;
  margin-bottom: 24px;
  border-bottom: 3px solid #1976d2;
}

.pdf-header img {
  height: 52px;
  max-width: 220px;
  object-fit: contain;
}

.pdf-header-name {
  text-align: right;
  line-height: 1.35;
}
</style>
