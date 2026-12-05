import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { palette } from '@/constants/theme';

const TRACK_W = 50;
const TRACK_H = 30;
const KNOB = 24;
const PAD = 3;

/**
 * On/off switch drawn in JS (same look on iOS and Android, and it centres in a row
 * like any other view — the native Switch sat at the top of flex rows).
 */
export default function Toggle({
  value,
  onValueChange,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel?: string;
}) {
  const pos = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(pos, { toValue: value ? 1 : 0, duration: 160, useNativeDriver: false }).start();
  }, [value, pos]);

  const translateX = pos.interpolate({ inputRange: [0, 1], outputRange: [0, TRACK_W - KNOB - PAD * 2] });
  const backgroundColor = pos.interpolate({ inputRange: [0, 1], outputRange: ['#C9C5D6', '#0E9F6E'] });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onValueChange(!value);
      }}
    >
      <Animated.View style={[styles.track, { backgroundColor }]}>
        <Animated.View style={[styles.knob, { transform: [{ translateX }] }]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    padding: PAD,
    justifyContent: 'center',
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: palette.white,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
