import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "./utils.ts";

type Box = { left: number; top: number; width: number; height: number };

export const useSlide = <T extends HTMLElement>(
  on: string,
  item: string,
  key: unknown,
) => {
  const root = useRef<T>(null);
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    let hovered: HTMLElement | null = null;
    const measure = () => {
      const hit = hovered ?? el.querySelector<HTMLElement>(on);
      if (!hit) return setBox(null);
      const [a, b] = [el.getBoundingClientRect(), hit.getBoundingClientRect()];
      setBox({
        left: b.left - a.left,
        top: b.top - a.top,
        width: b.width,
        height: b.height,
      });
    };
    const hover = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const next = (e.target as Element).closest<HTMLElement>(item);
      if (!next || next === hovered || !el.contains(next)) return;
      hovered = next;
      measure();
    };
    const leave = () => {
      hovered = null;
      measure();
    };
    measure();
    const sized = new ResizeObserver(measure);
    sized.observe(el);
    const hit = el.querySelector<HTMLElement>(on);
    if (hit) sized.observe(hit);
    el.addEventListener("pointerover", hover);
    el.addEventListener("pointerleave", leave);
    return () => {
      sized.disconnect();
      el.removeEventListener("pointerover", hover);
      el.removeEventListener("pointerleave", leave);
    };
  }, [on, item, key]);
  return [root, box] as const;
};

export const Slide = ({
  box,
  className,
}: {
  box: Box | null;
  className?: string;
}) =>
  box && (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute top-0 left-0 transition-[translate,width,height] duration-200 ease-out motion-reduce:transition-none",
        className,
      )}
      style={{
        translate: `${box.left}px ${box.top}px`,
        width: box.width,
        height: box.height,
      }}
    />
  );
