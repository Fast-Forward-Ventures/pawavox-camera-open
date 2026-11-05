import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const SOUND_FILE = 'notification.wav';

const NOTIFICATION_ASSET = require('../../assets/sounds/notification.wav');
export const ANDROID_CHANNEL_ID = 'pawavox-default';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function setUpNotifications(): Promise<{
  granted: boolean;
  expoPushToken?: string;
}> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Pawavox',
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: SOUND_FILE,
      vibrationPattern: [0, 120, 80, 120],
      lightColor: '#FAFAFA',
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') return { granted: false };

  let expoPushToken: string | undefined;
  try {
    const t = await Notifications.getExpoPushTokenAsync();
    expoPushToken = t.data;
  } catch {}

  return { granted: true, expoPushToken };
}

export async function playNotificationSound() {
  try {
    await setAudioModeAsync({ playsInSilentMode: true });
  } catch {}
  const player = createAudioPlayer(NOTIFICATION_ASSET);
  player.play();
  setTimeout(() => {
    try {
      player.remove();
    } catch {}
  }, 2000);
}

export async function scheduleBackgroundChime(seconds = 5) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Pawavox',
      body: 'Background notification with custom sound.',
      sound: SOUND_FILE,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
    },
  });
}
