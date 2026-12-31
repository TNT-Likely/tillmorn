import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme';

/**
 * Pure React Native circular arc segment using two clipped half-rings.
 * Draws any angle [0..360] clockwise starting from `startDeg` (0 = 12 o'clock).
 */
export function ArcSegment({
  size,
  strokeWidth,
  startDeg,
  sweepDeg,
  color,
  rounded = false,
}: {
  size: number;
  strokeWidth: number;
  startDeg: number;
  sweepDeg: number;
  color: string;
  rounded?: boolean;
}) {
  const clamped = Math.max(0, Math.min(360, sweepDeg));
  if (clamped <= 0.1) return null;

  const half = size / 2;
  const firstHalf = Math.min(clamped, 180);
  const secondHalf = Math.max(0, clamped - 180);
  const radius = half - strokeWidth / 2;

  const capAt = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    const x = half + radius * Math.cos(rad) - strokeWidth / 2;
    const y = half + radius * Math.sin(rad) - strokeWidth / 2;
    return (
      <View
        style={{
          position: 'absolute',
          left: x,
          top: y,
          width: strokeWidth,
          height: strokeWidth,
          borderRadius: strokeWidth / 2,
          backgroundColor: color,
        }}
      />
    );
  };

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        transform: [{ rotate: `${startDeg}deg` }],
      }}
    >
      {/* Right half (0..180 deg) */}
      <View style={[styles.halfClipRight, { width: half, height: size, left: half }]}>
        <View
          style={{
            position: 'absolute',
            left: -half,
            top: 0,
            width: size,
            height: size,
            transform: [{ rotate: `${firstHalf - 180}deg` }],
          }}
        >
          <View style={[styles.halfClipRight, { width: half, height: size, left: half }]}>
            <View
              style={{
                position: 'absolute',
                left: -half,
                width: size,
                height: size,
                borderRadius: half,
                borderWidth: strokeWidth,
                borderColor: color,
              }}
            />
          </View>
        </View>
      </View>

      {/* Left half (180..360 deg) */}
      {secondHalf > 0.1 ? (
        <View style={[styles.halfClipLeft, { width: half, height: size, left: 0 }]}>
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: size,
              height: size,
              transform: [{ rotate: `${secondHalf - 180}deg` }],
            }}
          >
            <View style={[styles.halfClipLeft, { width: half, height: size, left: 0 }]}>
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  width: size,
                  height: size,
                  borderRadius: half,
                  borderWidth: strokeWidth,
                  borderColor: color,
                }}
              />
            </View>
          </View>
        </View>
      ) : null}

      {rounded && clamped < 359 ? (
        <>
          {capAt(0)}
          {capAt(clamped)}
        </>
      ) : null}
    </View>
  );
}

/**
 * v17 首页主卡右侧 24 小时倒计时表盘:
 * - 半透明白底环 + 从此刻到响铃时刻的纯白弧 + 终点白点
 * - 中心显示剩余时间(如 8h10 / 后 或 3天 / 后)
 */
export function CountdownDial({
  nowMs,
  targetMs,
  size = 80,
  afterLabel,
  dayUnit,
}: {
  nowMs: number;
  targetMs: number;
  size?: number;
  afterLabel: string;
  dayUnit: string;
}) {
  const diffMin = Math.max(1, Math.round((targetMs - nowMs) / 60_000));
  const nowDate = new Date(nowMs);
  const targetDate = new Date(targetMs);
  const nowH = nowDate.getHours() + nowDate.getMinutes() / 60;
  const targetH = targetDate.getHours() + targetDate.getMinutes() / 60;
  const spanHours = (((targetH - nowH) % 24) + 24) % 24 || 24;

  const strokeWidth = 2.6;
  const half = size / 2;
  const ringDiameter = size - 8;
  const ringRadius = ringDiameter / 2 - strokeWidth / 2;
  const startDeg = (nowH / 24) * 360;
  const sweepDeg = Math.max(8, (spanHours / 24) * 360);
  const endRad = (((startDeg + sweepDeg) - 90) * Math.PI) / 180;
  const dotX = half + ringRadius * Math.cos(endRad);
  const dotY = half + ringRadius * Math.sin(endRad);

  const totalHours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  const mainText =
    totalHours >= 24
      ? `${Math.floor(totalHours / 24)}${dayUnit}`
      : totalHours > 0
        ? `${totalHours}h${String(mins).padStart(2, '0')}`
        : `${mins}m`;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: ringDiameter,
          height: ringDiameter,
          borderRadius: ringDiameter / 2,
          borderWidth: strokeWidth,
          borderColor: 'rgba(255,255,255,0.26)',
        }}
      />
      <View style={{ position: 'absolute', width: ringDiameter, height: ringDiameter }}>
        <ArcSegment
          size={ringDiameter}
          strokeWidth={strokeWidth}
          startDeg={startDeg}
          sweepDeg={sweepDeg}
          color="#FFFFFF"
          rounded
        />
      </View>
      <View
        style={{
          position: 'absolute',
          left: dotX - 4.5,
          top: dotY - 4.5,
          width: 9,
          height: 9,
          borderRadius: 4.5,
          backgroundColor: '#FFFFFF',
        }}
      />
      <Text
        numberOfLines={1}
        style={{
          color: '#FFFFFF',
          fontSize: Math.round(size / 6.3),
          fontWeight: '700',
          fontVariant: ['tabular-nums'],
        }}
      >
        {mainText}
      </Text>
      <Text
        numberOfLines={1}
        style={{
          color: 'rgba(255,255,255,0.78)',
          fontSize: Math.round(size / 8.8),
          fontWeight: '600',
          marginTop: 1,
        }}
      >
        {afterLabel}
      </Text>
    </View>
  );
}

/**
 * v17 主卡内围绕表盘向外扩散的同心轨道细线 + 轨道小圆点
 * 放在 dialSlot 内直接与表盘圆心对齐,确保任意尺寸 100% 同心
 */
export function HeroOrbitRings({ dialSize = 80 }: {
  dialSize?: number;
  dialRight?: number;
  dialTop?: number;
}) {
  const outerR = 136;
  const halfDial = dialSize / 2;
  const r1 = halfDial + 20;
  const r2 = halfDial + 48;
  const r3 = halfDial + 80;
  const dot1X = outerR + r2 * Math.cos(-2.5);
  const dot1Y = outerR + r2 * Math.sin(-2.5);
  const dot2X = outerR + r3 * Math.cos(2.3);
  const dot2Y = outerR + r3 * Math.sin(2.3);

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute',
        left: halfDial - outerR,
        top: halfDial - outerR,
        width: outerR * 2,
        height: outerR * 2,
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: outerR - r1,
          top: outerR - r1,
          width: r1 * 2,
          height: r1 * 2,
          borderRadius: r1,
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.24)',
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: outerR - r2,
          top: outerR - r2,
          width: r2 * 2,
          height: r2 * 2,
          borderRadius: r2,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: 'rgba(255,255,255,0.16)',
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: outerR - r3,
          top: outerR - r3,
          width: r3 * 2,
          height: r3 * 2,
          borderRadius: r3,
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.10)',
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: dot1X - 3,
          top: dot1Y - 3,
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: 'rgba(255,255,255,0.82)',
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: dot2X - 2.2,
          top: dot2Y - 2.2,
          width: 4.4,
          height: 4.4,
          borderRadius: 2.2,
          backgroundColor: 'rgba(255,255,255,0.52)',
        }}
      />
    </View>
  );
}

/**
 * v17 班次环(轮班规则可视化圆环,支持任意循环天数,标记今天指针点)
 */
export function CycleRing({
  days,
  currentIndex = 0,
  size = 92,
  strokeWidth = 10,
  centerLabel,
}: {
  /** true = 上班日, false = 休息日 */
  days: boolean[];
  currentIndex?: number;
  size?: number;
  strokeWidth?: number;
  centerLabel: string;
}) {
  const t = useTheme();
  const count = Math.max(1, days.length);
  const stepDeg = 360 / count;
  const gapDeg = count > 18 ? 2.5 : count > 10 ? 4 : 6;
  const sweepDeg = Math.max(3, stepDeg - gapDeg);
  const half = size / 2;
  const radius = half - strokeWidth / 2;

  const safeIdx = ((currentIndex % count) + count) % count;
  const pointerAngleDeg = safeIdx * stepDeg + stepDeg / 2;
  const pointerRad = ((pointerAngleDeg - 90) * Math.PI) / 180;
  const dotR = strokeWidth / 2 + 2;
  const dotX = half + radius * Math.cos(pointerRad);
  const dotY = half + radius * Math.sin(pointerRad);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {days.map((work, index) => (
        <ArcSegment
          key={index}
          size={size}
          strokeWidth={strokeWidth}
          startDeg={index * stepDeg + gapDeg / 2}
          sweepDeg={sweepDeg}
          color={work ? t.primary : t.line}
        />
      ))}
      <View
        style={{
          position: 'absolute',
          left: dotX - dotR,
          top: dotY - dotR,
          width: dotR * 2,
          height: dotR * 2,
          borderRadius: dotR,
          backgroundColor: t.surface,
          borderWidth: 2.5,
          borderColor: t.primary,
        }}
      />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          color: t.text,
          fontSize: Math.round(size / 4.2),
          fontWeight: '300',
          fontVariant: ['tabular-nums'],
          paddingHorizontal: strokeWidth + 4,
        }}
      >
        {centerLabel}
      </Text>
    </View>
  );
}

/**
 * v17 倒计时圆环(用于锁屏试响弹窗)
 */
export function ProgressRing({
  progress,
  size = 160,
  strokeWidth = 10,
  valueText,
  captionText,
}: {
  /** 0..1 */
  progress: number;
  size?: number;
  strokeWidth?: number;
  valueText: string;
  captionText: string;
}) {
  const t = useTheme();
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: strokeWidth,
          borderColor: t.fill,
        }}
      />
      <ArcSegment
        size={size}
        strokeWidth={strokeWidth}
        startDeg={0}
        sweepDeg={clamped * 360}
        color={t.primary}
        rounded
      />
      <Text
        style={{
          color: t.text,
          fontSize: Math.round(size * 0.28),
          fontWeight: '200',
          letterSpacing: -1.5,
          fontVariant: ['tabular-nums'],
        }}
      >
        {valueText}
      </Text>
      <Text
        style={{
          color: t.text2,
          fontSize: 12,
          fontWeight: '700',
          marginTop: 2,
        }}
      >
        {captionText}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  halfClipRight: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
  },
  halfClipLeft: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
  },
});
