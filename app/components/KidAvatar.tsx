import { Pressable, StyleSheet, View } from "react-native";
import { AppText, Avatar } from "@/components/ui";
import { colors, palette, radii, shadows, spacing } from "@/constants/theme";
import { capitalizeWords } from "../utils/textUtils";

interface KidAvatarProps {
  item: { avatar: string; name: string };
  selected?: boolean;
  /** Kid is (jointly) leading the current challenge. */
  crowned?: boolean;
  onPress?: () => void;
  challengeStars?: number;
  bonusCount?: number;
  penaltyCount?: number;
  /** Pastel card colour; a matching circle decorates the card's corner. */
  tint?: { main: string; soft: string };
}

export default function KidAvatar({
  item,
  selected,
  crowned = false,
  onPress,
  challengeStars = 0,
  bonusCount = 0,
  penaltyCount = 0,
  tint,
}: KidAvatarProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        tint && { backgroundColor: tint.soft },
        selected && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      {tint ? (
        <>
          <View pointerEvents="none" style={[styles.cornerCircle, { backgroundColor: tint.main }]} />
          <View pointerEvents="none" style={[styles.cornerRing, { borderColor: tint.main }]} />
        </>
      ) : null}
      <Avatar emoji={item.avatar} size="md" selected={selected} crowned={crowned} style={styles.avatar} />

      <AppText variant="caption" align="center" numberOfLines={1} style={styles.name}>
        {capitalizeWords(item.name)}
      </AppText>

      <AppText variant="caption" align="center" numberOfLines={1} style={styles.stars}>
        {`⭐ ${challengeStars}`}
      </AppText>

      {bonusCount > 0 || penaltyCount > 0 ? (
        <View style={styles.metaRow}>
          {bonusCount > 0 ? (
            <AppText variant="caption" color="textMuted">{`🎁 ${bonusCount}`}</AppText>
          ) : null}
          {penaltyCount > 0 ? (
            <AppText variant="caption" color="textMuted">{`⚠️ ${penaltyCount}`}</AppText>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    gap: 2,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.lg,
    backgroundColor: colors.card,
    width: 86,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
    ...shadows.sm,
  },
  selected: {
    backgroundColor: palette.accentSoft,
    borderColor: palette.accent,
  },
  cornerCircle: {
    position: "absolute",
    top: -18,
    right: -18,
    width: 42,
    height: 42,
    borderRadius: 21,
    opacity: 0.25,
  },
  cornerRing: {
    position: "absolute",
    bottom: -14,
    left: -14,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    opacity: 0.25,
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
  // Room for the leader's crown, kept on every card so they line up.
  avatar: { marginTop: 20, marginBottom: spacing.xs },
  name: { maxWidth: 76, fontWeight: "700", color: colors.text },
  stars: { fontWeight: "800", color: "#9A6400" },
  metaRow: { flexDirection: "row", gap: spacing.sm },
});
