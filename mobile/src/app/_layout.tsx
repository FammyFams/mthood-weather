import { NativeTabs } from 'expo-router/native-tabs';
import { StatusBar } from 'expo-status-bar';
import { WeatherProvider } from '../weather';
import { colors } from '../ui';

export default function Layout() {
  return (
    <WeatherProvider>
      <StatusBar style="light" />
      <NativeTabs tintColor={colors.forest} backgroundColor={colors.snow} disableTransparentOnScrollEdge>
        <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf="mountain.2.fill" md="landscape" />
          <NativeTabs.Trigger.Label>Compare</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="resorts" disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf="figure.skiing.downhill" md="downhill_skiing" />
          <NativeTabs.Trigger.Label>Resorts</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="forecast" disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf="cloud.snow.fill" md="weather_snowy" />
          <NativeTabs.Trigger.Label>Forecast</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="cams" disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf="video.fill" md="videocam" />
          <NativeTabs.Trigger.Label>Cams</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="roads" disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf="car.fill" md="directions_car" />
          <NativeTabs.Trigger.Label>Roads</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </WeatherProvider>
  );
}
