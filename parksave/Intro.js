import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { COLORS, HEADER, TOP } from './theme';
import Logo from './Logo';

// Launch animation, centered (about 1.5 s, tap to skip):
// 1. The ParkSave "Pin P" logo pops in on a light background.
// 2. Like a map pin, it lifts, drops with a bounce, and a ripple spreads
//    where it lands, like saving your spot.
// 3. The background fades to reveal the map while the icon flies into the header
//    logo, so the intro turns into the app instead of just disappearing.

const ICON = 96;
const LIFT = 30;
const RING = 90;

// The header logo the icon lands on (see HEADER in theme.js).
const HEADER_LOGO = {
  x: HEADER.side + HEADER.logoInset,
  y: TOP + (HEADER.height - HEADER.logo) / 2,
  size: HEADER.logo,
};

export default function Intro({ onDone }) {
  const { width, height } = useWindowDimensions();
  const [v] = useState(() => ({
    appear: new Animated.Value(0),
    tail: new Animated.Value(0), // fades the ground shadow in
    lift: new Animated.Value(0),
    ripple: new Animated.Value(0),
    fly: new Animated.Value(0),
    bg: new Animated.Value(1),
  }));
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let reduce = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => {
        reduce = r;
        if (r) setLeaving(true);
      })
      .catch(() => {});

    const native = { useNativeDriver: true };
    const show = Animated.sequence([
      Animated.spring(v.appear, { toValue: 1, friction: 6, tension: 120, ...native }),
      Animated.parallel([
        Animated.timing(v.tail, { toValue: 1, duration: 180, easing: Easing.out(Easing.back(2)), ...native }),
        Animated.timing(v.lift, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), ...native }),
      ]),
      Animated.parallel([
        Animated.spring(v.lift, { toValue: 0, friction: 5, tension: 220, ...native }),
        Animated.sequence([
          Animated.delay(70),
          Animated.timing(v.ripple, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), ...native }),
        ]),
      ]),
    ]);
    show.start(({ finished }) => finished && !reduce && setLeaving(true));
    return () => show.stop();
  }, [v]);

  useEffect(() => {
    if (!leaving) return;
    const native = { useNativeDriver: true };
    const out = Animated.parallel([
      Animated.timing(v.fly, { toValue: 1, duration: 520, easing: Easing.inOut(Easing.cubic), ...native }),
      Animated.timing(v.bg, { toValue: 0, duration: 420, delay: 100, easing: Easing.out(Easing.quad), ...native }),
      Animated.timing(v.appear, { toValue: 1, duration: 120, ...native }),
    ]);
    out.start(() => onDone());
    return () => out.stop();
  }, [leaving, v, onDone]);

  // Where the icon sits at the start (center of the screen) and the end (header).
  const startX = (width - ICON) / 2;
  const startY = height / 2 - ICON / 2 - 24;
  const endScale = HEADER_LOGO.size / ICON;
  const dx = HEADER_LOGO.x + HEADER_LOGO.size / 2 - (startX + ICON / 2);
  const dy = HEADER_LOGO.y + HEADER_LOGO.size / 2 - (startY + ICON / 2);

  // Ground point under the pin tip, for the shadow and the ripple.
  const groundY = startY + ICON + 8;
  const centerX = width / 2;

  const pinY = Animated.add(
    v.lift.interpolate({ inputRange: [0, 1], outputRange: [0, -LIFT] }),
    v.fly.interpolate({ inputRange: [0, 1], outputRange: [0, dy] })
  );
  const fadeWithFly = v.fly.interpolate({ inputRange: [0, 0.35], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    // Above the floating header (zIndex 2) so it doesn't show through.
    <View style={[StyleSheet.absoluteFill, styles.layer]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: v.bg }]} />
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => setLeaving(true)}
        accessibilityRole="button"
        accessibilityLabel="ParkSave. Tap to skip the intro"
      />

      {/* Ripple where the pin lands. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          {
            left: centerX - RING / 2,
            top: groundY - RING / 2,
            opacity: Animated.multiply(
              v.ripple.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 0.55, 0] }),
              fadeWithFly
            ),
            transform: [
              { scaleY: 0.45 },
              { scale: v.ripple.interpolate({ inputRange: [0, 1], outputRange: [0.2, 2.6] }) },
            ],
          },
        ]}
      />

      {/* Soft shadow on the ground: smaller while the pin is in the air. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.shadow,
          {
            left: centerX - 26,
            top: groundY - 6,
            opacity: Animated.multiply(v.tail, fadeWithFly),
            transform: [{ scale: v.lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }) }],
          },
        ]}
      />

      {/* The Pin P logo. */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: startX,
          top: startY,
          width: ICON,
          alignItems: 'center',
          opacity: v.appear.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [
            { translateX: v.fly.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
            { translateY: pinY },
            {
              scale: Animated.multiply(
                v.appear.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
                v.fly.interpolate({ inputRange: [0, 1], outputRange: [1, endScale] })
              ),
            },
          ],
        }}
      >
        <Logo size={ICON} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    zIndex: 20,
    elevation: 30,
  },
  backdrop: {
    backgroundColor: COLORS.page,
  },
  shadow: {
    position: 'absolute',
    width: 52,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(31,61,52,0.18)',
  },
  ring: {
    position: 'absolute',
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 3,
    borderColor: COLORS.brand,
  },
});
