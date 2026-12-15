"use client";

import { useEffect, useRef, useState } from "react";

/** Shows the CC Scanner page (served from /cc/) and keeps the frame as tall as its content, so the page scrolls once. */
export function ScannerFrame() {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(1400);

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let observer: ResizeObserver | undefined;
    const attach = () => {
      const body = frame.contentDocument?.body;
      if (!body) return;
      const update = () => setHeight(Math.max(600, Math.ceil(body.scrollHeight) + 8));
      update();
      observer?.disconnect();
      observer = new ResizeObserver(update);
      observer.observe(body);
    };
    frame.addEventListener("load", attach);
    attach();
    return () => {
      frame.removeEventListener("load", attach);
      observer?.disconnect();
    };
  }, []);

  return (
    <iframe
      ref={ref}
      src="/cc/index.html"
      title="CC Scanner: covered-call screener and paper trades"
      className="block w-full rounded-card border border-desk-border"
      style={{ height }}
    />
  );
}

export default ScannerFrame;
