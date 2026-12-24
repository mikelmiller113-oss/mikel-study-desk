import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { SceneContext } from "./Backgrounds";
import { coverScene, sceneBackground } from "./scenes.mjs";
export const GlassMotionContext = createContext(true);
export function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}
type Props = React.HTMLAttributes<HTMLElement> & {
  as?: "div" | "aside" | "section" | "form" | "button";
  type?: "button" | "submit";
  disabled?: boolean;
};
export function Glass({
  as = "div",
  className = "",
  children,
  ...props
}: Props) {
  const enabled = useContext(GlassMotionContext);
  const scene = useContext(SceneContext);
  const surface = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    // Spring only the optical layers: text and hit targets never move.
    let frame = 0,
      x = 50,
      y = 50,
      tx = 50,
      ty = 50;
    let vx = 0,
      vy = 0,
      energy = 0,
      last = 0,
      blocked = false;
    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    const align = () => {
      const r = el.getBoundingClientRect();
      for (const [prefix, image] of [
        ["scene", scene.current],
        ["previous", scene.previous],
      ] as const) {
        if (!image) continue;
        const cover = coverScene(
          image,
          document.documentElement.clientWidth,
          innerHeight,
          r.left,
          r.top,
        );
        el.style.setProperty(
          `--${prefix}-size`,
          `${cover.width}px ${cover.height}px`,
        );
        el.style.setProperty(`--${prefix}-x`, `${cover.x}px`);
        el.style.setProperty(`--${prefix}-y`, `${cover.y}px`);
      }
    };
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      el.style.removeProperty("--light-x");
      el.style.removeProperty("--light-y");
      el.style.removeProperty("--refraction-x");
      el.style.removeProperty("--refraction-y");
      ["--glass-x", "--glass-y", "--glass-tilt", "--glass-energy"].forEach(
        (p) => el.style.removeProperty(p),
      );
      el.removeAttribute("data-tracking");
      el.removeAttribute("data-animating");
      x = y = tx = ty = 50;
      vx = vy = energy = last = 0;
    };
    if (!enabled) {
      reset();
      return;
    }
    const draw = (time: number) => {
      frame = 0;
      if (document.hidden || !document.hasFocus() || blocked) {
        reset();
        return;
      }
      const dt = Math.min(2, last ? (time - last) / 16.667 : 1);
      last = time;
      vx = (vx + (tx - x) * 0.085 * dt) * Math.pow(0.72, dt);
      vy = (vy + (ty - y) * 0.085 * dt) * Math.pow(0.72, dt);
      x += vx * dt;
      y += vy * dt;
      energy *= Math.pow(0.88, dt);
      const nx = Math.max(-1, Math.min(1, (x - 50) / 50));
      const ny = Math.max(-1, Math.min(1, (y - 50) / 50));
      el.style.setProperty("--light-x", `${x}%`);
      el.style.setProperty("--light-y", `${y}%`);
      el.style.setProperty("--refraction-x", `${nx * (3 + energy * 2)}px`);
      el.style.setProperty("--refraction-y", `${ny * (3 + energy * 2)}px`);
      el.style.setProperty("--glass-x", `${nx * 3}px`);
      el.style.setProperty("--glass-y", `${ny * 3}px`);
      el.style.setProperty("--glass-tilt", `${nx * 0.6}deg`);
      el.style.setProperty("--glass-energy", `${energy}`);
      if (
        Math.abs(tx - x) +
          Math.abs(ty - y) +
          Math.abs(vx) +
          Math.abs(vy) +
          energy >
        0.04
      )
        frame = requestAnimationFrame(draw);
      else {
        last = 0;
        el.removeAttribute("data-animating");
      }
    };
    const start = () => {
      if (!frame && !blocked && !document.hidden && document.hasFocus()) {
        el.setAttribute("data-animating", "true");
        frame = requestAnimationFrame(draw);
      }
    };
    const editing = () =>
      el.contains(document.activeElement) &&
      document.activeElement?.matches(
        "input,textarea,select,[contenteditable=true]",
      );
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch" || blocked || editing()) return;
      align();
      const rect = el.getBoundingClientRect();
      const oldX = tx,
        oldY = ty;
      tx = Math.max(
        0,
        Math.min(100, ((e.clientX - rect.left) / rect.width) * 100),
      );
      ty = Math.max(
        0,
        Math.min(100, ((e.clientY - rect.top) / rect.height) * 100),
      );
      energy = Math.min(1, energy + Math.hypot(tx - oldX, ty - oldY) / 45);
      el.setAttribute("data-tracking", "true");
      start();
    };
    const leave = () => {
      el.removeAttribute("data-tracking");
      tx = ty = 50;
      start();
    };
    const visibility = () => {
      if (document.hidden) reset();
    };
    const pause = () => {
      blocked = true;
      reset();
    };
    const resume = () => {
      blocked = !!editing();
    };
    const unfocus = () => queueMicrotask(resume);
    const focus = () => {
      if (editing()) pause();
    };
    const scroll = () => {
      pause();
      align();
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(resume, 160);
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(el);
    el.addEventListener("focusin", focus);
    el.addEventListener("focusout", unfocus);
    el.addEventListener("dragstart", pause);
    document.addEventListener("dragend", resume);
    document.addEventListener("drop", resume);
    el.addEventListener("wheel", scroll, { passive: true });
    el.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", align);
    window.addEventListener("scroll", align, { passive: true });
    window.addEventListener("blur", reset);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      reset();
      observer.disconnect();
      clearTimeout(scrollTimer);
      el.removeEventListener("focusin", focus);
      el.removeEventListener("focusout", unfocus);
      el.removeEventListener("dragstart", pause);
      document.removeEventListener("dragend", resume);
      document.removeEventListener("drop", resume);
      el.removeEventListener("wheel", scroll);
      el.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", align);
      window.removeEventListener("scroll", align);
      window.removeEventListener("blur", reset);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [enabled, scene.current, scene.previous]);
  return React.createElement(
    as,
    {
      ...props,
      ref: surface,
      className: `glass glass-surface ${className}`,
      "data-motion": enabled ? "on" : "off",
    },
    <span
      className="glass-optics"
      aria-hidden="true"
      style={{ backgroundImage: sceneBackground(scene.current) }}
    />,
    scene.previous && (
      <span
        key={scene.revision}
        className="glass-optics scene-outgoing"
        aria-hidden="true"
        style={{ backgroundImage: sceneBackground(scene.previous) }}
      />
    ),
    <span className="glass-light" aria-hidden="true" />,
    children,
  );
}
export function GlassFilters() {
  const enabled = useContext(GlassMotionContext);
  useEffect(() => {
    if (!enabled) return;
    const animations = new Set<Animation>();
    const cancel = () => {
      animations.forEach((a) => a.cancel());
      animations.clear();
    };
    const slide = (e: MouseEvent) => {
      const target = (e.target as Element).closest(".sliding-tabs button");
      const tabs = target?.closest(".sliding-tabs");
      if (!tabs || document.hidden) return;
      cancel();
      const animation = tabs.animate(
        [
          { scale: "1 1" },
          { scale: "1.12 .9", offset: 0.28 },
          { scale: ".97 1.04", offset: 0.65 },
          { scale: "1 1" },
        ],
        { duration: 520, easing: "ease-out", pseudoElement: "::before" },
      );
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    };
    document.addEventListener("click", slide);
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", cancel);
    return () => {
      cancel();
      document.removeEventListener("click", slide);
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", cancel);
    };
  }, [enabled]);
  return (
    <svg className="glass-filter-defs" aria-hidden="true" width="0" height="0">
      <defs>
        <filter
          id="glass-refraction"
          x="-15%"
          y="-15%"
          width="130%"
          height="130%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".018 .026"
            numOctaves="2"
            seed="13"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="8"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}
