import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONT } from './theme';

// Section heading with a thin lime bar, the same detail as the pitch deck's
// slide titles, so the app and the slides read as one brand.
export default function SectionTitle({ children, style }) {
  return (
    <View style={[styles.row, style]}>
      <View style={styles.bar} />
      <Text style={styles.label} accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 2,
  },
  bar: {
    width: 4,
    height: 18,
    borderRadius: 1,
    backgroundColor: COLORS.lime,
  },
  label: {
    fontFamily: FONT.semibold,
    fontSize: 16,
    color: COLORS.text,
  },
});
