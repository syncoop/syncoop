<template>
  <v-app id="syncoop">
    <v-main class="pdf">
      <v-container v-if="condo">
        <PDFHeader :hoa="hoa" :name="condo.name" />
        <router-view></router-view>
      </v-container>
    </v-main>
  </v-app>
</template>

<script>
import { mapStores } from 'pinia'
import PDFHeader from '@/components/pdf/PDFHeader.vue'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

/** Pages which the server prints. The number of each page is added by the server. */
export default {
  components: {
    PDFHeader
  },
  data: () => ({
    condo: undefined,
    hoa: undefined
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: async function () {
    const { condoid } = this.$route.params
    try {
      const [condo, hoa] = await Promise.all([CondominiumService.getCondo(condoid, true), CondominiumService.getCondoHOA(condoid)])
      this.condoStore.changeCondo(condo)
      Object.assign(this, { condo, hoa })
    } catch (error) {
      UIService.showRestError(error)
    }
  }
}
</script>
<style>
.pdf {
  background: white;
  color: #212121;
  font-size: 0.9rem;
}

.pdf .v-table {
  background: none;
  --v-table-row-height: 30px;
  --v-table-header-height: 32px;
}

@media print {
  .pdf > .v-container {
    padding: 0;
    max-width: none;
  }
}

.pdf-title {
  font-size: 1.9rem;
  font-weight: 600;
  line-height: 1.2;
  color: #1565c0;
}

.pdf-subtitle {
  font-size: 1.15rem;
  margin: 4px 0 18px;
}

.pdf-details {
  display: flex;
  gap: 12px;
  margin-bottom: 22px;
}

.pdf-details > div {
  flex: 1;
  padding: 10px 14px;
  background: #f3f6fa;
  border-left: 3px solid #1976d2;
}

.pdf-details span,
.pdf-label {
  display: block;
  font-size: 0.78rem;
  color: #5f6b7a;
}

.pdf-details strong {
  display: block;
}

.pdf-section {
  font-size: 1.2rem;
  font-weight: 600;
  color: #1565c0;
  margin: 26px 0 10px;
  padding-bottom: 4px;
  border-bottom: 1px solid #cfd8e3;
  break-after: avoid;
}

.pdf-table {
  width: 100%;
  border-collapse: collapse;
}

.pdf-table th {
  background: #1565c0;
  color: white;
  font-weight: 600;
  font-size: 0.85rem;
}

.pdf-table th,
.pdf-table td {
  padding: 7px 10px;
  text-align: left;
  vertical-align: top;
  border: 1px solid #cfd8e3;
  overflow-wrap: anywhere;
}

.pdf-table tbody tr:nth-child(even) {
  background: #f7f9fc;
}

.pdf-table .number {
  text-align: right;
}

.pdf-table tr,
.pdf-keep {
  break-inside: avoid;
}

.pdf-signatures {
  display: flex;
  gap: 14px;
  margin-top: 28px;
  break-inside: avoid;
}

.pdf-signatures > div {
  flex: 1;
  min-height: 120px;
  padding: 10px 12px;
  border: 1px solid #cfd8e3;
}

.pdf-signatures img,
.pdf-table img.drawn {
  display: block;
  max-width: 190px;
  max-height: 56px;
}
</style>
