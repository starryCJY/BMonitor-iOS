import React, { useEffect, useState, useRef } from "react";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  View,
  Pressable,
  AppState,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Keyboard,
} from "react-native";
import {
  PanelsTopLeft,
  Star,
  ChartNoAxesCombined,
  Radar,
  Sparkles,
  LayoutGrid,
} from "lucide-react-native";
import { engine as E } from "./src/engine";
import { T, C, S, Go, Empty } from "./src/ui";
import { Markets } from "./src/Markets";
import { Detail } from "./src/Detail";
import {
  More,
  Settings,
  Health,
  Rules,
  Groups,
  Derivatives,
  Review,
  Query,
  Backup,
  secrets,
} from "./src/Workspace";
import { AI, MacroPage } from "./src/AI";
import { readKey } from "./src/storage";
const nav = [
  ["home", "总览", PanelsTopLeft],
  ["market", "行情", ChartNoAxesCombined],
  ["favorites", "自选", Star],
  ["radar", "雷达", Radar],
  ["ai", "AI", Sparkles],
  ["more", "工作台", LayoutGrid],
] as const;
const screens: Record<string, React.ComponentType<any>> = {
  settings: Settings,
  health: Health,
  rules: Rules,
  groups: Groups,
  derivatives: Derivatives,
  query: Query,
  backup: Backup,
  detail: Detail,
  review: Review,
  macro: MacroPage,
};
type Route = { page: string; key: string };
function Shell() {
  const [, tick] = useState(0),
    [stack, route] = useState<Route[]>([{ page: "home", key: "" }]),
    [toast, notice] = useState("");
  const timer = useRef<any>(null);
  useEffect(() => {
    let live = true;
    E.toast = (s) => {
      notice(s);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => notice(""), 3500);
    };
    E.update = () => tick((t) => t + 1);
    const state = AppState.addEventListener("change", (s) => {
      if (s === "active") E.start();
      else E.stop();
      E.update();
    });
    E.init().then(async () => {
      if (E.prefs.remember)
        secrets.key = (await readKey().catch(() => null)) || "";
      if (live && AppState.currentState !== "background") E.start();
    });
    return () => {
      live = false;
      clearTimeout(timer.current);
      state.remove();
      E.stop();
      E.update = () => {};
    };
  }, []);
  const top = stack.at(-1)!;
  const go: Go = (page, key = "") => {
    Keyboard.dismiss();
    route((s) =>
      nav.some((v) => v[0] === page) ? [{ page, key }] : [...s, { page, key }],
    );
  };
  const back = () => {
    Keyboard.dismiss();
    route((s) => (s.length > 1 ? s.slice(0, -1) : s));
  };
  const render = (r: Route) => {
    const Component = screens[r.page];
    if (Component)
      return <Component go={go} back={back} id={r.key} tabName={r.key} />;
    if (r.page === "more") return <More go={go} />;
    if (r.page === "ai") return <AI target={r.key} go={go} />;
    return <Markets page={r.page} go={go} />;
  };
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: C.bg }}
      edges={["top", "left", "right"]}
    >
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={S.flex}
      >
        {!E.ready ? (
          <Empty loading text="正在读取本机设置" />
        ) : (
          stack.map((r, i) => (
            <View
              key={i + r.page + r.key}
              style={{
                flex: 1,
                display: i === stack.length - 1 ? "flex" : "none",
              }}
            >
              {render(r)}
            </View>
          ))
        )}
        {stack.length === 1 && (
          <SafeAreaView
            edges={["bottom"]}
            style={{
              backgroundColor: "white",
              borderTopColor: C.line,
              borderTopWidth: StyleSheet.hairlineWidth,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                paddingHorizontal: 5,
                paddingVertical: 5,
              }}
            >
              {nav.map(([name, text, Icon]) => {
                const active = top.page === name,
                  color = active ? C.green : C.sub;
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => go(name)}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      gap: 4,
                      paddingVertical: 5,
                    }}
                  >
                    <Icon
                      size={22}
                      strokeWidth={active ? 2.6 : 1.8}
                      color={color}
                    />
                    <T color={color} size={11} bold={active}>
                      {text}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          </SafeAreaView>
        )}
      </KeyboardAvoidingView>
      {!!toast && (
        <Pressable
          onPress={() => notice("")}
          style={{
            position: "absolute",
            bottom: 104,
            marginHorizontal: 20,
            alignSelf: "center",
            backgroundColor: "#132b2df4",
            padding: 14,
            borderRadius: 14,
          }}
        >
          <T color="white">{toast}</T>
        </Pressable>
      )}
    </SafeAreaView>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}
