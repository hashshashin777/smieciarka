import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type TextStyle, type StyleProp } from 'react-native';

export function SettingLabel({
  label,
  description,
  style,
}: {
  label: string;
  description: string;
  style: StyleProp<TextStyle>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <View style={styles.row}>
        <Text style={[style, styles.label]}>{label}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={'Informacja: ' + label}
          accessibilityState={{ expanded: open }}
          style={styles.button}
          onPress={() => setOpen(!open)}
        >
          <Text style={styles.icon}>i</Text>
        </TouchableOpacity>
      </View>
      {open && (
        <Text accessibilityLiveRegion="polite" style={styles.tip}>
          {description}
        </Text>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { flexShrink: 1 },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  icon: {
    color: '#047857',
    fontSize: 14,
    fontWeight: '700',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#047857',
    width: 20,
    height: 20,
    lineHeight: 18,
    textAlign: 'center',
  },
  tip: {
    fontSize: 15,
    lineHeight: 22,
    color: '#064E3B',
    backgroundColor: '#ECFDF5',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
  },
});
