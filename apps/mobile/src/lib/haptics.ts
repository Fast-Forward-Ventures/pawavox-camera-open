import * as Haptics from 'expo-haptics';

export const haptics = {
  selection() {
    Haptics.selectionAsync().catch(() => {});
  },
  impact(style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Medium) {
    Haptics.impactAsync(style).catch(() => {});
  },
  success() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
};
