import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { tokens } from '@pawavox/ui';

type Props = { children: React.ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('App crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: tokens.color.ink, paddingTop: 64 }}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 24 }}>
          <Text style={{ color: tokens.color.error, fontSize: 18, fontWeight: '600' }}>
            App crashed
          </Text>
          <Text style={{ color: tokens.color.paper, marginTop: 12, fontSize: 14 }}>
            {this.state.error.message}
          </Text>
          <Text
            style={{
              color: tokens.color.paperDim,
              marginTop: 16,
              fontSize: 12,
              fontFamily: 'Courier',
            }}
          >
            {this.state.error.stack}
          </Text>
        </ScrollView>
      </View>
    );
  }
}
