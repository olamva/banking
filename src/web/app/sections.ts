import { useEffect, useRef, useState, type RefObject } from "react";

export type PageSection = { id: string; label: string };

export type PageSections = {
  list: PageSection[];
  active: string | null;
  scrolls: boolean;
  go: (id: string) => void;
};

const PASSED = 120;
const USER_INPUT = ["wheel", "touchmove", "keydown", "pointerdown"];

const activeOf = (found: HTMLElement[]) => {
  const page = document.documentElement;
  const bottom = scrollY + innerHeight >= page.scrollHeight - 2;
  const line = bottom ? innerHeight * 0.6 : PASSED;
  const passed = found.filter((s) => s.getBoundingClientRect().top <= line);
  return (passed.at(-1) ?? found[0])?.id ?? null;
};

export const useSections = (
  root: RefObject<HTMLElement | null>,
): PageSections => {
  const [list, setList] = useState<PageSection[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [scrolls, setScrolls] = useState(false);
  const going = useRef(false);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let found: HTMLElement[] = [];
    const spy = () => {
      setScrolls(document.documentElement.scrollHeight > innerHeight + 1);
      if (!going.current) setActive(activeOf(found));
    };
    const release = () => {
      going.current = false;
    };
    const read = () => {
      found = [...el.querySelectorAll<HTMLElement>("[data-section]")];
      const next = found.map((s) => ({ id: s.id, label: s.dataset.section! }));
      setList((prev) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
      );
      spy();
    };
    read();
    const watch = new MutationObserver(read);
    watch.observe(el, {
      childList: true,
      subtree: true,
      attributeFilter: ["data-section"],
    });
    const sized = new ResizeObserver(spy);
    sized.observe(el);
    addEventListener("scroll", spy, { passive: true });
    addEventListener("resize", spy);
    for (const e of USER_INPUT)
      addEventListener(e, release, { passive: true, capture: true });
    return () => {
      watch.disconnect();
      sized.disconnect();
      removeEventListener("scroll", spy);
      removeEventListener("resize", spy);
      for (const e of USER_INPUT)
        removeEventListener(e, release, { capture: true });
    };
  }, [root]);
  const go = (id: string) => {
    going.current = true;
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };
  return { list, active, scrolls, go };
};
