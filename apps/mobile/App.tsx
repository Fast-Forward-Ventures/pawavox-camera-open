import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { StyleSheet, Text, View } from 'react-native';
import {
  useFonts as useGeist,
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
} from '@expo-google-fonts/geist';
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_700Bold,
} from '@expo-google-fonts/jetbrains-mono';
import { tokens } from '@pawavox/ui';

import { RootNavigator } from './src/navigation/RootNavigator';
import { ToastProvider } from './src/components/Toast';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { setUpNotifications } from './src/lib/notifications';
import { ensureIdentity } from './src/lib/identity';
import { api } from './src/lib/api';
import { useStore } from './src/store/useStore';
import { isPinSet } from './src/lib/pin';
import { PinLockScreen } from './src/screens/PinLockScreen';
import { hasSeenOnboarding, markOnboardingSeen } from './src/lib/onboarding';
import { OnboardingScreen } from './src/screens/OnboardingScreen';

const navTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    background: tokens.color.ink,
    card: tokens.color.ink,
    text: tokens.color.paper,
    border: tokens.color.steelEdge,
    primary: tokens.color.paper,
    notification: tokens.color.record,
  },
};

const TextAny = Text as { defaultProps?: { style?: object } };
TextAny.defaultProps = TextAny.defaultProps || {};
TextAny.defaultProps.style = { fontFamily: tokens.font.sans, color: tokens.color.paper };

export default function App() {
  useGeist({
    Geist: Geist_400Regular,
    'Geist-Medium': Geist_500Medium,
    'Geist-SemiBold': Geist_600SemiBold,
    JetBrainsMono: JetBrainsMono_400Regular,
    'JetBrainsMono-Bold': JetBrainsMono_700Bold,
  });

  const [pinChecked, setPinChecked] = useState(false);
  const [locked, setLocked] = useState(false);
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    hasSeenOnboarding().then((seen) => {
      setShowOnboarding(!seen);
      setOnboardingChecked(true);
    });
  }, []);

  const dismissOnboarding = () => {
    setShowOnboarding(false);
    markOnboardingSeen().catch(() => {});
  };

  useEffect(() => {
    isPinSet().then((set) => {
      setLocked(set);
      setPinChecked(true);
    });
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background' || next === 'inactive') {
        isPinSet().then((set) => {
          if (set) setLocked(true);
        });
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const unsub = useStore.getState().initConnectivity();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        useStore.getState().syncPending().catch(() => {});
      }
    });
    return () => {
      unsub();
      sub.remove();
    };
  }, []);

  useEffect(() => {
    setUpNotifications().catch(() => {});
    (async () => {
      try {
        await ensureIdentity();
        await api('/v1/devices/register', { method: 'POST', body: {} });
        const store = useStore.getState();
        await Promise.all([
          store.refreshOrgs(),
          store.refreshRecordings(),
          store.hydrateRecoveryFlag(),
        ]);
        store.requeueStuck();
        store.syncPending().catch(() => {});
      } catch {}
    })();
  }, []);

  return (
    <ErrorBoundary>
      <GestureHandlerRootView className="flex-1 bg-ink">
        <SafeAreaProvider>
          <StatusBar style="light" />
          <NavigationContainer theme={navTheme}>
            <ToastProvider>
              <RootNavigator />
            </ToastProvider>
          </NavigationContainer>
          <StealthOverlay />
          {pinChecked && locked ? (
            <View style={StyleSheet.absoluteFill}>
              <PinLockScreen onUnlock={() => setLocked(false)} />
            </View>
          ) : null}
          {onboardingChecked && showOnboarding ? (
            <View style={StyleSheet.absoluteFill}>
              <OnboardingScreen onDone={dismissOnboarding} />
            </View>
          ) : null}
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

function StealthOverlay() {
  const active = useStore((s) => s.stealthActive);
  if (!active) return null;
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: tokens.color.ink, opacity: 0.96 },
      ]}
    />
  );
}
