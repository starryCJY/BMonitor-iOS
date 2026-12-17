import React, { useEffect, useRef, useState } from "react";
import { Bar } from "./core";
import { chartPage } from "./chartPage";
export function Chart({ bars, height }: { bars: Bar[]; height: number }) {
  const ref = useRef<HTMLIFrameElement>(null),
    [ready, set] = useState(false);
  useEffect(() => {
    if (ready) ref.current?.contentWindow?.postMessage(bars, "*");
  }, [bars, ready]);
  return (
    <iframe
      ref={ref}
      title="K线"
      sandbox="allow-scripts"
      srcDoc={chartPage}
      onLoad={() => set(true)}
      style={{ border: 0, width: "100%", height }}
    />
  );
}
