/** Direction of a position seen from another one, in degrees from the north. They are close to each other. */
export function getDirection([lon, lat], [lon2, lat2]) {
  return (Math.atan2((lon2 - lon) * Math.cos(lat * Math.PI / 180), lat2 - lat) * 180 / Math.PI + 360) % 360;
}
