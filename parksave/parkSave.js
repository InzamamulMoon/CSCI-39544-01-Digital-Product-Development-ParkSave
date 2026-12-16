import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SAVED_SPOT = 'parksave:spot';
const METER_CHANNEL = 'meter';
const MINUTE = 60 * 1000;

// Show the meter reminder even when the app is open (the demo keeps it open).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Remind 15 min before the end. Shorter meters (the 2-min demo) get 1 min.
function reminderLeadMs(endsAt) {
  const remaining = endsAt - Date.now();
  if (remaining > 15 * MINUTE) return 15 * MINUTE;
  if (remaining > 1 * MINUTE) return 1 * MINUTE;
  return null;
}

async function ensureNotificationPermission() {
  if (Platform.OS === 'android') {
    // Android 13+ only shows the permission prompt once a channel exists.
    await Notifications.setNotificationChannelAsync(METER_CHANNEL, {
      name: 'Meter reminders',
      // eslint-disable-next-line import/namespace -- re-exported via `export *`, which the lint rule can't follow
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function scheduleMeterReminder(endsAt) {
  const lead = reminderLeadMs(endsAt);
  if (lead === null) return null;
  const minutes = Math.round(lead / MINUTE);
  return Notifications.scheduleNotificationAsync({
    content: {
      title: 'Your meter ends soon',
      body: `Your meter ends in ${minutes} min (at ${formatTime(endsAt)}). Tap to see how far your car is.`,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(endsAt - lead),
      channelId: METER_CHANNEL,
    },
  });
}

function deletePhoto(uri) {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (e) {
    console.warn('Could not delete spot photo', e);
  }
}

async function cancelMeterReminder(notificationId) {
  if (!notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (e) {
    console.warn('Could not cancel meter reminder', e);
  }
}



export function distanceMeters(a, b) {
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


// Rounded so GPS wobble doesn't make the number flicker.
export function formatDistance(meters) {
  const feet = meters * 3.28084;
  if (feet < 30) return 'Under 30 ft'; // closer than GPS can tell
  if (feet < 300) return `${Math.round(feet / 10) * 10} ft`;
  if (feet < 1000) return `${Math.round(feet / 50) * 50} ft`;
  return `${(meters / 1609.344).toFixed(1)} mi`;
}

const MIN_MOVE_M = 8; // ignore smaller moves: that's GPS wobble, not walking
const MAX_ACCURACY_M = 50; // skip very poor readings once we have a position

// Keep the old position unless you really moved (more than the GPS margin of
// error) or the new reading is clearly more accurate.
function isRealMove(prev, next) {
  if (!prev) return true;
  const acc = next.accuracy ?? MAX_ACCURACY_M;
  if (acc > MAX_ACCURACY_M) return false;
  const prevAcc = prev.accuracy ?? MAX_ACCURACY_M;
  if (acc < prevAcc - 10) return true;
  return distanceMeters(prev, next) > Math.max(MIN_MOVE_M, acc);
}

// A nearby place name ("Trader Joe's") when the lookup returns one that isn't
// just the street address again, or null.
function landmarkOf(a, street) {
  const name = a?.name?.trim();
  if (!name || name === street || /^\d/.test(name) || name === a.street) return null;
  return name;
}

// "345 E 68th St" from a reverse-geocoded address, or null.
function streetLine(a) {
  if (!a) return null;
  if (a.street) return a.streetNumber ? `${a.streetNumber} ${a.street}` : a.street;
  return a.name || null;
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
  const [meterMessage, setMeterMessage] = useState('');
  const [photoMessage, setPhotoMessage] = useState('');
  // Where you are right now, for the save screen and the preview pin:
  // { latitude, longitude, address, landmark, city, accuracy }.
  const [here, setHere] = useState(null);

  const car_parked = spot !== null;


  useEffect(() => {
    (async () => {
      const { status: location_permission  } = await Location.requestForegroundPermissionsAsync();
      setPermission(location_permission === 'granted' ? 'granted' : 'denied');
      try {
        const raw_data = await AsyncStorage.getItem(SAVED_SPOT);
        if (raw_data) setSpot(JSON.parse(raw_data));
      } catch (e) {
        console.warn('Could not load saved spot', e);
      }
    })();
  }, []);


  // Before saving: look up where you are once (street + GPS accuracy) for the
  // save screen. Address lookups are rate-limited, so only once per visit.
  useEffect(() => {
    if (permission !== 'granted' || car_parked) return;
    let cancelled = false;
    (async () => {
      try {
        const { coords } = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        if (cancelled) return;
        let address = null;
        let landmark = null;
        let city = null;
        try {
          const [a] = await Location.reverseGeocodeAsync(coords);
          address = streetLine(a);
          landmark = landmarkOf(a, address);
          city = a?.city || a?.district || null;
        } catch (e) {
          console.warn('Could not look up the address', e);
        }
        if (!cancelled) {
          setHere({
            latitude: coords.latitude,
            longitude: coords.longitude,
            address,
            landmark,
            city,
            accuracy: coords.accuracy ?? null,
          });
        }
      } catch (e) {
        console.warn('Could not get current location', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [permission, car_parked]);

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
        (loc) => setCurrent_location((prev) => (isRealMove(prev, loc.coords) ? loc.coords : prev))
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
      // Reuse the street/landmark we already looked up for the save screen
      // if it's for (about) the same place, so the saved screen can say
      // where the car is. Otherwise look it up once more.
      let place = null;
      if (here?.address && distanceMeters(here, coords) < 75) {
        place = { address: here.address, landmark: here.landmark };
      } else {
        try {
          const [a] = await Location.reverseGeocodeAsync(coords);
          const address = streetLine(a);
          if (address) place = { address, landmark: landmarkOf(a, address) };
        } catch (lookupError) {
          console.warn('Could not look up the address', lookupError);
        }
      }
      const newSpot = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy ?? null,
        savedAt: Date.now(),
        place,
      };
      await AsyncStorage.setItem(SAVED_SPOT, JSON.stringify(newSpot));
      setSpot(newSpot);
    } catch {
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

  // Merge into the latest spot (not a stale copy) so a note save and a photo
  // or meter change that finish close together don't overwrite each other.
  function updateSpot(changes) {
    setSpot((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...changes };
      AsyncStorage.setItem(SAVED_SPOT, JSON.stringify(next)).catch((e) =>
        console.warn('Could not save spot', e)
      );
      return next;
    });
  }

  // Start the meter, or move its end time, and (re)schedule the reminder.
  async function startMeter(endsAt) {
    if (!spot) return;
    setMeterMessage('');
    await cancelMeterReminder(spot.notificationId);
    let notificationId = null;
    try {
      if (await ensureNotificationPermission()) {
        notificationId = await scheduleMeterReminder(endsAt);
      } else {
        setMeterMessage('Notifications are off, so you will only see the countdown.');
      }
    } catch (e) {
      console.warn('Could not schedule meter reminder', e);
      setMeterMessage("Couldn't set the reminder. The countdown still works.");
    }
    await updateSpot({ meterEndsAt: endsAt, meterSetAt: Date.now(), notificationId });
  }

  function setMeter(minutes) {
    return startMeter(Date.now() + minutes * MINUTE);
  }

  function addMeterTime(minutes = 30) {
    if (!spot?.meterEndsAt) return setMeter(minutes);
    const from = Math.max(spot.meterEndsAt, Date.now());
    return startMeter(from + minutes * MINUTE);
  }

  async function clearMeter() {
    if (!spot) return;
    await cancelMeterReminder(spot.notificationId);
    setMeterMessage('');
    await updateSpot({ meterEndsAt: null, meterSetAt: null, notificationId: null });
  }

  function setNote(note) {
    if (!spot) return;
    return updateSpot({ note: note.trim() });
  }

  async function takePhoto() {
    if (!spot) return;
    setPhotoMessage('');
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setPhotoMessage('Camera access is off. You can still add a level/row note.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.6,
      });
      if (result.canceled) return;
      // The camera saves to the cache, which the phone can clear. Keep a copy.
      // A new name each time so the thumbnail never shows an old photo.
      const saved = new File(Paths.document, `spot-${Date.now()}.jpg`);
      await new File(result.assets[0].uri).copy(saved);
      deletePhoto(spot.photoUri);
      await updateSpot({ photoUri: saved.uri });
    } catch (e) {
      console.warn('Could not take spot photo', e);
      setPhotoMessage("Couldn't take the photo. Try again.");
    }
  }

  async function foundParkingSpot() {
    await cancelMeterReminder(spot?.notificationId);
    deletePhoto(spot?.photoUri);
    try {
      await AsyncStorage.removeItem(SAVED_SPOT);
    } catch (e) {
      console.warn('Could not clear saved spot', e);
    }
    setMeterMessage('');
    setPhotoMessage('');
    setSpot(null);
    setCurrent_location(null);
  }

  
  return {
    permission, 
    spot, 
    currentLocation: current_location,
    here,
    distance: car_parked && current_location ? distanceMeters(current_location, spot) : null, 
    saving,
    error,
    saveSpot,
    openSettings,
    openMaps,
    foundParkingSpot,
    meterMessage,
    setMeter,
    addMeterTime,
    clearMeter,
    setNote,
    takePhoto,
    photoMessage,
  };
}