import Svg, { Circle, Path } from 'react-native-svg';
import { COLORS } from './theme';

// Our own line icons on a 24×24 grid, one style everywhere (no icon libraries
// mixed in). Use only the three sizes below; the stroke is adjusted so every
// icon draws a 1.75 px line whatever its size.
export const ICON_SIZE = { sm: 16, md: 20, lg: 24 };
const LINE_PX = 1.75;

const ICONS = {
  arrow: <Path d="M5 12h14M13 6l6 6-6 6" />,
  navigate: <Path d="M3 11l18-8-8 18-2-8-8-2z" />,
  menu: <Path d="M4 7h16M4 12h16M4 17h16" />,
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  chevron: <Path d="M9 6l6 6-6 6" />,
  pin: (
    <>
      <Path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
      <Circle cx="12" cy="10" r="2.5" />
    </>
  ),
  camera: (
    <>
      <Path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <Circle cx="12" cy="13" r="3.5" />
    </>
  ),
  // Meter timer (stopwatch).
  timer: (
    <>
      <Circle cx="12" cy="14" r="7.5" />
      <Path d="M12 14v-3.5M10 2.5h4M12 2.5v4M18.5 6.5L20 5" />
    </>
  ),
  // Garage levels (stacked floors), for the level & row note.
  layers: (
    <>
      <Path d="M12 3l9 4.5-9 4.5-9-4.5z" />
      <Path d="M3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5" />
    </>
  ),
  check: <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  user: (
    <>
      <Circle cx="12" cy="8" r="4" />
      <Path d="M4 20a8 8 0 0 1 16 0" />
    </>
  ),
  car: (
    <>
      <Path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11" />
      <Path d="M3 11h18v6H3z" />
      <Path d="M5 17v2M19 17v2M7 14h.01M17 14h.01" />
    </>
  ),
  history: (
    <>
      <Path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <Path d="M3 3v5h5M12 7v5l3 2" />
    </>
  ),
  star: <Path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />,
  share: (
    <>
      <Circle cx="18" cy="5" r="2.5" />
      <Circle cx="6" cy="12" r="2.5" />
      <Circle cx="18" cy="19" r="2.5" />
      <Path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
    </>
  ),
  zap: <Path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  map: <Path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />,
  scan: (
    <Path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 12h8" />
  ),
  bell: <Path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" />,
  help: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01" />
    </>
  ),
};

// weight: line thickness in px (default 1.75); e.g. 2 for an arrow inside a badge.
export default function Icon({ name, size = ICON_SIZE.md, color = COLORS.text, weight = LINE_PX }) {
  // The SVG scales with size, so convert the px line into 24-grid units.
  const strokeWidth = (weight * 24) / size;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name]}
    </Svg>
  );
}
