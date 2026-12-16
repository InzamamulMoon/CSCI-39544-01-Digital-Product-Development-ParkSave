import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS, FONT, RADIUS } from './theme';
import SectionTitle from './SectionTitle';
import Icon from './Icons';
import { initials } from './profile';

const CAR_COLORS = ['Black', 'White', 'Silver', 'Gray', 'Blue', 'Red', 'Green'];
const PREMIUM_PERKS = [
  'Parking history',
  'Multiple cars',
  'Share your spot with a friend',
  'Unlimited reminders, no ads',
];

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  autoCapitalize = 'words',
  maxLength = 40,
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.text2}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        maxLength={maxLength}
        returnKeyType="done"
        accessibilityLabel={label}
      />
    </View>
  );
}

// The form lives in its own component so it starts fresh from the saved
// profile every time the page opens.
const TITLES = { profile: 'Profile', car: 'My car', premium: 'Premium' };

function ProfileForm({ section, profile, onClose, onSave, onPremium }) {
  const [name, setName] = useState(profile.name);
  const [car, setCar] = useState(profile.car);
  const [interested, setInterested] = useState(false);
  const setCarField = (key) => (value) => setCar((c) => ({ ...c, [key]: value }));

  const close = () => {
    onSave({
      name: name.trim(),
      car: {
        make: car.make.trim(),
        model: car.model.trim(),
        color: car.color,
        plate: car.plate.trim().toUpperCase(),
      },
    });
    onClose();
  };

  const letters = initials(name);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.topBar}>
        <Text style={styles.title} accessibilityRole="header">
          {TITLES[section]}
        </Text>
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Save and close"
          hitSlop={12}
          style={({ pressed }) => [styles.done, pressed && styles.donePressed]}
        >
          <Text style={styles.doneLabel}>Done</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {section === 'profile' ? (
          <View style={styles.avatarRow}>
            <View style={styles.avatar}>
              {letters ? (
                <Text style={styles.avatarLetters}>{letters}</Text>
              ) : (
                <PersonGlyph size={30} color={COLORS.onBrand} />
              )}
            </View>
            <View style={styles.flex}>
              <Field
                label="Your name"
                value={name}
                onChangeText={setName}
                placeholder="Add your name"
              />
            </View>
          </View>
        ) : null}

        {section !== 'premium' ? (
          <>
            <SectionTitle style={styles.section}>
              {section === 'profile' ? 'My car' : 'Car details'}
            </SectionTitle>
            <View style={styles.card}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Field
                    label="Make"
                    value={car.make}
                    onChangeText={setCarField('make')}
                    placeholder="Add make"
                  />
                </View>
                <View style={styles.flex}>
                  <Field
                    label="Model"
                    value={car.model}
                    onChangeText={setCarField('model')}
                    placeholder="Add model"
                  />
                </View>
              </View>
              <Field
                label="License plate"
                value={car.plate}
                onChangeText={setCarField('plate')}
                placeholder="Add plate"
                autoCapitalize="characters"
                maxLength={10}
              />
              <Text style={styles.fieldLabel}>Color</Text>
              <View style={styles.chipRow}>
                {CAR_COLORS.map((c) => {
                  const selected = car.color === c;
                  return (
                    <Pressable
                      key={c}
                      onPress={() => setCarField('color')(selected ? '' : c)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${c} car`}
                      style={[styles.chip, selected && styles.chipSelected]}
                    >
                      <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
                        {c}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <Text style={styles.hint}>
              Your car shows on the map pin and the parking screen, so it&apos;s easy to spot.
            </Text>
          </>
        ) : null}

        {section === 'premium' ? (
          <View style={[styles.card, styles.premium, styles.premiumTop]}>
            <View style={styles.premiumHeader}>
              <Text style={styles.premiumTitle}>ParkSave Premium</Text>
              <Text style={styles.price}>$1.99/mo</Text>
            </View>
            {PREMIUM_PERKS.map((perk) => (
              <View key={perk} style={styles.perk}>
                <Icon name="check" size={16} color={COLORS.accent} weight={2} />
                <Text style={styles.perkText}>{perk}</Text>
              </View>
            ))}
            <Pressable
              onPress={() => {
                if (!interested) onPremium();
                setInterested(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={interested ? "You're on the list for Premium" : 'Try Premium'}
              style={({ pressed }) => [
                styles.button,
                interested && styles.buttonDone,
                pressed && !interested && styles.buttonPressed,
              ]}
            >
              <Text style={[styles.buttonLabel, interested && styles.buttonLabelDone]}>
                {interested ? "You're on the list" : 'Try Premium'}
              </Text>
            </Pressable>
            {interested ? (
              <Text style={styles.note} accessibilityLiveRegion="polite">
                Thanks! Premium is coming soon. We&apos;ll let you know when it&apos;s ready.
              </Text>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.footer}>
          Your parking spots and car details stay on this phone. No account needed.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// A simple person icon (head + shoulders), used when there's no name yet.
export function PersonGlyph({ size = 22, color = COLORS.text }) {
  const head = size * 0.42;
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      <View style={{ width: head, height: head, borderRadius: head / 2, backgroundColor: color }} />
      <View
        style={{
          marginTop: size * 0.08,
          width: size * 0.8,
          height: size * 0.42,
          borderTopLeftRadius: size * 0.4,
          borderTopRightRadius: size * 0.4,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export default function ProfileScreen({ section, profile, onClose, onSave, onPremium }) {
  const visible = Boolean(section);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      onRequestClose={onClose}
    >
      {visible ? (
        <ProfileForm
          section={section}
          profile={profile}
          onClose={onClose}
          onSave={onSave}
          onPremium={onPremium}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  hint: {
    marginTop: 10,
    paddingHorizontal: 4,
    fontFamily: FONT.regular,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text2,
  },
  premiumTop: {
    marginTop: 8,
  },
  screen: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 20 : 16,
    paddingBottom: 8,
  },
  title: {
    fontFamily: FONT.regular,
    fontSize: 28,
    color: COLORS.text,
  },
  done: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donePressed: {
    backgroundColor: COLORS.brandPressed,
  },
  doneLabel: {
    fontFamily: FONT.medium,
    fontSize: 16,
    color: COLORS.onBrand,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  avatarRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 14,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  avatarLetters: {
    fontFamily: FONT.semibold,
    fontSize: 24,
    color: COLORS.onBrand,
  },
  section: {
    marginTop: 28,
    marginBottom: 10,
  },
  card: {
    backgroundColor: COLORS.tile,
    borderRadius: RADIUS.card,
    padding: 16,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  field: {
    marginBottom: 10,
  },
  fieldLabel: {
    fontFamily: FONT.medium,
    fontSize: 14,
    color: COLORS.text2,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    fontFamily: FONT.regular,
    fontSize: 17,
    color: COLORS.text,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: {
    backgroundColor: COLORS.brand,
  },
  chipLabel: {
    fontFamily: FONT.medium,
    fontSize: 16,
    color: COLORS.text,
  },
  chipLabelSelected: {
    color: COLORS.onBrand,
  },
  premium: {
    borderWidth: 1.5,
    borderColor: COLORS.accent,
  },
  premiumHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  premiumTitle: {
    fontFamily: FONT.semibold,
    fontSize: 20,
    color: COLORS.text,
  },
  price: {
    fontFamily: FONT.medium,
    fontSize: 16,
    color: COLORS.accent,
  },
  perk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 3,
  },
  perkText: {
    fontFamily: FONT.regular,
    fontSize: 16,
    color: COLORS.text,
  },
  button: {
    marginTop: 14,
    minHeight: 52,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: {
    backgroundColor: COLORS.brandPressed,
  },
  buttonDone: {
    backgroundColor: COLORS.surface,
  },
  buttonLabel: {
    fontFamily: FONT.medium,
    fontSize: 17,
    color: COLORS.onBrand,
  },
  buttonLabelDone: {
    color: COLORS.accent,
  },
  note: {
    marginTop: 10,
    fontFamily: FONT.regular,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text2,
  },
  footer: {
    marginTop: 28,
    fontFamily: FONT.regular,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text2,
    textAlign: 'center',
  },
});
