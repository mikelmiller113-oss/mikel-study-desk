import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Play,
  Pause,
  RotateCcw,
  Plus,
  Check,
  Trash2,
  Headphones,
  CloudRain,
  Waves,
  Wind,
  Maximize2,
  Minimize2,
  Settings2,
  Leaf,
  Sun,
  Moon,
  Volume2,
  X,
  ArrowUpRight,
  Target,
  Clock3,
} from "lucide-react";
import { advance, dateKey, mergeRecords } from "./engine.mjs";
import { migrateState, reorderTasks } from "./todo.mjs";
import {
  Glass,
  GlassFilters,
  GlassMotionContext,
  useReducedMotion,
} from "./Glass";
import { TodoList, type Task } from "./TodoList";
import {
  BackgroundPicker,
  Landscape,
  SceneContext,
  useBackground,
} from "./Backgrounds";
import "./style.css";
import "./liquid.css";
import "./motion.css";
import "./backgrounds.css";
declare global {
  interface Window {
    desktop?: {
      load: () => Promise<any>;
      save: (s: any) => Promise<void>;
      notify: (s: string) => void;
      fullscreen: () => void;
      onPause: (f: (time: number) => void) => () => void;
    };
  }
}

type Timer = {
  phase: string;
  duration: number;
  remaining: number;
  running: boolean;
  anchor: number;
  taskId: string | null;
  taskName: string;
};
type State = {
  tasks: Task[];
  records: any[];
  rounds: { date: string }[];
  settings: {
    focus: number;
    short: number;
    long: number;
    theme: string;
    dynamicGlass: boolean;
    backgroundId: string;
  };
  schemaVersion: number;
  timer: Timer;
  cycle: number;
};
const initial: State = {
  schemaVersion: 2,
  tasks: [],
  records: [],
  rounds: [],
  settings: {
    focus: 25,
    short: 5,
    long: 15,
    theme: "system",
    dynamicGlass: true,
    backgroundId: "snow",
  },
  timer: {
    phase: "focus",
    duration: 1500,
    remaining: 1500,
    running: false,
    anchor: 0,
    taskId: null,
    taskName: "",
  },
  cycle: 0,
};
function App() {
  const [s, setS] = useState<State>(initial),
    [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [immersive, setImmersive] = useState(false),
    [settings, setSettings] = useState(false),
    [tab, setTab] = useState("timer"),
    [toast, setToast] = useState(""),
    [volumes, setVolumes] = useState([0, 0, 0]),
    [clock, setClock] = useState(Date.now()),
    [systemDark, setSystemDark] = useState(
      matchMedia("(prefers-color-scheme: dark)").matches,
    );
  const reducedMotion = useReducedMotion();
  const motion = s.settings.dynamicGlass && !reducedMotion;
  const backgrounds = useBackground(
    s.settings.backgroundId,
    motion,
    (backgroundId) =>
      setS((prev) => ({
        ...prev,
        settings: { ...prev.settings, backgroundId },
      })),
    setToast,
  );
  const lastCompletion = useRef("");
  const completionAudio = useRef<HTMLAudioElement | null>(null);
  const ref = useRef(s);
  ref.current = s;
  const audio = useRef<AudioContext | null>(null);
  const gains = useRef<GainNode[]>([]);
  const audioInit = useRef<Promise<void> | null>(null);
  const canSave = useRef(true);
  const [editing, setEditing] = useState<Task | null>(null);
  useEffect(() => {
    (async () => {
      try {
        const result = window.desktop
          ? await window.desktop.load()
          : { data: JSON.parse(localStorage.getItem("stillroom") || "null") };
        if (result.data) {
          const d = result.data;
          if (
            !d.settings ||
            !Array.isArray(d.tasks) ||
            !d.timer ||
            !Array.isArray(d.records) ||
            !Array.isArray(d.rounds)
          )
            throw Error("数据格式异常");
          setS(migrateState(d));
          if (result.recovered) setError("已从备份恢复数据。");
        }
      } catch {
        canSave.current = false;
        setError(
          "未能读取本地数据。已停止保存以保护原文件，请检查存储权限后重启。",
        );
      }
      setReady(true);
    })();
    const m = matchMedia("(prefers-color-scheme: dark)");
    const f = () => setSystemDark(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  useEffect(() => {
    if (!ready || !canSave.current) return;
    const id = setTimeout(() => {
      (window.desktop
        ? window.desktop.save(s)
        : Promise.resolve().then(() =>
            localStorage.setItem("stillroom", JSON.stringify(s)),
          )
      ).catch(() => setError("保存失败，请检查磁盘空间与权限。"));
    }, 180);
    return () => clearTimeout(id);
  }, [s, ready]);
  function settle(prev: State, now: number, pause = false): State {
    const r = advance(prev.timer, now);
    let next = {
      ...prev,
      timer: { ...r.timer, running: pause ? false : r.timer.running },
      records: mergeRecords(prev.records, r.segments),
    };
    if (r.finished) {
      const focus = prev.timer.phase === "focus";
      const cycle = focus ? prev.cycle + 1 : prev.cycle;
      const phase = focus ? (cycle % 4 === 0 ? "long" : "short") : "focus";
      next = {
        ...next,
        cycle,
        rounds: focus
          ? [
              ...prev.rounds,
              {
                date: dateKey(prev.timer.anchor + prev.timer.remaining * 1000),
              },
            ]
          : prev.rounds,
        timer: {
          ...next.timer,
          phase,
          duration: prev.settings[phase as "focus"] * 60,
          remaining: prev.settings[phase as "focus"] * 60,
          running: false,
        },
      };
      const msg = focus
        ? "本轮专注完成，休息一下吧。"
        : "休息结束，准备好再开始。";
      setToast(msg);
      const completionKey = `${prev.timer.phase}:${prev.timer.anchor}:${prev.timer.remaining}`;
      if (lastCompletion.current !== completionKey) {
        lastCompletion.current = completionKey;
        const sound = completionAudio.current ??= new Audio("./audio/complete.wav");
        sound.volume = 0.7;
        sound.currentTime = 0;
        void sound.play().catch(() => {});
        window.desktop?.notify(msg);
      }
    }
    return next;
  }
  useEffect(() => {
    const id = setInterval(() => {
      setClock(Date.now());
      if (ref.current.timer.running) setS((p) => settle(p, Date.now()));
    }, 1000);
    const off = window.desktop?.onPause((time) =>
      setS((p) => settle(p, time || Date.now(), true)),
    );
    return () => {
      clearInterval(id);
      off?.();
    };
  }, []);
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => setToast(""), 6000);
      return () => clearTimeout(id);
    }
  }, [toast]);
  const today = dateKey(clock);
  const seconds = s.records
    .filter((r) => r.date === today)
    .reduce((n, r) => n + r.seconds, 0);
  const completed = s.rounds.filter((r) => r.date === today).length;
  const active = s.tasks.find((t) => t.id === s.timer.taskId);
  const phaseNames: { [k: string]: string } = {
    focus: "专注",
    short: "短休息",
    long: "长休息",
  };
  function toggle() {
    setS((p) =>
      p.timer.running
        ? settle(p, Date.now(), true)
        : { ...p, timer: { ...p.timer, running: true, anchor: Date.now() } },
    );
  }
  function end() {
    setS((p) => {
      const n = settle(p, Date.now(), true);
      return {
        ...n,
        timer: {
          ...n.timer,
          duration: n.settings[n.timer.phase as "focus"] * 60,
          remaining: n.settings[n.timer.phase as "focus"] * 60,
          running: false,
        },
      };
    });
    setToast("本次实际专注时长已保存");
  }
  function selectTask(t: Task) {
    if (t.done) return;
    setS((p) => {
      const n = settle(p, Date.now());
      return { ...n, timer: { ...n.timer, taskId: t.id, taskName: t.name } };
    });
  }
  function updateTask(task: Task, remove = false) {
    setS((prev) => {
      const current = settle(prev, Date.now());
      const completing = !task.done;
      return {
        ...current,
        tasks: (remove
          ? current.tasks.filter((t) => t.id !== task.id)
          : current.tasks.map((t) =>
              t.id === task.id ? { ...t, done: !t.done } : t,
            )
        ).map((t, order) => ({ ...t, order })),
        timer:
          current.timer.taskId === task.id && (remove || completing)
            ? { ...current.timer, taskId: null, taskName: "" }
            : current.timer,
      };
    });
  }
  async function volume(i: number, v: number) {
    try {
      if (!audioInit.current) {
        const ctx = new AudioContext();
        audio.current = ctx;
        audioInit.current = (async () => {
          const buffers = await Promise.all(
            ["rain", "stream", "wind"].map(async (name) => {
              const response = await fetch("./audio/" + name + ".wav");
              if (!response.ok) throw Error("音频加载失败");
              return ctx.decodeAudioData(await response.arrayBuffer());
            }),
          );
          for (const buffer of buffers) {
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            const gain = ctx.createGain();
            gain.gain.value = 0;
            source.connect(gain).connect(ctx.destination);
            source.start();
            gains.current.push(gain);
          }
        })();
      }
      await audio.current!.resume();
      await audioInit.current;
      gains.current[i].gain.setTargetAtTime(
        v * 0.65,
        audio.current!.currentTime,
        0.2,
      );
      setVolumes((p) => p.map((x, j) => (j === i ? v : x)));
    } catch {
      audioInit.current = null;
      setToast("音频无法播放，请检查声音设备");
    }
  }
  const dark =
    s.settings.theme === "dark" ||
    (s.settings.theme === "system" && systemDark);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(clock);
    d.setDate(d.getDate() - 6 + i);
    const key = dateKey(d.getTime());
    return {
      label: ["日", "一", "二", "三", "四", "五", "六"][d.getDay()],
      minutes: s.records
        .filter((r) => r.date === key)
        .reduce((n, r) => n + r.seconds / 60, 0),
    };
  });
  const max = Math.max(60, ...days.map((d) => d.minutes));
  if (!ready) return <div className="loading">mikel学习桌 · 正在加载</div>;
  return (
    <GlassMotionContext.Provider value={motion}>
      <SceneContext.Provider value={backgrounds.display}>
        <main
          data-background={backgrounds.display.current.id}
          className={`${dark ? "dark" : ""} ${immersive ? "immersive" : ""} ${motion ? "motion-enabled" : "motion-disabled"}`}
        >
          <GlassFilters />
          <Landscape display={backgrounds.display} />
          <div className="veil" />
          <header>
            <div className="brand">
              <span className="brand-icon">
                <img src="./app-icon.png" alt="" />
              </span>
              <div>mikel学习桌</div>
            </div>
            <div className="header-actions">
              <span className="date">
                {new Date(clock).toLocaleDateString("zh-CN", {
                  month: "long",
                  day: "numeric",
                  weekday: "long",
                })}
              </span>
              <button
                className="icon"
                aria-label="设置"
                title="设置"
                onClick={() => setSettings(true)}
              >
                <Settings2 size={19} />
              </button>
              <button
                className="icon"
                aria-label="切换全屏"
                title="切换全屏"
                onClick={() => window.desktop?.fullscreen()}
              >
                <Maximize2 size={19} />
              </button>
            </div>
          </header>
          <nav className="mobile-tabs">
            {[
              ["tasks", "待办列表"],
              ["timer", "专注空间"],
              ["sound", "环境与统计"],
            ].map(([k, v]) => (
              <button
                className={tab === k ? "selected" : ""}
                onClick={() => setTab(k)}
                key={k}
              >
                {v}
              </button>
            ))}
          </nav>
          <div className="workspace">
            <TodoList
              tasks={s.tasks}
              activeId={s.timer.taskId}
              visible={tab === "tasks"}
              onAdd={(name) =>
                setS((p) => ({
                  ...p,
                  tasks: [
                    ...p.tasks,
                    {
                      id: crypto.randomUUID(),
                      name,
                      done: false,
                      order: p.tasks.length,
                    },
                  ],
                }))
              }
              onSelect={selectTask}
              onToggle={(task) => updateTask(task)}
              onDelete={(task) => updateTask(task, true)}
              onEdit={setEditing}
              onReorder={(filter, from, to) =>
                setS((p) => ({
                  ...p,
                  tasks: reorderTasks(p.tasks, filter, from, to),
                }))
              }
            />
            <Glass
              as="section"
              className={`timer-panel mobile-${tab === "timer" ? "show" : "hide"}`}
            >
              <div className="timer-top">
                <span>
                  <span className="live-dot" />{" "}
                  {s.timer.running ? "专注进行中" : "计时已暂停"}
                </span>
                <button
                  className="icon"
                  title={immersive ? "退出沉浸" : "沉浸模式"}
                  onClick={() => setImmersive(!immersive)}
                >
                  {immersive ? (
                    <Minimize2 size={18} />
                  ) : (
                    <Maximize2 size={18} />
                  )}
                </button>
              </div>
              <div
                className="phase-tabs sliding-tabs"
                style={
                  {
                    "--tab-index":
                      s.timer.phase === "focus"
                        ? 0
                        : s.timer.phase === "short"
                          ? 1
                          : 2,
                  } as React.CSSProperties
                }
              >
                {Object.entries(phaseNames).map(([k, v]) => (
                  <button
                    key={k}
                    disabled={s.timer.running}
                    className={s.timer.phase === k ? "selected" : ""}
                    onClick={() =>
                      setS((p) => ({
                        ...p,
                        timer: {
                          ...p.timer,
                          phase: k,
                          duration: p.settings[k as "focus"] * 60,
                          remaining: p.settings[k as "focus"] * 60,
                        },
                      }))
                    }
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="dial">
                <svg viewBox="0 0 260 260">
                  <circle className="track" cx="130" cy="130" r="119" />
                  <circle
                    className="progress"
                    cx="130"
                    cy="130"
                    r="119"
                    strokeDasharray="747.7"
                    strokeDashoffset={
                      747.7 * (1 - s.timer.remaining / s.timer.duration)
                    }
                  />
                </svg>
                <div className="dial-content">
                  <span className="eyebrow">{phaseNames[s.timer.phase]}</span>
                  <div className="time">
                    {String(Math.floor(s.timer.remaining / 60)).padStart(
                      2,
                      "0",
                    )}
                    <span>:</span>
                    {String(Math.floor(s.timer.remaining % 60)).padStart(
                      2,
                      "0",
                    )}
                  </div>
                  <span className="round">
                    第 {(s.cycle % 4) + 1} / 4 轮 · {phaseNames[s.timer.phase]}
                  </span>
                </div>
              </div>
              <div className="current-task">
                <span className="tiny-label">当前待办</span>
                <span>{active?.name || s.timer.taskName || "未关联待办"}</span>
              </div>
              <div className="timer-controls">
                <button
                  className="reset"
                  aria-label="结束并重置，保存已学习时间"
                  title="结束并重置，保存已学习时间"
                  onClick={end}
                >
                  <RotateCcw size={19} />
                </button>
                <Glass
                  as="button"
                  type="button"
                  className="start"
                  onClick={toggle}
                >
                  {s.timer.running ? (
                    <Pause size={18} fill="currentColor" />
                  ) : (
                    <Play size={18} fill="currentColor" />
                  )}
                  {s.timer.running
                    ? "暂停一下"
                    : s.timer.remaining === s.timer.duration
                      ? "开始" + phaseNames[s.timer.phase]
                      : "继续" + phaseNames[s.timer.phase]}
                </Glass>
                <span className="control-spacer" />
              </div>
            </Glass>
            <aside
              className={`right-stack mobile-${tab === "sound" ? "show" : "hide"}`}
            >
              <Glass as="section" className="sounds">
                <div className="panel-heading">
                  <div>
                    <h2>环境音</h2>
                  </div>
                  <Headphones size={20} />
                </div>
                {[CloudRain, Waves, Wind].map((Icon, i) => (
                  <div
                    className={`sound ${volumes[i] > 0 ? "playing" : ""}`}
                    key={i}
                  >
                    <button
                      title={volumes[i] > 0 ? "静音" : "播放"}
                      onClick={() => volume(i, volumes[i] > 0 ? 0 : 0.45)}
                    >
                      <Icon size={21} />
                    </button>
                    <div>
                      <span>{["细雨轻落", "林间溪流", "山野微风"][i]}</span>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step=".01"
                        aria-label={["雨声音量", "溪流音量", "风声音量"][i]}
                        value={volumes[i]}
                        onChange={(e) => volume(i, Number(e.target.value))}
                      />
                    </div>
                    <Volume2 size={14} />
                  </div>
                ))}
              </Glass>
              <Glass as="section" className="stats">
                <div className="panel-heading">
                  <h2>今日足迹</h2>
                  <ArrowUpRight size={19} />
                </div>
                <div className="stat-numbers">
                  <div>
                    <span>
                      <Clock3 size={12} /> 专注时长
                    </span>
                    <strong>
                      {Math.floor(seconds / 60)}
                      <small>分钟</small>
                    </strong>
                  </div>
                  <div>
                    <span>
                      <Target size={12} /> 完成专注
                    </span>
                    <strong>
                      {completed}
                      <small>轮</small>
                    </strong>
                  </div>
                </div>
                <div className="chart">
                  {days.map((d, i) => (
                    <div key={i} title={`${Math.floor(d.minutes)} 分钟`}>
                      <div className="bar-space">
                        <div
                          className={`bar ${i === 6 ? "today" : ""}`}
                          style={{
                            height: `${Math.max(4, (d.minutes / max) * 100)}%`,
                          }}
                        />
                      </div>
                      <span>{i === 6 ? "今" : d.label}</span>
                    </div>
                  ))}
                </div>
                <div className="chart-caption">最近七天</div>
              </Glass>
            </aside>
          </div>
          <footer>
            <span>
              <span className="live-dot" /> 离线空间 · 数据仅保存在此设备
            </span>
          </footer>
          <BackgroundPicker
            currentId={backgrounds.display.current.id}
            pending={backgrounds.pending}
            onSelect={(id) => {
              void backgrounds.select(id);
            }}
          />
          {immersive && (
            <button
              className="exit-immersive glass"
              onClick={() => setImmersive(false)}
            >
              <Minimize2 size={16} /> 退出沉浸
            </button>
          )}
          {toast && (
            <div role="status" className="toast glass">
              {toast}
            </div>
          )}
          {error && (
            <div role="alert" className="error">
              {error}
              <button onClick={() => setError("")}>
                <X size={14} />
              </button>
            </div>
          )}
          {editing && (
            <div className="modal-backdrop">
              <Glass
                as="form"
                className="modal"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!editing.name.trim()) return;
                  setS((p) => {
                    const n = settle(p, Date.now());
                    return {
                      ...n,
                      tasks: n.tasks.map((t) =>
                        t.id === editing.id
                          ? { ...t, name: editing.name.trim() }
                          : t,
                      ),
                      timer:
                        n.timer.taskId === editing.id
                          ? { ...n.timer, taskName: editing.name.trim() }
                          : n.timer,
                    };
                  });
                  setEditing(null);
                }}
              >
                <div className="panel-heading">
                  <h2>编辑任务</h2>
                  <button
                    type="button"
                    className="icon"
                    aria-label="取消"
                    title="取消"
                    onClick={() => setEditing(null)}
                  >
                    <X size={20} />
                  </button>
                </div>
                <input
                  className="edit-input"
                  aria-label="任务名称"
                  autoFocus
                  maxLength={100}
                  value={editing.name}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                />
                <button className="start" type="submit">
                  保存
                </button>
              </Glass>
            </div>
          )}
          {settings && (
            <div className="modal-backdrop">
              <Glass as="section" className="modal">
                <div className="panel-heading">
                  <h2>设置</h2>
                  <button
                    className="icon"
                    aria-label="关闭设置"
                    title="关闭设置"
                    onClick={() => setSettings(false)}
                  >
                    <X size={20} />
                  </button>
                </div>
                <p className="muted">调整计时将从下一个阶段生效。</p>
                {(["focus", "short", "long"] as const).map((k) => (
                  <label className="setting-row" key={k}>
                    {phaseNames[k]}时长{" "}
                    <span>
                      <input
                        type="number"
                        min="1"
                        max="180"
                        value={s.settings[k]}
                        onChange={(e) => {
                          const v = Math.max(
                            1,
                            Math.min(180, Number(e.target.value) || 1),
                          );
                          setS((p) => ({
                            ...p,
                            settings: { ...p.settings, [k]: v },
                            timer:
                              !p.timer.running &&
                              p.timer.remaining === p.settings[k] * 60 &&
                              p.timer.phase === k
                                ? {
                                    ...p.timer,
                                    duration: v * 60,
                                    remaining: v * 60,
                                  }
                                : p.timer,
                          }));
                        }}
                      />{" "}
                      分钟
                    </span>
                  </label>
                ))}
                <div className="setting-row">
                  外观{" "}
                  <select
                    aria-label="外观"
                    value={s.settings.theme}
                    onChange={(e) =>
                      setS((p) => ({
                        ...p,
                        settings: { ...p.settings, theme: e.target.value },
                      }))
                    }
                  >
                    <option value="system">跟随系统</option>
                    <option value="light">浅色</option>
                    <option value="dark">深色</option>
                  </select>
                </div>
                <label className="setting-row">
                  动态玻璃{" "}
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label="动态玻璃"
                    checked={s.settings.dynamicGlass}
                    onChange={(e) =>
                      setS((p) => ({
                        ...p,
                        settings: {
                          ...p.settings,
                          dynamicGlass: e.target.checked,
                        },
                      }))
                    }
                  />
                </label>
                {reducedMotion && (
                  <p className="muted">系统已启用减少动画，动态效果已暂停。</p>
                )}
                <p className="muted">
                  休眠和关闭应用时会暂停计时。
                  <br />
                  环境声为内置合成声景，无需联网。
                </p>
                <button className="start" onClick={() => setSettings(false)}>
                  完成
                </button>
              </Glass>
            </div>
          )}
        </main>
      </SceneContext.Provider>
    </GlassMotionContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
