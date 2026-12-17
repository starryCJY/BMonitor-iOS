import React, { useRef, useEffect, useState } from "react";
import { WebView } from "react-native-webview";
import { Bar } from "./core";
import { chartPage } from "./chartPage";
const page = { html: chartPage };
export function Chart({ bars, height }: { bars: Bar[]; height: number }) {
  const ref = useRef<WebView<{}>>(null),
    [ready, set] = useState(false);
  useEffect(() => {
    if (ready && bars.length)
      ref.current?.injectJavaScript(
        "window.draw(" + JSON.stringify(bars) + ");true;",
      );
  }, [bars, ready]);
  return (
    <WebView<{}>
      ref={ref}
      source={page}
      originWhitelist={["about:blank"]}
      onShouldStartLoadWithRequest={(e) => e.url === "about:blank"}
      scrollEnabled={false}
      onLoadEnd={() => set(true)}
      containerStyle={{ height, flex: 0 }}
      style={{ height }}
    />
  );
}
