import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Keyboard,
  LayoutAnimation,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { MAP_STYLE } from './mapStyle';
import { progressOn, useWalkingRoute } from './route';
import { BlurView } from 'expo-blur';
import Svg, { Circle } from 'react-native-svg';
import { useFonts } from 'expo-font';
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
} from '@expo-google-fonts/instrument-sans';
import { distanceMeters, formatDistance, formatTime, useParkingSpot } from './parkSave';
import { COLORS, FONT, HEADER, RADIUS, TOP } from './theme';
import { describeCar, useProfile } from './profile';
import ProfileScreen from './ProfileScreen';
import Menu from './Menu';
import Icon from './Icons';
import Intro from './Intro';
import Logo from './Logo';

const HEADER_BOTTOM = TOP + HEADER.height + 8; // just below the floating header
const SHEET_GAP = Platform.OS === 'ios' ? 28 : 12; // gap above the home bar
const WALK_SPEED = 1.3; // m/s, an easy walking pace

const METER_CHOICES = [
  { label: '30m', a11y: '30 minutes', minutes: 30 },
  { label: '1h', a11y: '1 hour', minutes: 60 },
  { label: '1.5h', a11y: '1 and a half hours', minutes: 90 },
  { label: '2h', a11y: '2 hours', minutes: 120 },
];
const DEMO_CHOICE = { label: '2m demo', a11y: '2 minute demo', minutes: 2 };

// Re-renders once a second while active, so the countdown stays live.
function useNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [active]);
  return now;
}

function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function walkText(meters) {
  if (meters === null) return 'Finding you…';
  if (meters < 15) return "You're right there";
  const minutes = Math.max(1, Math.round(meters / WALK_SPEED / 60));
  return `About ${minutes} min walk`;
}

// ---------- Small building blocks ----------

// Frosted glass over the map. Real blur on iPhone; Android can't reliably blur
// a map, so it gets a frosted white instead.
function Glass({ style, children }) {
  if (Platform.OS === 'ios') {
    return (
      <BlurView intensity={60} tint="systemUltraThinMaterialLight" style={[styles.glass, style]}>
        {children}
      </BlurView>
    );
  }
  return <View style={[styles.glass, styles.glassAndroid, style]}>{children}</View>;
}

function Button({ label, onPress, variant = 'primary', loading = false, icon }) {
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: loading, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        pressed && (primary ? styles.buttonPrimaryPressed : styles.buttonSecondaryPressed),
        loading && styles.buttonDisabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? COLORS.onBrand : COLORS.text} />
      ) : (
        <>
          {icon ? <Icon name={icon} color={primary ? COLORS.onBrand : COLORS.text} /> : null}
          <Text style={[styles.buttonLabel, !primary && styles.buttonLabelSecondary]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

// ---------- Map ----------

// Opening zoom-in duration (ms).
const FLY_MS = 900;
const WORLD_VIEW = { latitude: 39, longitude: -96, latitudeDelta: 70, longitudeDelta: 70 };
const IOS_POIS = ['parking']; // Apple Maps: show parking garages/lots, hide shops etc.
const ROUTE_DASH = Platform.OS === 'ios' ? [2, 9] : [6, 12]; // dots on iOS, dashes on Android
const ROUTE_MIN_M = 15;

// Smallest area to show around a point (about 70 m each way), so the map
// never zooms all the way in when you're standing next to the car.
const MIN_SPAN = 0.0007;

function areaAround(points) {
  const out = [];
  for (const p of points) {
    out.push(
      { latitude: p.latitude + MIN_SPAN, longitude: p.longitude + MIN_SPAN },
      { latitude: p.latitude - MIN_SPAN, longitude: p.longitude - MIN_SPAN }
    );
  }
  return out;
}

// The Pin P logo marks the car. Android draws custom markers as a snapshot, so we
// let it track view changes briefly, then freeze it for smooth panning.
// Room above the pin for it to fall from when you tap "Park here".
const DROP = 56;
const PIN_TILE = 42; // Logo 36 + 3 px white frame on each side

function CarMarker({ spot, carName }) {
  // Only drop in right after saving, not every time the app opens.
  const [fresh] = useState(() => Date.now() - spot.savedAt < 5000);
  const [tracking, setTracking] = useState(true);
  const fall = useState(() => new Animated.Value(fresh ? 0 : 1))[0];

  useEffect(() => {
    if (fresh) {
      // JS-driven so Android keeps redrawing the marker image while it moves.
      Animated.spring(fall, {
        toValue: 1,
        friction: 5,
        tension: 70,
        useNativeDriver: false,
      }).start();
    }
    const id = setTimeout(() => setTracking(false), fresh ? 1100 : 800);
    return () => clearTimeout(id);
  }, [fresh, fall]);

  const translateY = fall.interpolate({ inputRange: [0, 1], outputRange: [-DROP, 0] });
  const opacity = fall.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] });

  return (
    <Marker
      coordinate={{ latitude: spot.latitude, longitude: spot.longitude }}
      title={carName ? `Your ${carName}` : 'Your car'}
      description={spot.note || `Parked ${formatTime(spot.savedAt)}`}
      // The tile's center sits on the spot (the space above is for the drop).
      // Android (Google Maps) uses anchor; iPhone (Apple Maps) ignores it and
      // needs centerOffset instead: move the view up by half the drop space.
      anchor={{ x: 0.5, y: (DROP + PIN_TILE / 2) / (DROP + PIN_TILE) }}
      centerOffset={{ x: 0, y: -DROP / 2 }}
      tracksViewChanges={tracking}
    >
      <View style={styles.pinFrame}>
        <Animated.View style={[styles.carPin, { opacity, transform: [{ translateY }] }]}>
          <Logo size={36} />
        </Animated.View>
      </View>
    </Marker>
  );
}

// Before saving: a faint Pin P on your location, showing where the car will be saved.
function PreviewPin({ at }) {
  const [tracking, setTracking] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setTracking(false), 500);
    return () => clearTimeout(id);
  }, []);
  return (
    <Marker
      coordinate={{ latitude: at.latitude, longitude: at.longitude }}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={tracking}
      tappable={false}
    >
      <View style={[styles.carPin, styles.previewPin]}>
        <Logo size={36} />
      </View>
    </Marker>
  );
}

// Full-screen map behind everything: your blue dot and the Pin P logo at the car.
function SpotMap({
  spot,
  current,
  preview,
  route,
  progress,
  walking,
  topInset,
  bottomInset,
  carName,
  recenterSignal,
  ready,
}) {
  const mapRef = useRef(null);
  const userRef = useRef(null);
  const fittedKey = useRef(null);
  const flyStarted = useRef(false);
  const flyTimers = useRef([]);
  const [flown, setFlown] = useState(false);

  const fit = (points) => {
    if (!mapRef.current || points.length === 0) return;
    mapRef.current.fitToCoordinates(areaAround(points), {
      edgePadding: { top: topInset + 24, right: 48, bottom: bottomInset + 24, left: 48 },
      animated: true,
    });
  };

  const recenter = () => {
    const points = [];
    if (spot) points.push(spot);
    if (route) points.push(...route.coords);
    const me = current ?? userRef.current;
    if (me) points.push(me);
    fit(points);
  };

  // Fit once per saved spot, and again once your location first arrives,
  // so the map doesn't jump around while you walk.
  // Also refit when the sheet is collapsed or opened (its height changes a lot).
  const sheetBucket = Math.round(bottomInset / 150);
  const spotKey = spot
    ? `${spot.savedAt}:${current ? 'both' : 'car'}:${route ? 'route' : ''}:${sheetBucket}`
    : null;
  useEffect(() => {
    if (walking || !flown) return;
    if (!spotKey || fittedKey.current === spotKey || bottomInset === 0) return;
    fittedKey.current = spotKey;
    recenter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotKey, bottomInset, flown]);

  // Opening shot: once the logo intro is done, zoom straight in from a
  // city-level view to you (or your car), then settle on the usual view.
  const startFly = () => {
    if (flyStarted.current || !mapRef.current) return;
    const target = spot ?? current ?? preview ?? userRef.current;
    if (!target) return;
    const center = { latitude: target.latitude, longitude: target.longitude };
    // While the intro still covers the screen, jump (no animation) to a
    // city-level view over the target. Apple Maps can't smoothly animate a
    // country-to-street zoom (it just jumps), but city-to-street is smooth.
    mapRef.current.setCamera({ center, zoom: 12.5, altitude: 15000, pitch: 0, heading: 0 });
    if (!ready) return;
    flyStarted.current = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (reduce) {
          setFlown(true);
          return;
        }
        // Give the city view a frame to draw, then one fast zoom to street level.
        flyTimers.current.push(
          setTimeout(() => {
            mapRef.current?.animateCamera(
              { center, zoom: 17, altitude: 900, pitch: 0, heading: 0 },
              { duration: FLY_MS }
            );
          }, 50),
          setTimeout(() => setFlown(true), FLY_MS + 100)
        );
      });
  };
  useEffect(() => {
    startFly();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, spot, current, preview]);
  useEffect(() => {
    const timers = flyTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  // No saved spot: after the flight, frame your blue dot above the sheet.
  useEffect(() => {
    const me = current ?? userRef.current ?? preview;
    if (flown && !spot && me) fit([me]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flown]);

  // Walking mode: follow you, zoomed in. Leaving it shows you and the car again.
  const wasWalking = useRef(false);
  useEffect(() => {
    const me = current ?? userRef.current;
    if (walking && me && mapRef.current) {
      mapRef.current.animateCamera(
        { center: { latitude: me.latitude, longitude: me.longitude }, zoom: 18, altitude: 400 },
        { duration: 600 }
      );
    } else if (!walking && wasWalking.current) {
      recenter();
    }
    wasWalking.current = walking;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walking, current, recenterSignal]);

  // The recenter button lives in the header; it bumps this number.
  useEffect(() => {
    if (recenterSignal > 0 && !walking) recenter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterSignal]);

  // The walking route along the streets, from where you are now (the part
  // you've already walked is trimmed off), then a dashed bit from the road to
  // the car. Without a route (server down), a straight dashed line instead.
  // Nothing when you're basically at the car.
  const near = !spot || !current || distanceMeters(current, spot) <= ROUTE_MIN_M;
  const routeLine =
    !near && route && progress
      ? [
          { latitude: current.latitude, longitude: current.longitude },
          ...route.coords.slice(progress.index + 1),
        ]
      : null;
  const lastBit = routeLine ? [routeLine[routeLine.length - 1], spot] : null;
  const straight = !near && !routeLine;

  const onUserLocationChange = (e) => {
    const coord = e.nativeEvent.coordinate;
    if (!coord) return;
    userRef.current = coord;
    startFly();
  };

  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      showsUserLocation
      showsMyLocationButton={false}
      showsCompass={false}
      toolbarEnabled={false}
      userInterfaceStyle="light"
      onUserLocationChange={onUserLocationChange}
      // Starts zoomed out over the country; see the opening shot above.
      initialRegion={WORLD_VIEW}
      // Our look: custom colors on Android (Google Maps); on iPhone Apple Maps
      // can't be recolored, so it gets the softer muted map with only parking shown.
      customMapStyle={MAP_STYLE}
      mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
      pointsOfInterestFilter={IOS_POIS}
      showsTraffic={false}
      showsBuildings
    >
      {routeLine ? (
        <Polyline
          coordinates={routeLine}
          strokeColor="#FFFFFF"
          strokeWidth={10}
          lineCap="round"
          lineJoin="round"
        />
      ) : null}
      {routeLine ? (
        <Polyline
          coordinates={routeLine}
          strokeColor={COLORS.brand}
          strokeWidth={6}
          lineCap="round"
          lineJoin="round"
        />
      ) : null}
      {lastBit ? (
        <Polyline
          coordinates={lastBit}
          strokeColor={COLORS.brand}
          strokeWidth={4}
          lineCap="round"
          lineDashPattern={ROUTE_DASH}
        />
      ) : null}
      {straight ? (
        <Polyline
          coordinates={[
            { latitude: current.latitude, longitude: current.longitude },
            { latitude: spot.latitude, longitude: spot.longitude },
          ]}
          strokeColor={COLORS.brand}
          strokeWidth={4}
          lineCap="round"
          lineDashPattern={ROUTE_DASH}
          geodesic
        />
      ) : null}
      {spot ? <CarMarker key={spot.savedAt} spot={spot} carName={carName} /> : null}
      {!spot && preview ? <PreviewPin at={preview} /> : null}
    </MapView>
  );
}

// ---------- Bento tiles ----------

// The one card that stands out: distance + walking time. Tap = directions.
// Main action after parking, same shape as "Park here": label left, round badge right.
function WalkButton({ distance, minutes, onPress }) {
  const distanceText = distance === null ? 'Locating…' : formatDistance(distance);
  const walk =
    distance === null
      ? walkText(null)
      : distance < 15
        ? "you're right there"
        : `about ${minutes ?? Math.max(1, Math.round(distance / WALK_SPEED / 60))} min walk`;
  const sub = distance === null ? walk : `${distanceText} · ${walk}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Walk there. Your car is ${distanceText} away, ${walk}.`}
      style={({ pressed }) => [styles.parkButton, styles.walkButton, pressed && styles.parkButtonPressed]}
    >
      <View style={styles.flexShrink}>
        <Text style={styles.parkLabel}>Walk there</Text>
        <Text style={styles.walkSub} accessibilityLiveRegion="polite" numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <View style={styles.parkBadge}>
        <Icon name="arrow" size={20} color={COLORS.brand} weight={2} />
      </View>
    </Pressable>
  );
}

// ---------- Walking mode ----------

const ARRIVED_M = 15;

// Top banner while walking: the next turn, like a navigation app.
function TurnBanner({ progress, distance }) {
  const arrived = distance !== null && distance < ARRIVED_M;
  let icon;
  let text;
  let sub;
  if (arrived) {
    icon = <Icon name="pin" size={24} color={COLORS.onLime} />;
    text = "You're at your car";
    sub = 'Tap Found my car below';
  } else if (progress) {
    icon = (
      <View style={{ transform: [{ rotate: `${progress.next.angle}deg` }] }}>
        <Icon name="arrow" size={24} color={COLORS.onLime} weight={2} />
      </View>
    );
    text = progress.next.text;
    sub = progress.next.arrive ? `${formatDistance(progress.toNext)}` : `In ${formatDistance(progress.toNext)}`;
  } else {
    icon = <Icon name="navigate" size={24} color={COLORS.onLime} />;
    text = 'Head toward your car';
    sub = distance === null ? 'Finding you…' : `${formatDistance(distance)} away`;
  }
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite" accessible>
      <View style={styles.bannerIcon}>{icon}</View>
      <View style={styles.flexShrink}>
        <Text style={styles.bannerText} numberOfLines={2}>
          {text}
        </Text>
        <Text style={styles.bannerSub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </View>
  );
}

// Bottom sheet while walking: what's left, End, and the Google Maps backup.
function WalkingSheet({ spot, distance, progress, routeFailed, onEnd, onFound, onGoogleMaps }) {
  const arrived = distance !== null && distance < ARRIVED_M;
  const meters = progress ? progress.meters : distance;
  const minutes = progress
    ? progress.minutes
    : distance === null
      ? null
      : Math.max(1, Math.round(distance / WALK_SPEED / 60));
  const summary =
    meters === null
      ? 'Finding you…'
      : arrived
        ? "You're right there"
        : `${formatDistance(meters)} · ${minutes} min`;
  return (
    <View style={styles.sheet}>
      <View style={[styles.handle, styles.handleSpacing]} />
      <View style={styles.sheetTitle}>
        <Text style={styles.meta}>{arrived ? 'You made it' : 'Walking to your car'}</Text>
        <Text style={styles.walkSummary} accessibilityLiveRegion="polite">
          {summary}
        </Text>
        {spot.note ? (
          <View style={styles.noteLine}>
            <Icon name="layers" size={16} color={COLORS.accent} />
            <Text style={styles.noteLineText} numberOfLines={1}>
              {spot.note}
            </Text>
          </View>
        ) : null}
        {routeFailed && !progress ? (
          <Text style={styles.meta}>Street route unavailable, showing a straight line.</Text>
        ) : null}
      </View>
      <View style={styles.walkActions}>
        {arrived ? (
          <View style={styles.flex1}>
            <Button label="Found my car" icon="pin" onPress={onFound} />
          </View>
        ) : null}
        <View style={arrived ? null : styles.flex1}>
          <Button label={arrived ? 'Close' : 'End walk'} variant="secondary" onPress={onEnd} />
        </View>
      </View>
      <Pressable
        onPress={onGoogleMaps}
        accessibilityRole="link"
        hitSlop={8}
        style={({ pressed }) => [styles.googleLink, pressed && styles.pressedDim]}
      >
        <Text style={styles.googleLinkLabel}>Open in Google Maps</Text>
      </Pressable>
    </View>
  );
}

function MeterRing({ fraction, color, size = 34 }) {
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, fraction));
  const mid = size / 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={mid} cy={mid} r={r} fill="none" stroke={COLORS.border} strokeWidth={stroke} />
      <Circle
        cx={mid}
        cy={mid}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${c} ${c}`}
        strokeDashoffset={c * (1 - clamped)}
        transform={`rotate(-90 ${mid} ${mid})`}
      />
    </Svg>
  );
}

function SmallChip({ label, onPress, accessibilityLabel }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={4}
      style={({ pressed }) => [styles.smallChip, pressed && styles.smallChipPressed]}
    >
      <Text style={styles.smallChipLabel}>{label}</Text>
    </Pressable>
  );
}

// One row of the details list: icon, then whatever the row needs.
function Row({ icon, children, last }) {
  return (
    <View style={[styles.row, !last && styles.rowDivider]}>
      <View style={styles.rowIcon}>{icon}</View>
      {children}
    </View>
  );
}

function MeterRow({ endsAt, setAt, onSet, onAdd, onClear, last }) {
  const [showDemo, setShowDemo] = useState(false);
  const now = useNow(Boolean(endsAt));

  if (!endsAt) {
    return (
      <Row icon={<Icon name="timer" size={20} color={COLORS.accent} />} last={last}>
        {/* Long-press "Meter" to reveal the 2-min demo timer. */}
        <Pressable onLongPress={() => setShowDemo(true)} delayLongPress={600}>
          <Text style={styles.rowTitle}>Meter</Text>
        </Pressable>
        <View style={styles.rowChips}>
          {METER_CHOICES.map((c) => (
            <SmallChip
              key={c.minutes}
              label={c.label}
              accessibilityLabel={`Set meter timer for ${c.a11y}`}
              onPress={() => onSet(c.minutes)}
            />
          ))}
          {showDemo ? (
            <SmallChip
              label={DEMO_CHOICE.label}
              accessibilityLabel={`Set ${DEMO_CHOICE.a11y} timer`}
              onPress={() => onSet(DEMO_CHOICE.minutes)}
            />
          ) : null}
        </View>
      </Row>
    );
  }

  const remaining = endsAt - now;
  const expired = remaining <= 0;
  const low = !expired && remaining <= 15 * 60 * 1000;
  const color = expired ? COLORS.danger : low ? COLORS.warning : COLORS.accent;
  const total = setAt ? endsAt - setAt : remaining;
  return (
    <Row icon={<MeterRing fraction={total > 0 ? remaining / total : 0} color={color} />} last={last}>
      <View style={styles.rowText}>
        <Text
          style={[styles.countdown, (low || expired) && { color }]}
          accessibilityLiveRegion="polite"
          numberOfLines={1}
        >
          {expired ? 'Meter expired' : `${formatCountdown(remaining)} left`}
        </Text>
        <View style={styles.rowSubLine}>
          <Text style={styles.rowSub}>
            {expired ? 'Ended' : 'Ends'} {formatTime(endsAt)} ·{' '}
          </Text>
          <Pressable
            onPress={onClear}
            accessibilityRole="button"
            accessibilityLabel="Cancel meter timer"
            hitSlop={10}
          >
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
        </View>
      </View>
      <Pressable
        onPress={() => onAdd(30)}
        accessibilityRole="button"
        accessibilityLabel="Add 30 minutes to the meter"
        hitSlop={8}
        style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
      >
        <Text style={styles.pillLabel}>+30 min</Text>
      </Pressable>
    </Row>
  );
}

function NoteRow({ note, onSaveNote, last }) {
  const [text, setText] = useState(note ?? '');
  const save = () => {
    if (text.trim() !== (note ?? '')) onSaveNote(text);
  };
  return (
    <Row icon={<Icon name="layers" size={20} color={COLORS.accent} />} last={last}>
      <TextInput
        style={styles.noteInput}
        value={text}
        onChangeText={setText}
        onBlur={save}
        onSubmitEditing={save}
        placeholder="Add level & row"
        placeholderTextColor={COLORS.text2}
        returnKeyType="done"
        maxLength={80}
        accessibilityLabel="Level, row or landmark note"
        accessibilityHint="For example, Level 3, Row B"
      />
    </Row>
  );
}

function PhotoRow({ photoUri, onTakePhoto, last }) {
  const [viewing, setViewing] = useState(false);
  return (
    <>
      <Pressable
        onPress={photoUri ? () => setViewing(true) : onTakePhoto}
        onLongPress={photoUri ? onTakePhoto : undefined}
        accessibilityRole="button"
        accessibilityLabel={
          photoUri
            ? 'Photo of your parking spot. Tap to view, hold to retake'
            : 'Take a photo of your parking spot'
        }
        style={({ pressed }) => pressed && styles.rowPressed}
      >
        <Row icon={<Icon name="camera" size={20} color={COLORS.accent} />} last={last}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{photoUri ? 'Spot photo' : 'Add a photo'}</Text>
            <Text style={styles.rowSub}>
              {photoUri ? 'Tap to view · hold to retake' : 'Snap the sign or pillar'}
            </Text>
          </View>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.thumb} resizeMode="cover" />
          ) : (
            <Icon name="chevron" size={20} color={COLORS.text2} />
          )}
        </Row>
      </Pressable>
      {photoUri ? (
        <Modal
          visible={viewing}
          transparent
          animationType="fade"
          onRequestClose={() => setViewing(false)}
        >
          <View style={styles.photoViewer}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setViewing(false)}
              accessibilityRole="button"
              accessibilityLabel="Close photo"
            />
            <Image source={{ uri: photoUri }} style={styles.photoFull} resizeMode="contain" />
            <View style={styles.photoActions}>
              <Button
                label="Retake"
                variant="secondary"
                onPress={() => {
                  setViewing(false);
                  onTakePhoto();
                }}
              />
              <Button label="Close" onPress={() => setViewing(false)} />
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

// ---------- Sheets ----------

function CheckingPermission() {
  return (
    <View style={styles.sheet}>
      <ActivityIndicator size="large" color={COLORS.brand} />
      <Text style={[styles.body, styles.centerText]}>Checking location access…</Text>
    </View>
  );
}

function PermissionDenied({ onOpenSettings }) {
  return (
    <View style={styles.sheet}>
      <Text style={styles.heading}>Location is turned off</Text>
      <Text style={styles.body}>
        ParkSave needs your location to remember where you parked and to show
        how far away your car is. Allow location access in Settings, then
        reopen the app.
      </Text>
      <View style={styles.actions}>
        <Button label="Open Settings" onPress={onOpenSettings} />
      </View>
    </View>
  );
}

const WEAK_GPS_M = 20; // worse than this: probably a garage or between tall buildings

// Only shown when GPS is weak (garages, tall buildings): a plain-English nudge
// to add the level. With a good signal there's nothing to say, so no chip.
function GpsChip({ accuracy }) {
  if (accuracy == null || accuracy <= WEAK_GPS_M) return null;
  return (
    <View style={styles.gpsChip}>
      <View style={styles.gpsDot} />
      <Text style={styles.gpsLabel}>Weak signal here. Add your level after saving.</Text>
    </View>
  );
}

// Before saving: a short card so the map (with the preview pin) stays in view.
// Names a landmark when there is one ("Near Trader Joe's"), like Uber's pickups.
function NoSpotSaved({ saving, error, onSave, here, carName }) {
  const now = useNow(true);
  const title = here?.landmark
    ? `Near ${here.landmark}`
    : here?.address || (here ? 'Your current location' : 'Finding your street…');
  const meta = [here?.landmark ? here.address : here?.city, formatTime(now)]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.sheet}>
      <View style={[styles.handle, styles.handleSpacing]} />
      <View style={styles.herePlace}>
        <Text style={styles.hereLabel} numberOfLines={1}>
          {carName ? `Parking your ${carName}` : 'You are here'}
        </Text>
        <Text
          style={[styles.hereStreet, !here?.address && !here?.landmark && styles.hereStreetWaiting]}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {title}
        </Text>
        <Text style={styles.hereMeta} numberOfLines={1}>
          {meta}
        </Text>
      </View>

      <GpsChip accuracy={here?.accuracy ?? null} />

      <Pressable
        onPress={onSave}
        disabled={saving}
        accessibilityRole="button"
        accessibilityLabel="Park here, save my parking spot"
        accessibilityState={{ disabled: saving, busy: saving }}
        style={({ pressed }) => [styles.parkButton, pressed && styles.parkButtonPressed]}
      >
        <Text style={styles.parkLabel}>Park here</Text>
        <View style={styles.parkBadge}>
          {saving ? (
            <ActivityIndicator color={COLORS.brand} />
          ) : (
            <Icon name="pin" size={20} color={COLORS.brand} />
          )}
        </View>
      </Pressable>

      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

// Spring used when the sheet opens or collapses.
const SHEET_SPRING = {
  duration: 380,
  create: { type: 'easeInEaseOut', property: 'opacity' },
  update: { type: 'spring', springDamping: 0.82 },
  delete: { type: 'easeInEaseOut', property: 'opacity' },
};

// Fades (and slightly lifts) its children in when it first mounts.
function FadeIn({ children, style, from = 8, duration = 220 }) {
  const progress = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress, duration]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

// Drag handle: the sheet follows your finger. Swipe down or tap to collapse,
// swipe up or tap to open. Dragging the "wrong" way gives a little resistance.
function SheetHandle({ collapsed, onChange, dragY }) {
  const pan = useMemo(() => {
    const springBack = () =>
      Animated.spring(dragY, {
        toValue: 0,
        useNativeDriver: true,
        speed: 16,
        bounciness: 6,
      }).start();

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
      onPanResponderMove: (_, g) => {
        const towardOpen = collapsed ? g.dy < 0 : g.dy > 0;
        dragY.setValue(towardOpen ? g.dy * (collapsed ? 0.35 : 1) : g.dy * 0.15);
      },
      onPanResponderRelease: (_, g) => {
        const fast = Math.abs(g.vy) > 0.5;
        if (g.dy > 60 || (fast && g.dy > 10)) onChange(true);
        else if (g.dy < -40 || (fast && g.dy < -10)) onChange(false);
        else if (Math.abs(g.dx) < 10 && Math.abs(g.dy) < 10) onChange('toggle');
        springBack();
      },
      onPanResponderTerminate: springBack,
    });
  }, [onChange, dragY, collapsed]);

  return (
    <View
      {...pan.panHandlers}
      style={styles.handleArea}
      accessible
      accessibilityRole="button"
      accessibilityLabel={collapsed ? 'Show details' : 'Hide details and show the map'}
      onAccessibilityTap={() => onChange('toggle')}
    >
      <View style={styles.handle} />
    </View>
  );
}

function SpotSaved({ spot, distance, minutes, onDirections, onFound, meter, details, carName, plate }) {
  const [collapsed, setCollapsed] = useState(false);
  const collapsedRef = useRef(false);
  const dragY = useState(() => new Animated.Value(0))[0];
  const detailsOpacity = useState(() => new Animated.Value(1))[0];
  const onHandle = useMemo(
    () => (next) => {
      // Close the keyboard first so a typed note is saved (TextInput onBlur).
      Keyboard.dismiss();
      const value = next === 'toggle' ? !collapsedRef.current : next;
      if (value === collapsedRef.current) return;
      collapsedRef.current = value;
      LayoutAnimation.configureNext(SHEET_SPRING);
      if (!value) {
        // Opening: fade the details back in as the sheet grows.
        detailsOpacity.setValue(0);
        Animated.timing(detailsOpacity, {
          toValue: 1,
          duration: 260,
          delay: 80,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
      setCollapsed(value);
    },
    [detailsOpacity]
  );

  // Lead with where the car is (Apple's parked-car card does the same).
  const place = spot.place;
  const title = place?.landmark
    ? `Near ${place.landmark}`
    : place?.address || (carName ? `Your ${carName}` : 'Your car');
  const subParts = [];
  if (place?.landmark) subParts.push(place.address);
  else if (place?.address && carName) subParts.push(carName);
  subParts.push(`Parked ${formatTime(spot.savedAt)}`);
  if (spot.accuracy != null && spot.accuracy > WEAK_GPS_M) subParts.push('approximate spot');
  if (plate) subParts.push(plate);
  const message = meter.message || details.photoMessage;

  const meterRow = (
    <MeterRow
      endsAt={spot.meterEndsAt}
      setAt={spot.meterSetAt}
      onSet={meter.onSet}
      onAdd={meter.onAdd}
      onClear={meter.onClear}
      last={collapsed}
    />
  );

  return (
    <Animated.View
      style={[styles.sheet, styles.sheetTall, { transform: [{ translateY: dragY }] }]}
    >
      <SheetHandle collapsed={collapsed} onChange={onHandle} dragY={dragY} />

      <View style={styles.sheetTitle}>
        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {subParts.join(' · ')}
        </Text>
        {spot.note ? (
          <View style={styles.noteLine}>
            <Icon name="layers" size={16} color={COLORS.accent} />
            <Text style={styles.noteLineText} numberOfLines={1}>
              {spot.note}
            </Text>
          </View>
        ) : null}
      </View>

      <WalkButton distance={distance} minutes={minutes} onPress={onDirections} />

      {collapsed ? (
        <FadeIn style={[styles.list, styles.listGap]}>{meterRow}</FadeIn>
      ) : null}

      {/* Hidden, not unmounted, while collapsed so a half-typed note survives. */}
      <Animated.ScrollView
        style={[collapsed && styles.hidden, { opacity: detailsOpacity }]}
        contentContainerStyle={styles.details}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.list}>
          {collapsed ? null : meterRow}
          <NoteRow note={spot.note} onSaveNote={details.onSaveNote} />
          <PhotoRow photoUri={spot.photoUri} onTakePhoto={details.onTakePhoto} last />
        </View>
        {message ? (
          <Text style={styles.message} accessibilityRole="alert">
            {message}
          </Text>
        ) : null}
        <Pressable
          onPress={onFound}
          accessibilityRole="button"
          style={({ pressed }) => [styles.foundButton, pressed && styles.foundButtonPressed]}
        >
          <Text style={styles.foundLabel}>Found my car</Text>
        </Pressable>
      </Animated.ScrollView>
    </Animated.View>
  );
}

// ---------- App ----------

export default function App() {
  const [sheetHeight, setSheetHeight] = useState(0);
  const [showIntro, setShowIntro] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileSection, setProfileSection] = useState(null); // 'profile' | 'car' | 'premium'
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [walkingFor, setWalkingFor] = useState(null); // savedAt of the spot we're walking to
  const onIntroDone = useCallback(() => setShowIntro(false), []);
  const { profile, updateProfile, tapPremium } = useProfile();
  const [fontsLoaded, fontError] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
  });
  const {
    permission,
    spot,
    currentLocation,
    here,
    distance,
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
  } = useParkingSpot();
  const { route, failed: routeFailed } = useWalkingRoute(spot, currentLocation);

  if (!fontsLoaded && !fontError) {
    // Same color as the intro, so there's no flash before it starts.
    return <View style={styles.screen} />;
  }

  const carName = describeCar(profile.car);
  const plate = profile.car.plate;

  // In-app walking route (OpenStreetMap), with Google Maps as the backup.
  const progress = spot ? progressOn(route, currentLocation, spot) : null;
  const walking = Boolean(spot) && walkingFor === spot.savedAt;
  const shownDistance = progress && distance !== null && distance >= ARRIVED_M ? progress.meters : distance;

  let content;
  let sheetKey;
  if (permission === 'unknown') {
    sheetKey = 'checking';
    content = <CheckingPermission />;
  } else if (permission === 'denied') {
    sheetKey = 'denied';
    content = <PermissionDenied onOpenSettings={openSettings} />;
  } else if (spot && walking) {
    sheetKey = `walking-${spot.savedAt}`;
    content = (
      <WalkingSheet
        spot={spot}
        distance={distance}
        progress={progress}
        routeFailed={routeFailed}
        onEnd={() => setWalkingFor(null)}
        onFound={() => {
          setWalkingFor(null);
          foundParkingSpot();
        }}
        onGoogleMaps={openMaps}
      />
    );
  } else if (spot) {
    sheetKey = `spot-${spot.savedAt}`;
    content = (
      <SpotSaved
        spot={spot}
        distance={shownDistance}
        minutes={progress && distance !== null && distance >= ARRIVED_M ? progress.minutes : null}
        onDirections={() => {
          Keyboard.dismiss();
          setWalkingFor(spot.savedAt);
        }}
        onFound={foundParkingSpot}
        meter={{
          message: meterMessage,
          onSet: setMeter,
          onAdd: addMeterTime,
          onClear: clearMeter,
        }}
        details={{
          photoMessage,
          onSaveNote: setNote,
          onTakePhoto: takePhoto,
        }}
        carName={carName}
        plate={plate}
      />
    );
  } else {
    sheetKey = 'empty';
    content = (
      <NoSpotSaved
        saving={saving}
        error={error}
        onSave={saveSpot}
        here={here}
        carName={carName}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {permission === 'granted' ? (
        <SpotMap
          spot={spot}
          current={currentLocation}
          preview={here}
          route={route}
          progress={progress}
          walking={walking}
          topInset={walking ? HEADER_BOTTOM + 90 : HEADER_BOTTOM}
          bottomInset={sheetHeight ? sheetHeight + SHEET_GAP : 0}
          carName={carName}
          recenterSignal={recenterSignal}
          ready={!showIntro}
        />
      ) : null}

      {/* Floating glass header */}
      <View style={styles.header} pointerEvents="box-none">
        <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="ParkSave">
          <Logo size={HEADER.logo} />
        </View>
        <View style={styles.headerButtons}>
          {permission === 'granted' ? (
            <Pressable
              onPress={() => setRecenterSignal((n) => n + 1)}
              accessibilityRole="button"
              accessibilityLabel={spot ? 'Show you and your car on the map' : 'Center map on you'}
              style={({ pressed }) => pressed && styles.pressedDim}
            >
              <Glass style={styles.roundButton}>
                <Icon name="navigate" size={20} color={COLORS.brand} />
              </Glass>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setMenuOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            style={({ pressed }) => [styles.roundButton, styles.menuButton, pressed && styles.menuPressed]}
          >
            <Icon name="menu" size={24} color={COLORS.onBrand} />
          </Pressable>
        </View>
      </View>

      {walking ? (
        <FadeIn style={styles.bannerSlot} from={-12}>
          <TurnBanner progress={progress} distance={distance} />
        </FadeIn>
      ) : null}

      <View style={styles.body2} pointerEvents="box-none">
        <View
          style={styles.sheetSlot}
          onLayout={(e) => setSheetHeight(Math.round(e.nativeEvent.layout.height))}
        >
          {/* Waits for the intro, then slides up. Re-keyed so a new sheet slides in too. */}
          {showIntro ? null : (
            <FadeIn key={sheetKey} style={styles.sheetSlot} from={60} duration={340}>
              {content}
            </FadeIn>
          )}
        </View>
      </View>

      <Menu
        visible={menuOpen}
        profile={profile}
        onClose={closeMenu}
        onOpen={(section) => {
          // Close the menu first, then open the page once it has slid away.
          setMenuOpen(false);
          setTimeout(() => setProfileSection(section), 240);
        }}
      />
      <ProfileScreen
        section={profileSection}
        profile={profile}
        onClose={() => setProfileSection(null)}
        onSave={updateProfile}
        onPremium={tapPremium}
      />
      {showIntro ? <Intro onDone={onIntroDone} /> : null}
      <StatusBar style="dark" />
    </KeyboardAvoidingView>
  );
}

const shadow = {
  shadowColor: COLORS.brand,
  shadowOpacity: 0.12,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 5,
};

const styles = StyleSheet.create({
  // Walking mode
  bannerSlot: {
    position: 'absolute',
    top: HEADER_BOTTOM,
    left: HEADER.side,
    right: HEADER.side,
    zIndex: 3,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: RADIUS.float,
    backgroundColor: COLORS.brand,
    shadowColor: COLORS.brand,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  bannerIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: {
    fontFamily: FONT.semibold,
    fontSize: 19,
    lineHeight: 24,
    color: COLORS.onBrand,
  },
  bannerSub: {
    marginTop: 2,
    fontFamily: FONT.regular,
    fontSize: 14,
    color: COLORS.onBrand2,
    fontVariant: ['tabular-nums'],
  },
  walkSummary: {
    fontFamily: FONT.semibold,
    fontSize: 30,
    lineHeight: 36,
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  walkActions: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 10,
  },
  flex1: {
    flex: 1,
  },
  googleLink: {
    marginTop: 12,
    alignSelf: 'center',
    paddingVertical: 4,
  },
  googleLinkLabel: {
    fontFamily: FONT.medium,
    fontSize: 14,
    color: COLORS.accent,
    textDecorationLine: 'underline',
  },
  // Saved screen
  walkButton: {
    marginTop: 12,
  },
  walkSub: {
    marginTop: 1,
    fontFamily: FONT.regular,
    fontSize: 14,
    color: COLORS.onBrand2,
    fontVariant: ['tabular-nums'],
  },
  noteLine: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  noteLineText: {
    flexShrink: 1,
    fontFamily: FONT.semibold,
    fontSize: 15,
    color: COLORS.accent,
  },
  details: {
    paddingTop: 10,
    gap: 10,
  },
  list: {
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.tile,
    overflow: 'hidden',
  },
  listGap: {
    marginTop: 10,
  },
  row: {
    minHeight: 58,
    paddingVertical: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rowPressed: {
    backgroundColor: COLORS.tilePressed,
  },
  rowIcon: {
    width: 34,
    alignItems: 'center',
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  rowTitle: {
    fontFamily: FONT.medium,
    fontSize: 16,
    color: COLORS.text,
  },
  rowSub: {
    fontFamily: FONT.regular,
    fontSize: 13,
    color: COLORS.text2,
  },
  rowSubLine: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowChips: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.border,
  },
  foundButton: {
    minHeight: 48,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foundButtonPressed: {
    backgroundColor: COLORS.tile,
  },
  foundLabel: {
    fontFamily: FONT.medium,
    fontSize: 16,
    color: COLORS.text,
  },
  // No paddingBottom here: KeyboardAvoidingView overwrites it. The gap above
  // the home bar lives on body2 instead.
  screen: {
    flex: 1,
    backgroundColor: COLORS.page,
  },
  flexShrink: {
    flexShrink: 1,
  },
  centerText: {
    textAlign: 'center',
  },
  pressedDim: {
    opacity: 0.7,
  },

  // Glass
  glass: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.8)',
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  glassAndroid: {
    backgroundColor: 'rgba(255,255,255,0.92)',
  },

  // Header
  header: {
    position: 'absolute',
    top: TOP,
    left: HEADER.side,
    right: HEADER.side,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 2,
  },
  brand: {
    borderRadius: HEADER.logo * 0.24,
    ...shadow,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  roundButton: {
    width: HEADER.height,
    height: HEADER.height,
    borderRadius: HEADER.height / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuButton: {
    backgroundColor: COLORS.brand,
    ...shadow,
  },
  menuPressed: {
    backgroundColor: COLORS.brandPressed,
  },

  // Map pin
  // The logo with a white outline, so it stands out on the map.
  carPin: {
    padding: 3,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  pinFrame: {
    paddingTop: DROP,
  },
  previewPin: {
    opacity: 0.45,
  },

  // Sheet
  body2: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 10,
    paddingTop: HEADER_BOTTOM,
    paddingBottom: SHEET_GAP,
  },
  sheetSlot: {
    flexShrink: 1,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sheet,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    shadowColor: COLORS.brand,
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -2 },
    elevation: 12,
  },
  sheetTall: {
    flexShrink: 1,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.border,
  },
  handleArea: {
    marginTop: -10,
    paddingTop: 10,
    paddingBottom: 14,
    marginHorizontal: -16,
  },
  handleSpacing: {
    marginBottom: 12,
  },
  hidden: {
    display: 'none',
  },
  sheetTitle: {
    paddingHorizontal: 4,
    gap: 2,
  },
  title: {
    fontFamily: FONT.semibold,
    fontSize: 22,
    color: COLORS.text,
  },
  meta: {
    fontFamily: FONT.regular,
    fontSize: 14,
    color: COLORS.text2,
  },
  heading: {
    fontFamily: FONT.semibold,
    fontSize: 26,
    color: COLORS.text,
  },
  hereLabel: {
    fontFamily: FONT.medium,
    fontSize: 14,
    color: COLORS.text2,
  },
  hereStreet: {
    marginTop: 1,
    fontFamily: FONT.semibold,
    fontSize: 24,
    lineHeight: 30,
    color: COLORS.text,
  },
  hereStreetWaiting: {
    color: COLORS.text2,
  },
  hereMeta: {
    marginTop: 2,
    fontFamily: FONT.regular,
    fontSize: 15,
    color: COLORS.text2,
  },
  gpsChip: {
    marginTop: 14,
    marginLeft: 4,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: COLORS.warningSoft,
  },
  gpsDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.warning,
  },
  gpsLabel: {
    flexShrink: 1,
    fontFamily: FONT.medium,
    fontSize: 13,
    color: COLORS.warning,
  },
  herePlace: {
    paddingHorizontal: 4,
  },
  parkButton: {
    marginTop: 14,
    minHeight: 60,
    borderRadius: RADIUS.card,
    paddingLeft: 20,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.brand,
  },
  parkButtonPressed: {
    backgroundColor: COLORS.brandPressed,
    transform: [{ scale: 0.985 }],
  },
  parkLabel: {
    fontFamily: FONT.semibold,
    fontSize: 20,
    color: COLORS.onBrand,
  },
  parkBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    marginTop: 8,
    fontFamily: FONT.regular,
    fontSize: 16,
    lineHeight: 22,
    color: COLORS.text2,
  },

  // Bento
  smallChip: {
    minWidth: 44,
    height: 34,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  smallChipPressed: {
    backgroundColor: COLORS.brand,
  },
  smallChipLabel: {
    fontFamily: FONT.medium,
    fontSize: 14,
    color: COLORS.text,
  },
  pill: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 15,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillPressed: {
    backgroundColor: COLORS.tilePressed,
  },
  pillLabel: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    color: COLORS.accent,
  },
  countdown: {
    fontFamily: FONT.semibold,
    fontSize: 17,
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  cancel: {
    fontFamily: FONT.medium,
    fontSize: 13,
    color: COLORS.danger,
  },
  noteInput: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 0,
    fontFamily: FONT.medium,
    fontSize: 16,
    color: COLORS.text,
  },
  message: {
    paddingHorizontal: 4,
    fontFamily: FONT.regular,
    fontSize: 14,
    color: COLORS.warning,
  },

  // Buttons
  actions: {
    marginTop: 18,
    gap: 10,
  },
  button: {
    minHeight: 54,
    borderRadius: RADIUS.card,
    paddingHorizontal: 20,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimary: {
    backgroundColor: COLORS.brand,
  },
  buttonPrimaryPressed: {
    backgroundColor: COLORS.brandPressed,
  },
  buttonSecondary: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  buttonSecondaryPressed: {
    backgroundColor: COLORS.tile,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonLabel: {
    fontFamily: FONT.medium,
    fontSize: 17,
    color: COLORS.onBrand,
  },
  buttonLabelSecondary: {
    color: COLORS.text,
  },
  error: {
    marginTop: 12,
    fontFamily: FONT.regular,
    fontSize: 14,
    color: COLORS.danger,
  },

  // Photo viewer
  photoViewer: {
    flex: 1,
    backgroundColor: 'rgba(31,61,52,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  photoFull: {
    width: '100%',
    height: '70%',
    borderRadius: RADIUS.card,
  },
  photoActions: {
    marginTop: 20,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
  },
});
