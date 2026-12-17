import React, { useState } from "react";
import {
  Text,
  View,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  Switch,
  ActivityIndicator,
  TextStyle,
  ViewStyle,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from "react-native";
import { ChevronLeft, ChevronRight, X } from "lucide-react-native";
import Svg, {
  Path,
  Defs,
  LinearGradient,
  Stop,
  Circle,
} from "react-native-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { engine } from "./engine";
import { fail, Market, label } from "./core";
export const C = {
  bg: "#f4f6f8",
  ink: "#15252b",
  sub: "#65747e",
  dim: "#87949d",
  line: "#e8edef",
  mint: "#46e0aa",
  green: "#008760",
  red: "#dd4759",
  dark: "#103b38",
  white: "#fff",
  amber: "#ad6824",
  pale: "#e3f5ee",
};
export const tint = (n?: number) =>
  n == null ? C.dim : n >= 0 ? C.green : C.red;
export function T({
  children,
  size = 14,
  bold = false,
  color = C.ink,
  style,
  lines,
  number = false,
  select = false,
}: {
  children?: React.ReactNode;
  size?: number;
  bold?: boolean;
  color?: string;
  style?: TextStyle;
  lines?: number;
  number?: boolean;
  select?: boolean;
}) {
  return (
    <Text
      selectable={select}
      numberOfLines={lines}
      allowFontScaling
      maxFontSizeMultiplier={1.4}
      style={[
        {
          color,
          fontSize: size,
          fontWeight: bold ? "700" : "400",
          fontVariant: number ? ["tabular-nums"] : [],
          letterSpacing: size >= 24 ? -0.7 : 0,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export const Row = ({
  children,
  style,
}: {
  children?: React.ReactNode;
  style?: ViewStyle;
}) => <View style={[S.row, style]}>{children}</View>;
export const Box = ({
  children,
  style,
}: {
  children?: React.ReactNode;
  style?: ViewStyle;
}) => <View style={[S.box, style]}>{children}</View>;
export function Btn({
  children,
  onPress,
  mode = "dark",
  disabled = false,
  style,
  title,
}: {
  children: React.ReactNode;
  onPress: () => void;
  mode?: "dark" | "soft" | "white" | "plain" | "danger";
  disabled?: boolean;
  style?: ViewStyle;
  title?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      hitSlop={4}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 40,
          paddingHorizontal: mode === "plain" ? 4 : 13,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: {
            dark: C.dark,
            soft: C.pale,
            white: C.white,
            plain: "transparent",
            danger: "#ffeff1",
          }[mode],
          opacity: disabled ? 0.38 : pressed ? 0.62 : 1,
        },
        style,
      ]}
    >
      {!React.isValidElement(children) ? (
        <T
          bold
          size={14}
          color={
            mode === "dark" ? C.white : mode === "danger" ? C.red : C.green
          }
        >
          {children}
        </T>
      ) : (
        children
      )}
    </Pressable>
  );
}
export function Tabs({
  items,
  value,
  onChange,
  labels,
  small = false,
}: {
  items: readonly (string | number)[];
  value: string | number;
  onChange: (x: any) => void;
  labels?: string[];
  small?: boolean;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ flexGrow: 0 }}
      contentContainerStyle={{
        alignItems: "center",
        gap: small ? 5 : 18,
        paddingVertical: 3,
      }}
    >
      {items.map((k, i) => {
        const active = value === k;
        return (
          <Pressable
            key={k}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            hitSlop={3}
            onPress={() => onChange(k)}
            style={{
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: small ? 11 : 0,
              minHeight: small ? 34 : 42,
              borderRadius: small ? 10 : 0,
              backgroundColor: small && active ? C.pale : "transparent",
            }}
          >
            <T
              size={small ? 13 : 16}
              bold={active}
              color={active ? (small ? C.green : C.ink) : C.sub}
            >
              {labels?.[i] ?? k}
            </T>
            {active && !small && (
              <View
                style={{
                  position: "absolute",
                  bottom: 0,
                  width: 21,
                  height: 3,
                  borderRadius: 2,
                  backgroundColor: C.green,
                }}
              />
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
export function MarketSwitch({
  value,
  set,
  all = false,
}: {
  value: Market | "all";
  set: (m: any) => void;
  all?: boolean;
}) {
  return (
    <Row
      style={{
        gap: 2,
        padding: 3,
        backgroundColor: "#e8edef",
        borderRadius: 12,
      }}
    >
      {(all ? ["all", "spot", "futures"] : ["spot", "futures"]).map((m) => (
        <Pressable
          hitSlop={3}
          key={m}
          onPress={() => set(m)}
          style={{
            paddingVertical: 8,
            paddingHorizontal: 12,
            borderRadius: 9,
            backgroundColor: value === m ? C.white : "transparent",
          }}
        >
          <T size={13} color={value === m ? C.ink : C.sub} bold={value === m}>
            {m === "all" ? "全部" : label(m as Market)}
          </T>
        </Pressable>
      ))}
    </Row>
  );
}
export function Title({
  text,
  sub,
  back,
  right,
}: {
  text: string;
  sub?: string;
  back?: () => void;
  right?: React.ReactNode;
}) {
  return (
    <Row
      style={{
        paddingHorizontal: 18,
        paddingVertical: 11,
        backgroundColor: C.bg,
        minHeight: 60,
      }}
    >
      {back && (
        <Btn
          title="返回"
          mode="plain"
          onPress={back}
          style={{ marginLeft: -10 }}
        >
          <ChevronLeft color={C.ink} />
        </Btn>
      )}
      <View style={{ flex: 1, gap: 3 }}>
        <T size={back ? 20 : 25} bold lines={1}>
          {text}
        </T>
        {!!sub && (
          <T color={C.sub} size={12} lines={1}>
            {sub}
          </T>
        )}
      </View>
      {right}
    </Row>
  );
}
export function Field({
  value,
  set,
  placeholder = "",
  secure = false,
  multi = false,
  numeric = false,
  style,
  submit,
}: {
  value: string;
  set: (s: string) => void;
  placeholder?: string;
  secure?: boolean;
  multi?: boolean;
  numeric?: boolean;
  style?: TextStyle;
  submit?: () => void;
}) {
  return (
    <TextInput
      accessibilityLabel={placeholder}
      value={value}
      onChangeText={set}
      placeholder={placeholder}
      placeholderTextColor={C.dim}
      secureTextEntry={secure}
      autoCapitalize="none"
      autoCorrect={false}
      multiline={multi}
      keyboardType={numeric ? "numbers-and-punctuation" : "default"}
      style={[
        S.field,
        multi && { minHeight: 80, textAlignVertical: "top" },
        style,
      ]}
      onSubmitEditing={submit}
    />
  );
}
export function Toggle({
  name,
  value,
  set,
}: {
  name: string;
  value: boolean;
  set: (v: boolean) => void;
}) {
  return (
    <Row style={{ minHeight: 42 }}>
      <T style={{ flex: 1 }}>{name}</T>
      <Switch
        accessibilityLabel={name}
        value={value}
        onValueChange={set}
        trackColor={{ true: C.green, false: "#dbe3e5" }}
      />
    </Row>
  );
}
export const Hint = ({
  children,
  warn = false,
}: {
  children: React.ReactNode;
  warn?: boolean;
}) => (
  <T size={12} style={{ lineHeight: 19 }} color={warn ? C.amber : C.sub}>
    {children}
  </T>
);
export const Screen = ({ children }: { children: React.ReactNode }) => (
  <ScrollView
    keyboardDismissMode="on-drag"
    keyboardShouldPersistTaps="handled"
    showsVerticalScrollIndicator={false}
    contentContainerStyle={S.pad}
  >
    {children}
  </ScrollView>
);
export const Heading = ({ children }: { children: React.ReactNode }) => (
  <T bold size={16}>
    {children}
  </T>
);
export function Line({
  name,
  detail,
  onPress,
  icon,
}: {
  name: string;
  detail?: string;
  onPress: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        S.row,
        { minHeight: 53, opacity: pressed ? 0.55 : 1 },
      ]}
    >
      {icon}
      <View style={{ flex: 1, gap: 4 }}>
        <T size={15} bold>
          {name}
        </T>
        {!!detail && <Hint>{detail}</Hint>}
      </View>
      <ChevronRight color={C.dim} size={17} />
    </Pressable>
  );
}
export function Empty({
  text,
  loading,
  press,
}: {
  text: string;
  loading?: boolean;
  press?: () => void;
}) {
  return (
    <View style={{ padding: 28, alignItems: "center", gap: 12 }}>
      {loading && <ActivityIndicator color={C.green} />}
      <T
        size={14}
        color={C.sub}
        style={{ textAlign: "center", lineHeight: 23 }}
      >
        {text}
      </T>
      {press && (
        <Btn mode="soft" onPress={press}>
          打开设置
        </Btn>
      )}
    </View>
  );
}
export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={close}
    >
      <SafeAreaView
        edges={["left", "right", "bottom"]}
        style={{ flex: 1, backgroundColor: C.bg }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1 }}
        >
          <Title
            text={title}
            right={
              <Btn mode="plain" title="关闭" onPress={close}>
                <X color={C.sub} />
              </Btn>
            }
          />
          <Screen>{children}</Screen>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
export function Spark({
  points,
  width = 98,
  height = 44,
  color = C.mint,
}: {
  points: number[];
  width?: number;
  height?: number;
  color?: string;
}) {
  const id = "g" + React.useId().replace(/[^a-z0-9]/gi, "");
  if (points.length < 2) return <View style={{ width, height }} />;
  const min = Math.min(...points),
    range = Math.max(...points) - min || 1;
  const pts = points.map((v, i) => [
    (i * (width - 7)) / (points.length - 1) + 3,
    height - 5 - ((v - min) / range) * (height - 10),
  ]);
  const d = pts.map(([x, y], i) => (i ? "L" : "M") + x + "," + y).join(" ");
  const [x, y] = pts[pts.length - 1];
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.3} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path
        d={d + "L" + x + "," + height + "L3," + height + "Z"}
        fill={"url(#" + id + ")"}
      />
      <Path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Circle cx={x} cy={y} r={2.7} fill={color} />
    </Svg>
  );
}
export function Coin({ base }: { base: string }) {
  const colors = [
    "#306ac5",
    "#6754bb",
    "#127884",
    "#54647b",
    "#30644c",
    "#b65540",
  ];
  const known: Record<string, string> = {
    BTC: "#f59d1a",
    ETH: "#5b72d7",
    SOL: "#21242e",
    BNB: "#e5ae16",
    XRP: "#202733",
    DOGE: "#b7974e",
    USDC: "#2775ca",
  };
  return (
    <View
      style={{
        width: 33,
        height: 33,
        borderRadius: 18,
        backgroundColor:
          known[base] || colors[base.charCodeAt(0) % colors.length],
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <T color="white" bold size={base === "BTC" ? 21 : 14}>
        {base === "BTC"
          ? "₿"
          : base === "ETH"
            ? "♦"
            : base.replace(/^\d+/, "").slice(0, 2)}
      </T>
    </View>
  );
}
export const guard = (fn: () => Promise<unknown>) =>
  fn().catch((e) => engine.toast(fail(e)));
export const S = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  pad: { paddingHorizontal: 16, paddingTop: 3, paddingBottom: 32, gap: 12 },
  box: { backgroundColor: C.white, borderRadius: 18, padding: 16, gap: 12 },
  field: {
    fontSize: 15,
    padding: 12,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: "#f0f4f5",
    color: C.ink,
  },
  divider: { height: 1, backgroundColor: C.line },
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
});
export type Go = (page: string, key?: string) => void;
