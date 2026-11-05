import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft, QrCode } from 'lucide-react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { tokens } from '@pawavox/ui';

import { PrimaryButton } from '../components/PrimaryButton';
import { useToast } from '../components/Toast';
import { useStore } from '../store/useStore';

function extractToken(raw: string): string {
  const trimmed = raw.trim();
  try {
    const url = new URL(trimmed);
    const fromQuery = url.searchParams.get('token');
    if (fromQuery) return fromQuery;
    const lastSegment = url.pathname.split('/').filter(Boolean).pop();
    if (lastSegment) return lastSegment;
  } catch {}
  return trimmed;
}

export function ScanCodeScreen() {
  const nav = useNavigation();
  const toast = useToast();
  const joinOrgByToken = useStore((s) => s.joinOrgByToken);
  const [token, setToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const handledRef = useRef(false);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      requestPermission();
    }
  }, [permission]);

  const submit = async (value: string) => {
    const t = extractToken(value);
    if (t.length < 8) {
      toast.show('Code looks too short');
      return;
    }
    if (handledRef.current) return;
    handledRef.current = true;
    setSubmitting(true);
    try {
      const org = await joinOrgByToken(t);
      toast.show(`Joined ${org.name}`);
      nav.goBack();
    } catch (err) {
      toast.show((err as Error).message || "Couldn't redeem code");
      handledRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <Pressable onPress={() => nav.goBack()} className="flex-row items-center px-4 py-3">
        <ChevronLeft size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
        <Text className="font-sans text-[14px] text-paper-dim ml-1">Back</Text>
      </Pressable>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
        className="flex-1"
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 32, alignItems: 'center' }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View
            className="w-[240px] h-[240px] rounded-lg overflow-hidden mt-2 mb-5 border border-steel-edge"
            style={{ backgroundColor: '#1A1A1A' }}
          >
            {permission?.granted ? (
              <CameraView
                style={{ flex: 1 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={({ data }) => {
                  if (!data || submitting || handledRef.current) return;
                  submit(data);
                }}
              />
            ) : (
              <View className="flex-1 items-center justify-center px-6">
                <QrCode size={48} color={tokens.color.paperFaint} strokeWidth={1.2} />
                <Text className="font-sans text-[12px] text-paper-dim text-center mt-3">
                  {permission?.status === 'denied' && !permission.canAskAgain
                    ? 'Camera access is off. Enable it in Settings to scan.'
                    : 'Asking camera permission…'}
                </Text>
              </View>
            )}
          </View>

          <Text className="font-sans-semibold text-[18px] text-paper">Point at the QR code</Text>
          <Text className="font-sans text-[13px] text-paper-dim mt-1.5 text-center">
            Or paste the code from any Pawavox dashboard.
          </Text>

          <TextInput
            value={token}
            onChangeText={setToken}
            placeholder="Paste invite code"
            placeholderTextColor={tokens.color.paperFaint}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!submitting}
            returnKeyType="go"
            onSubmitEditing={() => submit(token)}
            className="mt-5 self-stretch h-12 bg-steel border border-steel-edge rounded-control px-4 text-paper font-mono text-[13px]"
          />

          <View className="self-stretch mt-4">
            <PrimaryButton
              label={submitting ? 'Joining…' : 'Redeem code'}
              onPress={() => submit(token)}
            />
            {submitting ? (
              <View className="items-center mt-3">
                <ActivityIndicator color={tokens.color.paperDim} />
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
