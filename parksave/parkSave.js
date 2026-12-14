import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SAVED_SPOT = 'parksave:spot';



function distanceMeters(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) *
      Math.cos(toRad(b.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}


export function formatDistance(meters) {
  const feet = meters * 3.28084;
  if (feet < 1000) return `${Math.round(feet)} ft`;
  return `${(meters / 1609.344).toFixed(2)} mi`;
}

export function formatTime(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function useParkingSpot() {
  const [permission, setPermission] = useState('unknown');
  const [spot, setSpot] = useState(null);
  const [current_location, setCurrent_location] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const car_parked = spot !== null;


  useEffect(() => {
    (async () => {
      const { status: location_permission  } = await Location.requestForegroundPermissionsAsync();
      setPermission(location_permission === 'granted' ? 'granted' : 'denied');
      try {
        const raw_data = await AsyncStorage.getItem(SAVED_SPOT);
        if (raw_data) setSpot(JSON.parse(raw_data));
      } catch (e) {
        
      }
    })();
  }, []);


  useEffect(() => {
    if (permission !== 'granted' || !car_parked) return;

    let active_handler = null;
    let cancelled = false;

    (async () => {
      const location_handler = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          distanceInterval: 5,
          timeInterval: 2000,
        },
        (loc) => setCurrent_location(loc.coords)
      );
      if (cancelled) location_handler.remove();
      else active_handler = location_handler;
    })();

    return () => {
      cancelled = true;
      if (active_handler) active_handler.remove();
    };
  }, [permission, car_parked]);

   async function saveSpot() {
    setError('');
    setSaving(true);
    try {
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const newSpot = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        savedAt: Date.now(),
      };
      await AsyncStorage.setItem(SAVED_SPOT, JSON.stringify(newSpot));
      setSpot(newSpot);
    } catch (e) {
      setError("Couldn't get your location. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function openSettings() {
    Linking.openSettings();
  }

   function openMaps() {
    if (!spot) return;
    const url =
      'https://www.google.com/maps/dir/?api=1' +
      `&destination=${spot.latitude},${spot.longitude}` +
      '&travelmode=walking';
    Linking.openURL(url);
  }

  async function foundParkingSpot() {
    try {
      await AsyncStorage.removeItem(SAVED_SPOT);
    } catch (e) {
    }
    setSpot(null);
    setCurrent_location(null);
  }

  
  return {
    permission, 
    spot, 
    distance: car_parked && current_location ? distanceMeters(current_location, spot) : null, 
    saving,
    error,
    saveSpot,
    openSettings,
    openMaps,
    foundParkingSpot,
  };
}