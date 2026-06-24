import React from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {createStackNavigator} from '@react-navigation/stack';
import 'react-native-gesture-handler';
import GoogleDriveApp from './drive';
import EncryptionScreen from './encryption';
import {GestureHandlerRootView} from 'react-native-gesture-handler';

const Stack = createStackNavigator();

const HomeScreen = ({navigation}: any) => (
  <View style={styles.container}>
    <TouchableOpacity
      style={styles.button}
      onPress={() => navigation.navigate('Drive')}>
      <Text style={styles.buttonText}>Go to Drive</Text>
    </TouchableOpacity>

    <TouchableOpacity
      style={styles.button}
      onPress={() => navigation.navigate('Device')}>
      <Text style={styles.buttonText}>Go to Device</Text>
    </TouchableOpacity>
  </View>
);

export default function App() {
  return (
    <GestureHandlerRootView>
      <NavigationContainer>
    
        <Stack.Navigator initialRouteName="Home">
        
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="Drive" component={GoogleDriveApp} />
          <Stack.Screen name="Device" component={EncryptionScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  button: {
    backgroundColor: '#5A9FD4',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginVertical: 10,
    width: 200,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  buttonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '600',
  },
});