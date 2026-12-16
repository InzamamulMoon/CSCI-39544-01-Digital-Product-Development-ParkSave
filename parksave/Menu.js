import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { COLORS, FONT, RADIUS, TOP } from './theme';
import SectionTitle from './SectionTitle';
import { describeCar, initials } from './profile';
import Icon from './Icons';

// Side menu that slides in from the right over the map.
// Plain grouped lists (no tile grid): the profile row, one lime Premium banner,
// then the roadmap (PRD features 9–16) as "Soon" rows that just say so when tapped.

const SOON = [
  { key: 'history', label: 'Parking history', icon: 'history', soon: true },
  { key: 'share', label: 'Share your spot', icon: 'share', soon: true },
  { key: 'autosave', label: 'Auto-save when I park', icon: 'zap', soon: true },
  { key: 'cars', label: 'Multiple cars', icon: 'car', soon: true },
  { key: 'lotmaps', label: 'Garage & lot maps', icon: 'map', soon: true },
  { key: 'ai', label: 'Read parking signs (AI)', icon: 'scan', soon: true },
];

const SETTINGS = [
  { key: 'notifications', label: 'Notification settings', icon: 'bell', settings: true },
  { key: 'help', label: 'Help & feedback', icon: 'help', soon: true },
];

function RowList({ rows, onPress }) {
  return (
    <View style={styles.list}>
      {rows.map((r, i) => (
        <Pressable
          key={r.key}
          onPress={() => onPress(r)}
          accessibilityRole="button"
          accessibilityLabel={r.soon ? `${r.label}, coming soon` : r.label}
          style={({ pressed }) => [
            styles.row,
            i < rows.length - 1 && styles.rowDivider,
            pressed && styles.rowPressed,
          ]}
        >
          <Icon name={r.icon} size={20} color={COLORS.accent} />
          <Text style={styles.rowLabel} numberOfLines={1}>
            {r.label}
          </Text>
          {r.soon ? <SoonBadge /> : <Icon name="chevron" size={20} color={COLORS.text2} />}
        </Pressable>
      ))}
    </View>
  );
}

function SoonBadge() {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeLabel}>Soon</Text>
    </View>
  );
}

export default function Menu({ visible, profile, onClose, onOpen }) {
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(360, Math.round(width * 0.86));
  // Stays rendered after `visible` turns false until the slide-out finishes.
  const [settled, setSettled] = useState(!visible);
  const [toast, setToast] = useState('');
  const progress = useState(() => new Animated.Value(0))[0];
  const toastTimer = useRef(null);

  // Slide in when opened; slide out, then unmount, when closed.
  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? 280 : 220,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (!finished) return;
      if (visible) {
        setSettled(false);
      } else {
        setSettled(true);
        setToast('');
      }
    });
    return () => anim.stop();
  }, [visible, progress]);

  // Android back button closes the menu.
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  if (!visible && settled) return null;

  const showSoon = (label) => {
    setToast(`${label} is coming soon.`);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  };

  const press = (item) => {
    if (item.soon) showSoon(item.label);
    else if (item.settings) Linking.openSettings();
    else if (item.open) onOpen(item.open);
  };

  const name = profile.name.trim();
  const letters = initials(name);
  const carName = describeCar(profile.car);

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [panelWidth, 0] });

  return (
    <View style={[StyleSheet.absoluteFill, styles.layer]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
        />
      </Animated.View>

      <Animated.View
        style={[styles.panel, { width: panelWidth, transform: [{ translateX }] }]}
        accessibilityViewIsModal
      >
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.topRow}>
            <Text style={styles.heading} accessibilityRole="header">
              Menu
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close menu"
              hitSlop={8}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            >
              <Icon name="close" size={20} color={COLORS.text} />
            </Pressable>
          </View>

          {/* You */}
          <Pressable
            onPress={() => onOpen('profile')}
            accessibilityRole="button"
            accessibilityLabel={name ? `Profile, ${name}` : 'Set up your profile'}
            style={({ pressed }) => [styles.userCard, pressed && styles.userCardPressed]}
          >
            <View style={styles.avatar}>
              {letters ? (
                <Text style={styles.avatarLetters}>{letters}</Text>
              ) : (
                <Icon name="user" size={20} color={COLORS.onBrand} />
              )}
            </View>
            <View style={styles.userText}>
              <Text style={styles.userName} numberOfLines={1}>
                {name || 'Set up your profile'}
              </Text>
              <Text style={styles.userSub} numberOfLines={1}>
                {carName || 'Add your name and car'}
              </Text>
            </View>
            <Icon name="chevron" size={20} color={COLORS.onBrand2} />
          </Pressable>

          {/* The one highlighted item, in the deck's lime */}
          <Pressable
            onPress={() => onOpen('premium')}
            accessibilityRole="button"
            accessibilityLabel="ParkSave Premium, 1 dollar 99 a month"
            style={({ pressed }) => [styles.premium, pressed && styles.premiumPressed]}
          >
            <Icon name="star" size={24} color={COLORS.onLime} />
            <View style={styles.userText}>
              <Text style={styles.premiumTitle}>ParkSave Premium</Text>
              <Text style={styles.premiumSub} numberOfLines={1}>
                $1.99/mo · history, more cars, sharing
              </Text>
            </View>
            <Icon name="chevron" size={20} color={COLORS.onLime} />
          </Pressable>

          <SectionTitle style={styles.sectionGap}>Coming soon</SectionTitle>
          <RowList rows={SOON} onPress={press} />

          <SectionTitle style={styles.sectionGap}>Settings</SectionTitle>
          <RowList rows={SETTINGS} onPress={press} />

        </ScrollView>

        {toast ? (
          <View style={styles.toast} accessibilityLiveRegion="polite">
            <Text style={styles.toastLabel}>{toast}</Text>
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  premium: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.lime,
  },
  premiumPressed: {
    opacity: 0.85,
  },
  premiumTitle: {
    fontFamily: FONT.semibold,
    fontSize: 16,
    color: COLORS.onLime,
  },
  premiumSub: {
    fontFamily: FONT.regular,
    fontSize: 13,
    color: COLORS.onLime,
  },
  sectionGap: {
    marginTop: 8,
  },
  // Above the floating header (zIndex 2) and its shadows (Android elevation).
  layer: {
    zIndex: 10,
    elevation: 20,
  },
  backdrop: {
    backgroundColor: 'rgba(31,61,52,0.35)',
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.sheet,
    borderBottomLeftRadius: RADIUS.sheet,
    shadowColor: COLORS.brand,
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: -4, height: 0 },
    elevation: 16,
  },
  content: {
    paddingTop: TOP,
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 4,
  },
  heading: {
    fontFamily: FONT.semibold,
    fontSize: 26,
    color: COLORS.text,
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: COLORS.tilePressed,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.brand,
  },
  userCardPressed: {
    backgroundColor: COLORS.brandPressed,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetters: {
    fontFamily: FONT.semibold,
    fontSize: 16,
    color: COLORS.onBrand,
  },
  userText: {
    flex: 1,
    gap: 2,
  },
  userName: {
    fontFamily: FONT.semibold,
    fontSize: 17,
    color: COLORS.onBrand,
  },
  userSub: {
    fontFamily: FONT.regular,
    fontSize: 14,
    color: COLORS.onBrand2,
  },
  list: {
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.tile,
    overflow: 'hidden',
  },
  row: {
    minHeight: 54,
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
  rowLabel: {
    flex: 1,
    fontFamily: FONT.regular,
    fontSize: 16,
    color: COLORS.text,
  },
  badge: {
    height: 22,
    paddingHorizontal: 8,
    borderRadius: RADIUS.tag,
    backgroundColor: COLORS.limeSoft,
    justifyContent: 'center',
  },
  badgeLabel: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    color: COLORS.onLime,
  },
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 32,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.brand,
  },
  toastLabel: {
    fontFamily: FONT.medium,
    fontSize: 15,
    color: COLORS.onBrand,
    textAlign: 'center',
  },
});
