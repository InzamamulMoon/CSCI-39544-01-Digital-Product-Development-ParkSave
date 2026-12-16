import { Platform } from 'react-native';

// Matches the pitch deck: dark forest green, lime highlight, warm cream.
export const COLORS = {
  page: '#F2F0E8', // warm cream behind everything (deck background)
  brand: '#1F3D34', // forest green: brand, primary buttons, pins
  brandPressed: '#2C5245',
  text: '#1B2A24',
  text2: '#5B665F', // secondary text (5:1 on tiles)
  onBrand: '#FFFFFF',
  onBrand2: '#B7C8BD', // secondary text on forest green
  surface: '#FFFFFF', // sheet
  tile: '#EFF1EA', // list and card backgrounds (deck's sage boxes)
  tilePressed: '#E2E6DA',
  border: '#D6DACE',
  accent: '#2F6B4F', // icons, small actions, route (readable on white)
  lime: '#D9E97A', // highlight, like the deck's lime bars (never for text on white)
  limeSoft: '#EEF5C6', // light lime chip/badge background
  onLime: '#1F3D34',
  warning: '#B45309', // meter under 15 min (readable on white)
  warningSoft: '#FDF0DC',
  danger: '#DC2626', // meter expired, errors
};

// Corner radius scale. Inner corners follow outer ones (outer radius minus
// padding), so things nest cleanly instead of every box being equally round.
export const RADIUS = {
  sheet: 28, // bottom sheet, side menu
  float: 20, // floating banner over the map
  card: 12, // lists and cards inside a sheet (28 - 16 padding), big buttons
  input: 10,
  chip: 8,
  tag: 6, // "Soon" badges
};

export const FONT = {
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
};

// Top of the header. The intro flies its logo here.
export const TOP = Platform.OS === 'ios' ? 60 : 44;

// Header geometry, shared by App.js and the intro's landing spot.
export const HEADER = {
  height: 48,
  side: 16,
  logo: 48, // the logo tile, same height as the header buttons
  logoInset: 0, // no pill around it any more
};
