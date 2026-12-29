import React from 'react';

/** The element's size in CSS pixels, so a chart can fill its box and keep its text at reading size. */
export function useSize<T extends Element>(fallback = { w: 640, h: 420 }) {
  const ref = React.useRef<T>(null);
  const [size, setSize] = React.useState(fallback);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && height > 0) setSize({ w: Math.round(width), h: Math.round(height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}
