// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React from 'react';
import {DarkTheme, NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import Sources, {SourceSearch} from '../screens/Sources';
import type {AppRoutes} from '../navigation/types';
const Stack = createNativeStackNavigator<AppRoutes>();
export default function Shell() {
  return (
    <NavigationContainer theme={DarkTheme}>
      <Stack.Navigator screenOptions={{headerShown: false}}>
        <Stack.Screen name="Sources" component={Sources} />
        <Stack.Screen name="SourceSearch" component={SourceSearch} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
