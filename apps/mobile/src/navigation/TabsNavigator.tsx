import React from 'react';
import { Platform } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Video, FolderOpen, Settings as SettingsIcon } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { CaptureScreen } from '../screens/CaptureScreen';
import { VaultScreen } from '../screens/VaultScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

export type TabsParamList = {
  Record: undefined;
  Vault: undefined;
  Settings: undefined;
};

const Tab = createBottomTabNavigator<TabsParamList>();

export function TabsNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: tokens.color.ink,
          borderTopColor: tokens.color.steelEdge,
          borderTopWidth: 0.5,
          height: Platform.OS === 'ios' ? 84 : 64,
          paddingTop: 8,
          paddingBottom: Platform.OS === 'ios' ? 28 : 8,
        },
        tabBarLabelStyle: {
          fontFamily: tokens.font.sansMedium,
          fontSize: 11,
          letterSpacing: 0.2,
        },
        tabBarActiveTintColor: tokens.color.paper,
        tabBarInactiveTintColor: tokens.color.paperDim,
        tabBarIcon: ({ color, size }) => {
          const props = { color, size: size ?? 22, strokeWidth: 1.5 };
          if (route.name === 'Record') return <Video {...props} />;
          if (route.name === 'Vault') return <FolderOpen {...props} />;
          return <SettingsIcon {...props} />;
        },
      })}
    >
      <Tab.Screen name="Record" component={CaptureScreen} />
      <Tab.Screen name="Vault" component={VaultScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}
