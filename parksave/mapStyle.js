// ParkSave map style for Google Maps (Android): warm cream and sage (matches the deck), quiet labels,
// no shops/restaurants/transit, so the car pin and the route stand out.
// iPhone uses Apple Maps, which can't be recolored; it gets the "muted" map
// with only parking shown instead (see SpotMap in App.js).
export const MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#F2F0E8' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#5B665F' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#F7F6F0' }] },

  { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#1F3D34' }] },

  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#E6E4DA' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#F2F0E8' }] },

  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#DCE6C9' }] },

  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#6B7369' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#DAD8CC' }] },
  { featureType: 'road.highway', elementType: 'labels', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'road.local', elementType: 'labels.text.fill', stylers: [{ color: '#8A9188' }] },

  { featureType: 'transit', stylers: [{ visibility: 'off' }] },

  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#C8DCD6' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#5B665F' }] },
];
