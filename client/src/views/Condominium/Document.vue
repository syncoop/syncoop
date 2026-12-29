<template>
  <div>
    <h3 class="text-headline-large mb-5" v-if="documents && documents.length > 0">{{ documents[0].name }}</h3>
    <br />
    <Documents ref="documents" :documents="documents" @changed="refresh" @signing="$refs.signatures.refresh()" />
    <SignatureRequests v-if="condoStore.canAudit && !isDemo" ref="signatures" :condoid="$route.params.condoid" :docid="$route.params.docid" @changed="refresh" />
  </div>
</template>

<script>
import { profile } from '@/demo'
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import Documents from '../../components/Documents.vue'
import SignatureRequests from '@/components/SignatureRequests.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoDocument',
  data: () => ({
    isDemo: !!profile,
    documents: []
  }),
  components: {
    Documents,
    SignatureRequests
  },
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    this.refresh()
    // The minutes were just made, to be signed
    if (this.$route.query.sign) {
      this.$refs.documents.$refs.signature.open(this.$route.params.condoid, this.$route.params.docid)
    }
  },
  methods: {
    refresh () {
      CondominiumService.getDocument(this.$route.params.condoid, this.$route.params.docid).then(
        (document) => {
          this.documents = [document]
        },
        UIService.showRestError
      )
    }
  }
}
</script>
