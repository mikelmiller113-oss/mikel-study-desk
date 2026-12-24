export function dateKey(time) {
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function splitSession(start, end, taskId, taskName) {
  const parts = [];
  while (start < end) {
    const d = new Date(start);
    d.setHours(24, 0, 0, 0);
    const stop = Math.min(end, d.getTime());
    parts.push({
      id: crypto.randomUUID(),
      date: dateKey(start),
      seconds: (stop - start) / 1000,
      taskId,
      taskName,
    });
    start = stop;
  }
  return parts;
}
export function advance(timer, now) {
  if (!timer.running) return { timer, segments: [], finished: false };
  const elapsed = Math.max(
    0,
    Math.min((now - timer.anchor) / 1000, timer.remaining),
  );
  const finished = elapsed >= timer.remaining;
  return {
    timer: {
      ...timer,
      anchor: now,
      remaining: Math.max(0, timer.remaining - elapsed),
      running: !finished,
    },
    segments:
      timer.phase === "focus"
        ? splitSession(
            timer.anchor,
            timer.anchor + elapsed * 1000,
            timer.taskId,
            timer.taskName,
          )
        : [],
    finished,
  };
}
export function mergeRecords(records, segments) {
  const next = [...records];
  for (const segment of segments) {
    const last = next.at(-1);
    if (
      last &&
      last.date === segment.date &&
      last.taskId === segment.taskId &&
      last.taskName === segment.taskName
    )
      next[next.length - 1] = {
        ...last,
        seconds: last.seconds + segment.seconds,
      };
    else next.push(segment);
  }
  return next;
}
