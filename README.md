# ParkSave

**Never lose your car again.**

ParkSave is a free mobile app that saves where you parked with one tap, walks you back to your car, and reminds you before the meter runs out. It's built for big lots and multi-level garages where every row looks the same.

CSCI 39544 Digital Product Development, Hunter College · Team 6: Inzamamul Moon, Mustafa Kurt, Nafisa Maisha, Rakhmonjon Karimov

## Try the live demo

**[mustugr-parksave.expo.app](https://mustugr-parksave.expo.app)**: opens on any phone (iPhone or Android) or laptop, with no install or account.

1. Open the link on your phone and tap **Allow** when the browser asks for your location.
2. **Flow 1, find your car:** tap **Park here** → add your level/row and a photo → walk away and tap **Walk there** for the walking route → **Found my car**.
3. **Flow 2, meter reminder:** long-press the word **Meter** → tap **2m demo** → after 1 minute a reminder appears → tap **+30 min**.

The web demo is a browser version of the app: the reminder shows while the page is open, and the map is OpenStreetMap. The phone app (this repo, run with Expo Go) sends real phone notifications and uses Apple Maps / Google Maps.

---

## The problem

More than 1 in 3 drivers regularly forget where they parked, and the search takes about 10 minutes on average (OnePoll survey of 2,000 drivers). Today people take a photo of the sign, drop a map pin or press the key fob until it beeps. ParkSave does this in one tap.

## Features

**Save your spot**
- One tap on **Park here** saves your GPS location.
- Shows where you are before you save: a nearby landmark or the street ("Near Trader Joe's · 345 E 68th St").
- A preview pin on the map, then the ParkSave pin drops onto your spot.
- Warns you when GPS is weak (for example inside a garage) so you add your level.

**Find your car**
- The map shows the walking route along the streets, plus the distance and walking time.
- **Walk there** starts in-app walking directions: the next turn at the top, the map follows you, and it reroutes if you go off course.
- **Open in Google Maps** is always there as a backup.
- **Found my car** clears the spot.

**Garage details**
- Level and row note (for example "Level 3, Row B"), shown right under the place name.
- Photo of the spot (the sign or pillar), with a full-screen view.

**Meter reminder**
- Choose 30 min, 1 h, 1.5 h or 2 h. A countdown ring shows the time left.
- A notification arrives 15 minutes before the meter ends ("Your meter ends in 15 min (at 7:42 PM)"). Tap it to see how far your car is.
- **+30 min** to extend, **Cancel** to stop. Finding your car cancels the reminder.

**Profile and menu**
- Your name and car (make, model, color, plate) are shown on the pin and the parking screen.
- Premium ($1.99/month) interest button.
- A "Coming soon" roadmap: parking history, sharing your spot, auto-save when you park, multiple cars, garage and lot maps, and reading parking signs with AI.

## Run it

You need Node.js and the **Expo Go** app on your phone (iPhone or Android).

```bash
cd parksave
npm install
npx expo start
```

Scan the QR code with the Camera app (iPhone) or with Expo Go (Android). Allow location and notifications when asked.

**Demo tip:** long-press the word **Meter** on the parking screen to show a **2-minute demo timer**. The reminder notification then arrives after 1 minute.

## Tech stack

| Part | Tool |
|---|---|
| App | Expo SDK 58 / React Native (one codebase for iPhone and Android) |
| Map | react-native-maps (Apple Maps on iPhone, Google Maps on Android, custom style) |
| Location | expo-location |
| Walking routes | OpenStreetMap routing (OSRM, foot profile), no API key |
| Reminders | expo-notifications (local notifications) |
| Photos | expo-image-picker, expo-file-system |
| Storage | AsyncStorage (on the phone) |
| Graphics | react-native-svg (logo and icons), expo-blur |
| Font | Instrument Sans |

## Project structure

```
parksave/
  App.js            Screens: map, save, parking details, walking mode
  parkSave.js       useParkingSpot(): location, saving, meter, note, photo
  route.js          Walking routes and turn-by-turn progress
  Intro.js          Opening logo animation
  Menu.js           Side menu with the coming-soon roadmap
  ProfileScreen.js  Profile, car details and Premium pages
  profile.js        useProfile(): name and car details
  Logo.js           The ParkSave "Pin P" logo
  Icons.js          The app's line icons
  SectionTitle.js   Section heading
  theme.js          Colors, fonts and corner sizes
  mapStyle.js       Map colors (Android)
  assets/           App icon and splash images
```

## Privacy

There is no account and no ParkSave server. Your parking spot, note, photo and car details stay on your phone. To draw a walking route, the app sends your location and your car's location to OpenStreetMap's public routing server.

## What's next

- Auto-save when the phone disconnects from the car's Bluetooth (A/B test on save rate)
- Parking history, multiple cars and sharing your spot (Premium)
- Lot maps for campuses and malls
- Reading parking signs with AI
- Our own map style and routing service for launch
