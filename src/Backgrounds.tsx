import React, {
  createContext,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { getScene, scenes, sceneUrl } from "./scenes.mjs";

export type Scene = (typeof scenes)[number];
type Display = { current: Scene; previous: Scene | null; revision: number };
export const SceneContext = createContext<Display>({
  current: scenes[0],
  previous: null,
  revision: 0,
});

export function useBackground(
  savedId: string,
  motion: boolean,
  onCommit: (id: string) => void,
  onError: (message: string) => void,
) {
  const [display, setDisplay] = useState<Display>({
    current: scenes[0],
    previous: null,
    revision: 0,
  });
  const [pending, setPending] = useState<string | null>(null);
  const live = useRef(display);
  const sequence = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const callbacks = useRef({ onCommit, onError, motion });
  callbacks.current = { onCommit, onError, motion };
  const select = useCallback(async (id: string, persist = true) => {
    const next = getScene(id);
    if (!persist && next.id === live.current.current.id) return;
    const token = ++sequence.current;
    if (next.id === live.current.current.id) {
      setPending(null);
      if (persist) callbacks.current.onCommit(next.id);
      return;
    }
    setPending(next.id);
    try {
      const image = new Image();
      image.src = sceneUrl(next);
      await image.decode();
      if (token !== sequence.current) return;
      clearTimeout(timer.current);
      const updated = {
        current: next,
        previous: callbacks.current.motion ? live.current.current : null,
        revision: token,
      };
      live.current = updated;
      setDisplay(updated);
      setPending(null);
      if (persist) callbacks.current.onCommit(next.id);
      if (updated.previous)
        timer.current = setTimeout(() => {
          live.current = { ...live.current, previous: null };
          setDisplay(live.current);
        }, 350);
    } catch {
      if (token !== sequence.current) return;
      setPending(null);
      callbacks.current.onError("背景加载失败，请重试。");
      if (!persist) callbacks.current.onCommit(live.current.current.id);
    }
  }, []);
  useEffect(() => {
    void select(savedId, false);
  }, [savedId, select]);
  useEffect(() => {
    if (!motion) {
      clearTimeout(timer.current);
      live.current = { ...live.current, previous: null };
      setDisplay(live.current);
    }
  }, [motion]);
  useEffect(
    () => () => {
      sequence.current++;
      clearTimeout(timer.current);
    },
    [],
  );
  return { display, pending, select };
}

export function Landscape({ display }: { display: Display }) {
  return (
    <div className="landscape" aria-hidden="true">
      <div
        className="scene-image"
        style={
          {
            backgroundImage: `url("${sceneUrl(display.current)}")`,
            "--scene-shade": display.current.shade,
          } as React.CSSProperties
        }
      />
      {display.previous && (
        <div
          key={display.revision}
          className="scene-image scene-outgoing"
          style={
            {
              backgroundImage: `url("${sceneUrl(display.previous)}")`,
              "--scene-shade": display.previous.shade,
            } as React.CSSProperties
          }
        />
      )}
    </div>
  );
}

export function BackgroundPicker({
  currentId,
  pending,
  onSelect,
}: {
  currentId: string;
  pending: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <nav className="background-picker" aria-label="桌面背景">
      {scenes.map((scene) => (
        <button
          type="button"
          className="scene-choice"
          key={scene.id}
          aria-label={`切换背景：${scene.name}`}
          aria-pressed={currentId === scene.id}
          aria-busy={pending === scene.id}
          onClick={() => onSelect(scene.id)}
        >
          <img src={sceneUrl(scene)} alt="" draggable={false} />
          <span>{scene.name}</span>
        </button>
      ))}
      <span className="sr-only" role="status">
        {pending ? "正在加载背景" : `当前背景：${getScene(currentId).name}`}
      </span>
    </nav>
  );
}
