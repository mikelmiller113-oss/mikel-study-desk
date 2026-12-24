import { getScene } from "./scenes.mjs";
export function normalizeTasks(tasks) {
  return tasks
    .map((task, index) => ({
      ...task,
      order: Number.isFinite(task.order) ? task.order : index,
    }))
    .sort((a, b) => a.order - b.order)
    .map((task, order) => ({ ...task, order }));
}
export function visibleTasks(tasks, filter) {
  return tasks.filter(
    (task) => filter === "all" || (filter === "done" ? task.done : !task.done),
  );
}
// Reorder only the visible slots; hidden tasks retain their absolute positions.
export function reorderTasks(tasks, filter, fromId, toId) {
  const visible = visibleTasks(tasks, filter);
  const from = visible.findIndex((t) => t.id === fromId),
    to = visible.findIndex((t) => t.id === toId);
  if (from < 0 || to < 0 || from === to) return tasks;
  const reordered = [...visible];
  const [moved] = reordered.splice(from, 1);
  reordered.splice(to, 0, moved);
  const ids = new Set(visible.map((t) => t.id));
  let i = 0;
  return tasks.map((task, order) => ({
    ...(ids.has(task.id) ? reordered[i++] : task),
    order,
  }));
}
export function migrateState(data) {
  const tasks = normalizeTasks(data.tasks);
  const selected = tasks.find((t) => t.id === data.timer.taskId && !t.done);
  return {
    ...data,
    schemaVersion: 2,
    tasks,
    settings: {
      ...data.settings,
      dynamicGlass: data.settings.dynamicGlass !== false,
      backgroundId: getScene(data.settings.backgroundId).id,
    },
    timer: {
      ...data.timer,
      duration: data.timer.duration || data.settings[data.timer.phase] * 60,
      running: false,
      anchor: 0,
      taskId: selected?.id ?? null,
      taskName: selected?.name ?? "",
    },
  };
}
