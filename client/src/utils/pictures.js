import ConnectorService from '@/services/ConnectorService'

/** For the pages which show the buildings of `condoid`. */
export default {
  data: () => ({
    pictures: {}, // By building
    searchPictures: false
  }),
  methods: {
    async loadPictures () {
      try {
        const { search, pictures } = await ConnectorService.call(this.condoid, 'get', '/picture')
        this.searchPictures = search
        this.pictures = Object.fromEntries(pictures.map(picture => [picture.target, picture]))
      } catch {
        // The page is complete without them
      }
    }
  }
}
