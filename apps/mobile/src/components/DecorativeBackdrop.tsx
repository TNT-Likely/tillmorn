import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { rgba, useTheme } from '@/theme';

type DecorativeBackdropProps = {
  children: ReactNode;
  enabled?: boolean;
  intensity?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
};

const ORBIT_SIZE = 440;
const ORBIT_CENTER = ORBIT_SIZE / 2;

const MATRIX_COLS = 11;
const MATRIX_ROWS = 10;
const MATRIX_STEP = 16;

const MATRIX_DOTS = (() => {
  const out: Array<{ left: number; top: number; opacity: number }> = [];
  for (let row = 0; row < MATRIX_ROWS; row += 1) {
    for (let col = 0; col < MATRIX_COLS; col += 1) {
      const left = col * MATRIX_STEP + 8;
      const top = row * MATRIX_STEP + 8;
      const dist = Math.hypot(left, top);
      const fade = Math.max(0, 1 - dist / 168);
      if (fade > 0.08) {
        out.push({ left, top, opacity: Number((fade * fade).toFixed(3)) });
      }
    }
  }
  return out;
})();

const ORBIT_PLANETS = [
  { r: 148, angle: 2.35, radius: 5, filled: true, opacity: 0.55 },
  { r: 200, angle: 2.0, radius: 3.5, filled: false, opacity: 0.5 },
  { r: 96, angle: 2.9, radius: 2.5, filled: true, opacity: 0.35 },
] as const;

const ORBIT_STARS = [
  [60, 250],
  [110, 330],
  [30, 330],
  [150, 395],
  [5, 205],
] as const;

/**
 * v17 背景点缀层:
 * - 顶部晨光径向渐变 + 三处柔和光晕(radial-gradient,无硬边圆)
 * - 左上角渐隐点阵(16px 网格)
 * - 右上角三圈"周期轨道"细线(含虚线轨 + 轨道圆点 + 星点)
 * - 暗色模式下自动减弱存在感
 */
export function DecorativeBackdrop({
  children,
  enabled = true,
  intensity = 1,
  style,
  contentStyle,
}: DecorativeBackdropProps) {
  const t = useTheme();
  const dark = t.scheme === 'dark';
  const opacity = Math.max(0, Math.min(intensity, 1));
  const blobOpacity = dark ? opacity * 0.72 : opacity;

  return (
    <View style={[styles.host, { backgroundColor: t.bg }, style]}>
      {enabled && opacity > 0 ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={StyleSheet.absoluteFill}
        >
          {/* Top morning aura + ambient radial blobs */}
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: blobOpacity,
                backgroundImage: `${t.topAura}, ${t.decorative.blobRight}, ${t.decorative.blobLeft}, ${t.decorative.blobWarm}`,
              },
            ]}
          />

          {/* Top-left fading dot matrix */}
          <View style={[styles.dotMatrix, { opacity: opacity * (dark ? 0.55 : 0.9) }]}>
            {MATRIX_DOTS.map((dot, index) => (
              <View
                key={index}
                style={[
                  styles.matrixDot,
                  {
                    left: dot.left,
                    top: dot.top,
                    backgroundColor: rgba(t.primary, dark ? 0.28 : 0.26),
                    opacity: dot.opacity,
                  },
                ]}
              />
            ))}
          </View>

          {/* Upper-right orbital motif ("周而复始") */}
          <View style={[styles.orbitBox, { opacity: opacity * (dark ? 0.7 : 1) }]}>
            <View
              style={[
                styles.orbitRing,
                {
                  width: 192,
                  height: 192,
                  borderRadius: 96,
                  left: ORBIT_CENTER - 96,
                  top: ORBIT_CENTER - 96,
                  borderWidth: 1.2,
                  borderColor: t.decorative.line,
                },
              ]}
            />
            <View
              style={[
                styles.orbitRing,
                {
                  width: 296,
                  height: 296,
                  borderRadius: 148,
                  left: ORBIT_CENTER - 148,
                  top: ORBIT_CENTER - 148,
                  borderWidth: 1.4,
                  borderStyle: 'dashed',
                  borderColor: t.decorative.lineStrong,
                },
              ]}
            />
            <View
              style={[
                styles.orbitRing,
                {
                  width: 400,
                  height: 400,
                  borderRadius: 200,
                  left: ORBIT_CENTER - 200,
                  top: ORBIT_CENTER - 200,
                  borderWidth: 1,
                  borderColor: t.decorative.line,
                  opacity: 0.7,
                },
              ]}
            />

            {ORBIT_PLANETS.map((planet, index) => {
              const cx = ORBIT_CENTER + planet.r * Math.cos(planet.angle);
              const cy = ORBIT_CENTER + planet.r * Math.sin(planet.angle);
              const diameter = planet.radius * 2;
              return (
                <View
                  key={index}
                  style={{
                    position: 'absolute',
                    left: cx - planet.radius,
                    top: cy - planet.radius,
                    width: diameter,
                    height: diameter,
                    borderRadius: planet.radius,
                    backgroundColor: planet.filled ? t.primary : 'transparent',
                    borderWidth: planet.filled ? 0 : 1.4,
                    borderColor: planet.filled ? 'transparent' : t.primary,
                    opacity: planet.opacity,
                  }}
                />
              );
            })}

            {ORBIT_STARS.map(([x, y], index) => (
              <View
                key={`star-${index}`}
                style={{
                  position: 'absolute',
                  left: x - 1.5,
                  top: y - 1.5,
                  width: 3,
                  height: 3,
                  borderRadius: 1.5,
                  backgroundColor: t.primary,
                  opacity: 0.35,
                }}
              />
            ))}
          </View>
        </View>
      ) : null}
      <View style={[styles.content, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, overflow: 'hidden' },
  content: { flex: 1 },
  dotMatrix: {
    position: 'absolute',
    top: 42,
    left: 0,
    width: 210,
    height: 190,
  },
  matrixDot: {
    position: 'absolute',
    width: 2.5,
    height: 2.5,
    borderRadius: 1.25,
  },
  orbitBox: {
    position: 'absolute',
    top: -150,
    right: -170,
    width: ORBIT_SIZE,
    height: ORBIT_SIZE,
  },
  orbitRing: {
    position: 'absolute',
  },
});
