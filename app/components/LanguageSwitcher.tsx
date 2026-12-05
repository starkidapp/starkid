import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from "react-native";
import { AppText } from "@/components/ui";
import { AppLocale } from "@/lib/i18n";
import { colors, palette, radii, shadows, spacing } from "@/constants/theme";
import { useLocale } from "../context/LocaleContext";

// Each language is written in its own script so anyone can find theirs.
const OPTIONS: { locale: AppLocale; label: string }[] = [
  { locale: "en", label: "English" },
  { locale: "ar", label: "العربية" },
  { locale: "ml", label: "മലയാളം" },
];

const MENU_WIDTH = 200;
const EDGE = spacing.lg;

type Anchor = { x: number; y: number; width: number; height: number };

/** Compact language button; tapping it opens a popup list of languages. */
export default function LanguageSwitcher({ style }: { style?: ViewStyle }) {
  const { locale, setLocale } = useLocale();
  const { width: screenWidth } = useWindowDimensions();
  const triggerRef = useRef<View>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  const current = OPTIONS.find((o) => o.locale === locale) ?? OPTIONS[0];

  const open = () => {
    Haptics.selectionAsync().catch(() => {});
    triggerRef.current?.measureInWindow((x, y, width, height) =>
      setAnchor({ x, y, width, height }),
    );
  };
  const close = () => setAnchor(null);

  const choose = (next: AppLocale) => {
    close();
    if (next === locale) return;
    Haptics.selectionAsync().catch(() => {});
    setLocale(next);
  };

  // Open the menu under the button, lined up with whichever edge of the
  // screen the button sits nearer, and never past the screen edges.
  let menuLeft = 0;
  if (anchor) {
    const nearRight = anchor.x + anchor.width / 2 > screenWidth / 2;
    menuLeft = nearRight ? anchor.x + anchor.width - MENU_WIDTH : anchor.x;
    menuLeft = Math.max(EDGE, Math.min(menuLeft, screenWidth - MENU_WIDTH - EDGE));
  }

  return (
    <>
      <Pressable
        ref={triggerRef}
        onPress={open}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={current.label}
        accessibilityState={{ expanded: !!anchor }}
        style={({ pressed }) => [styles.trigger, style, pressed && styles.pressed]}
      >
        <Ionicons name="globe-outline" size={18} color={colors.primary} />
        <AppText variant="bodyStrong" color={colors.text}>
          {current.label}
        </AppText>
        <Ionicons
          name={anchor ? "chevron-up" : "chevron-down"}
          size={16}
          color={colors.textMuted}
        />
      </Pressable>

      <Modal
        visible={!!anchor}
        transparent
        animationType="fade"
        onRequestClose={close}
        statusBarTranslucent
      >
        <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close" />
        {anchor && (
          <View
            accessibilityRole="radiogroup"
            style={[
              styles.menu,
              { top: anchor.y + anchor.height + spacing.sm, left: menuLeft },
            ]}
          >
            {OPTIONS.map((option, i) => {
              const selected = option.locale === locale;
              return (
                <Pressable
                  key={option.locale}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={option.label}
                  onPress={() => choose(option.locale)}
                  style={({ pressed }) => [
                    styles.item,
                    i > 0 && styles.itemDivider,
                    selected && styles.itemSelected,
                    pressed && styles.itemPressed,
                  ]}
                >
                  <AppText
                    variant="bodyStrong"
                    color={selected ? colors.primary : colors.text}
                  >
                    {option.label}
                  </AppText>
                  {selected && (
                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: palette.primarySoft,
    ...shadows.sm,
  },
  pressed: { opacity: 0.6 },
  backdrop: { ...StyleSheet.absoluteFillObject },
  menu: {
    position: "absolute",
    width: MENU_WIDTH,
    // Keep the list layout the same in Arabic (RTL) mode too.
    direction: "ltr",
    paddingVertical: 4,
    borderRadius: radii.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: palette.primarySoft,
    ...shadows.md,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    marginHorizontal: 4,
    borderRadius: radii.sm,
  },
  itemDivider: { marginTop: 2 },
  itemSelected: { backgroundColor: palette.primarySoft },
  itemPressed: { opacity: 0.6 },
});
