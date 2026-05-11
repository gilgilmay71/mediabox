import 'react-native-url-polyfill/auto';
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AppContext } from './src/context/AppContext';
import { useSupabase } from './src/hooks/useSupabase';

// ── Screens — TODAS ACTIVAS ──
import HomeScreen    from './src/screens/HomeScreen';
import AdminScreen   from './src/screens/AdminScreen';
import CatalogScreen from './src/screens/CatalogScreen';
import DetailScreen  from './src/screens/DetailScreen';
import MusicScreen   from './src/screens/MusicScreen';
import PlayerScreen  from './src/screens/PlayerScreen';
import YoutubeScreen from './src/screens/YoutubeScreen';
import PodcastScreen from './src/screens/PodcastScreen';
import IptvScreen    from './src/screens/IptvScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  const { deviceId, settings, isReady, saveState } = useSupabase({
    onRemoteCommand: (cmd) => {
      console.log('[RemoteControl]', cmd.command, cmd.payload);
    },
  });

  return (
    <AppContext.Provider value={{ deviceId, settings, isReady, saveState }}>
      <NavigationContainer>
        <Stack.Navigator
          screenOptions={{
            headerShown:       false,
            animation:         'fade',
            animationDuration: 180,
            contentStyle:      { backgroundColor: '#0A0A0A' },
          }}
        >
          <Stack.Screen name="Home"    component={HomeScreen}    />
          <Stack.Screen name="Movies"  component={CatalogScreen} initialParams={{ type: 'movie' }} />
          <Stack.Screen name="Series"  component={CatalogScreen} initialParams={{ type: 'tv'    }} />
          <Stack.Screen name="Detail"  component={DetailScreen}  />
          <Stack.Screen name="Music"   component={MusicScreen}   />
          <Stack.Screen name="Player"  component={PlayerScreen}  />
          <Stack.Screen name="Youtube" component={YoutubeScreen} />
          <Stack.Screen name="Podcast" component={PodcastScreen} />
          <Stack.Screen name="Iptv"    component={IptvScreen}    />
          <Stack.Screen name="Admin"   component={AdminScreen}   />
        </Stack.Navigator>
      </NavigationContainer>
    </AppContext.Provider>
  );
}
