import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import { requireNativeViewManager, requireOptionalNativeModule } from 'expo-modules-core';

type Division = { axis: 'vertical' | 'horizontal'; start: number; end: number; span: number };
type Geometry = Division | { axis: 'none' };
type GeometryProps = ViewProps & { onGeometryChange: (event: NativeSyntheticEvent<Geometry>) => void };
const GeometryContext = createContext<Division | null>(null);
const moduleName = Platform.OS === 'android' ? 'ZfAlarm' : Platform.OS === 'ios' ? 'ZfAlarmIos' : null;
const nativeModule = moduleName
  ? requireOptionalNativeModule<{ hasWindowGeometryView?: () => boolean }>(moduleName)
  : null;
const Probe = moduleName && nativeModule?.hasWindowGeometryView?.()
  ? requireNativeViewManager<GeometryProps>(moduleName)
  : null;

export function WindowGeometryProvider({ children }: { children: ReactNode }) {
  const [division, setDivision] = useState<Division | null>(null);
  const onGeometryChange = useCallback(({ nativeEvent }: NativeSyntheticEvent<Geometry>) => {
    setDivision(nativeEvent.axis === 'none' ? null : nativeEvent);
  }, []);

  return (
    <GeometryContext.Provider value={division}>
      <View style={styles.viewport}>
        {Probe ? (
          <Probe
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={StyleSheet.absoluteFill}
            onGeometryChange={onGeometryChange}
          />
        ) : null}
        {children}
      </View>
    </GeometryContext.Provider>
  );
}

export function useWindowDivision(width: number, height: number) {
  const division = useContext(GeometryContext);
  if (!division) return null;
  const span = division.axis === 'vertical' ? width : height;
  const minPane = division.axis === 'vertical' ? 160 : 140;
  // Discard a previous orientation's event while React Native updates its window dimensions.
  if (Math.abs(division.span - span) > 4 || division.end < division.start ||
      division.start < minPane || span - division.end < minPane) return null;
  return division;
}

const styles = StyleSheet.create({
  viewport: { flex: 1 },
});
