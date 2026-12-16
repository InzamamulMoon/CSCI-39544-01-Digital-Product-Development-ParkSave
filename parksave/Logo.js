import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { COLORS } from './theme';

// "Pin P": the P's stem ends in a map-pin point, and the hole in the P is the
// pin's hole. Drawn on a 100×100 grid; the glyph is nudged up/left so it sits
// optically centered in the tile.
export const LOGO_GLYPH = 'M30 22 H52 A21 21 0 0 1 52 64 H45 V77 L37.5 88 L30 77 Z';
export const LOGO_RADIUS = 0.24; // tile corner radius, as a fraction of its size

export default function Logo({ size = 36, bg = COLORS.brand, fg = '#FFFFFF', tile = true }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {tile ? <Rect width="100" height="100" rx={100 * LOGO_RADIUS} fill={bg} /> : null}
      <G transform="translate(-1.5 -5)">
        <Path d={LOGO_GLYPH} fill={fg} />
        <Circle cx="52" cy="43" r="8" fill={tile ? bg : 'transparent'} />
      </G>
    </Svg>
  );
}
