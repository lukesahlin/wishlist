import React, { useState } from "react";
import { LayoutChangeEvent, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";
import type { PricePoint } from "@/lib/types";
import { useTheme } from "@/lib/theme";

export function Sparkline({
  data,
  width,
  height = 120,
  color,
}: {
  data: PricePoint[];
  /** Fixed width. When omitted, the chart fills its container (responsive). */
  width?: number;
  height?: number;
  color?: string;
}) {
  // When no fixed width is given, measure the container so the chart fills the
  // available space (and never overflows on small phones).
  const [measured, setMeasured] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setMeasured(e.nativeEvent.layout.width);
  const w = width ?? measured;

  if (width == null) {
    return (
      <View onLayout={onLayout} style={{ width: "100%", height }}>
        {w > 0 ? <Chart data={data} width={w} height={height} color={color} /> : null}
      </View>
    );
  }
  return <Chart data={data} width={width} height={height} color={color} />;
}

function Chart({
  data,
  width,
  height,
  color,
}: {
  data: PricePoint[];
  width: number;
  height: number;
  color?: string;
}) {
  const t = useTheme();
  const stroke = color ?? t.accent;
  if (data.length < 2) {
    return <View style={{ width, height }} />;
  }

  const pad = 8;
  const prices = data.map((d) => d.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const stepX = (width - pad * 2) / (data.length - 1);

  const points = data.map((d, i) => {
    const x = pad + i * stepX;
    const y = pad + (1 - (d.price - min) / range) * (height - pad * 2);
    return { x, y };
  });

  const line = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L ${points[points.length - 1].x.toFixed(1)} ${height - pad} L ${points[0].x.toFixed(1)} ${height - pad} Z`;
  const last = points[points.length - 1];

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={stroke} stopOpacity={0.25} />
          <Stop offset="1" stopColor={stroke} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={area} fill="url(#fill)" />
      <Path d={line} stroke={stroke} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
      <Circle cx={last.x} cy={last.y} r={4} fill={stroke} />
      <Circle cx={last.x} cy={last.y} r={8} fill={stroke} fillOpacity={0.2} />
    </Svg>
  );
}
