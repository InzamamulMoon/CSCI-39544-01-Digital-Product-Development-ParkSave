import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PROFILE = 'parksave:profile';

// { name, car: { make, model, color, plate }, premiumTaps }
const EMPTY = { name: '', car: { make: '', model: '', color: '', plate: '' }, premiumTaps: 0 };

export function useProfile() {
  const [profile, setProfile] = useState(EMPTY);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(PROFILE);
        if (raw) {
          const saved = JSON.parse(raw);
          setProfile({ ...EMPTY, ...saved, car: { ...EMPTY.car, ...saved.car } });
        }
      } catch (e) {
        console.warn('Could not load profile', e);
      }
    })();
  }, []);

  function update(changes) {
    setProfile((prev) => {
      const next = { ...prev, ...changes, car: { ...prev.car, ...changes.car } };
      AsyncStorage.setItem(PROFILE, JSON.stringify(next)).catch((e) =>
        console.warn('Could not save profile', e)
      );
      return next;
    });
  }

  // Premium "fake door": count taps on the upgrade button (goal: 5% of users).
  function tapPremium() {
    setProfile((prev) => {
      const next = { ...prev, premiumTaps: (prev.premiumTaps ?? 0) + 1 };
      AsyncStorage.setItem(PROFILE, JSON.stringify(next)).catch((e) =>
        console.warn('Could not save profile', e)
      );
      return next;
    });
  }

  return { profile, updateProfile: update, tapPremium };
}

// "Silver Honda Civic", or '' when no car details are saved.
export function describeCar(car) {
  if (!car) return '';
  return [car.color, car.make, car.model].filter(Boolean).join(' ').trim();
}

export function initials(name) {
  return (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}
