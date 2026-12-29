import { addressModule } from '../localdata.js';

const categories = /école|enseignement|collège|lycée|université|crèche|gare|transport|tramway|métro|bus\b|commerce|marché|magasin|boulangerie|santé|hôpital|pharmacie|sport|bibliothèque|poste\b/i;

export default addressModule('proximite', 'Proximité · IGN', 'https://geoservices.ign.fr/', ['data.geopf.fr'],
  'Équipements proches parmi les points d’intérêt IGN.', 'Nearby amenities among IGN points of interest.',
  async ({ longitude, latitude }, read) => {
    const params = new URLSearchParams({ lon: longitude, lat: latitude, index: 'poi', limit: 50 });
    const data = await read('https://data.geopf.fr/geocodage/reverse?' + params);
    return data.features.flatMap(({ properties: item }) => {
      const category = item.category?.find(name => categories.test(name));
      if (!category || !(item.distance >= 0 && item.distance <= 2000)) return [];
      return [{ category, name: item.toponym || item.name?.[0], distance: Math.round(item.distance) }];
    }).sort((a, b) => a.distance - b.distance).slice(0, 10);
  });
