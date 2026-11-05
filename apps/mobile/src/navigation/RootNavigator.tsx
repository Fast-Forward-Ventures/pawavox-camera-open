import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { TabsNavigator } from './TabsNavigator';
import { RecoveryPhraseScreen } from '../screens/RecoveryPhraseScreen';
import { ScanCodeScreen } from '../screens/ScanCodeScreen';
import { RecordingDetailScreen } from '../screens/RecordingDetailScreen';
import { AboutScreen } from '../screens/AboutScreen';
import { ExportKeysScreen } from '../screens/ExportKeysScreen';
import { PinSetupScreen } from '../screens/PinSetupScreen';
import { OrganisationDetailScreen } from '../screens/OrganisationDetailScreen';
import { RestoreRecoveryScreen } from '../screens/RestoreRecoveryScreen';
import type { Recording } from '../store/useStore';

export type RootStackParamList = {
  Tabs: undefined;
  RecoveryPhrase: undefined;
  ScanCode: undefined;
  RecordingDetail: { recording: Recording };
  About: undefined;
  ExportKeys: undefined;
  PinSetup: undefined;
  OrganisationDetail: { orgId: string };
  RestoreRecovery: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#0A0A0A' },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="Tabs" component={TabsNavigator} />
      <Stack.Screen name="RecoveryPhrase" component={RecoveryPhraseScreen} />
      <Stack.Screen name="ScanCode" component={ScanCodeScreen} />
      <Stack.Screen name="RecordingDetail" component={RecordingDetailScreen} />
      <Stack.Screen name="About" component={AboutScreen} />
      <Stack.Screen name="ExportKeys" component={ExportKeysScreen} />
      <Stack.Screen name="PinSetup" component={PinSetupScreen} />
      <Stack.Screen name="OrganisationDetail" component={OrganisationDetailScreen} />
      <Stack.Screen name="RestoreRecovery" component={RestoreRecoveryScreen} />
    </Stack.Navigator>
  );
}
