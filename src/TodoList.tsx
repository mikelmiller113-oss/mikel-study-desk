import React, { useRef, useState } from "react";
import {
  Check,
  Plus,
  Trash2,
  Pencil,
  ChevronUp,
  ChevronDown,
  GripVertical,
  ListTodo,
} from "lucide-react";
import { Glass } from "./Glass";
import { visibleTasks } from "./todo.mjs";
export type Task = { id: string; name: string; done: boolean; order: number };
type Props = {
  tasks: Task[];
  activeId: string | null;
  visible: boolean;
  onAdd: (name: string) => void;
  onSelect: (task: Task) => void;
  onToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onReorder: (filter: string, from: string, to: string) => void;
};
export function TodoList({
  tasks,
  activeId,
  visible,
  onAdd,
  onSelect,
  onToggle,
  onDelete,
  onEdit,
  onReorder,
}: Props) {
  const [input, setInput] = useState(""),
    [filter, setFilter] = useState("pending"),
    [dragging, setDragging] = useState<string | null>(null),
    [over, setOver] = useState<string | null>(null),
    [status, setStatus] = useState("");
  const dragId = useRef<string | null>(null);
  const shown = visibleTasks(tasks, filter) as Task[];
  function reorder(from: string, to: string) {
    onReorder(filter, from, to);
    setStatus("待办顺序已更新");
    setDragging(null);
    setOver(null);
    dragId.current = null;
  }
  return (
    <Glass
      as="aside"
      className={`tasks mobile-${visible ? "show" : "hide"}`}
      aria-label="待办列表"
    >
      <div className="panel-heading">
        <h2>
          To-do List{" "}
          <span className="count">{tasks.filter((t) => !t.done).length}</span>
        </h2>
        <ListTodo size={20} />
      </div>
      <div
        className="todo-tabs sliding-tabs"
        role="group"
        aria-label="待办筛选"
        style={
          {
            "--tab-index": filter === "all" ? 0 : filter === "pending" ? 1 : 2,
          } as React.CSSProperties
        }
      >
        {(
          [
            ["all", "全部"],
            ["pending", "未完成"],
            ["done", "已完成"],
          ] as const
        ).map(([key, label]) => (
          <button
            type="button"
            aria-pressed={filter === key}
            className={filter === key ? "selected" : ""}
            key={key}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim()) return;
          onAdd(input.trim());
          setInput("");
          if (filter === "done") setFilter("pending");
        }}
      >
        <input
          aria-label="新任务"
          placeholder="添加待办"
          maxLength={100}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <Glass
          as="button"
          type="submit"
          className="add"
          aria-label="添加任务"
          title="添加任务"
        >
          <Plus size={18} />
        </Glass>
      </form>
      <div className="task-list">
        {shown.length === 0 ? (
          <div className="empty">
            <ListTodo size={27} />
            <p>{filter === "done" ? "暂无已完成任务" : "暂无待办"}</p>
          </div>
        ) : (
          shown.map((task, index) => (
            <div
              className={`task ${task.done ? "done" : ""} ${activeId === task.id ? "active" : ""} ${dragging === task.id ? "dragging" : ""} ${over === task.id && dragging !== task.id ? "drop-target" : ""}`}
              data-task-id={task.id}
              key={task.id}
              onDragOver={(e) => {
                if (dragId.current) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setOver(task.id);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragId.current) reorder(dragId.current, task.id);
              }}
            >
              <span
                className="drag-handle"
                draggable
                role="img"
                aria-label="拖动排序"
                title="拖动排序"
                onDragStart={(e) => {
                  dragId.current = task.id;
                  setDragging(task.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", task.id);
                }}
                onDragEnd={() => {
                  dragId.current = null;
                  setDragging(null);
                  setOver(null);
                }}
              >
                <GripVertical size={14} />
              </span>
              <button
                type="button"
                className="checkbox"
                role="checkbox"
                aria-checked={task.done}
                aria-label={task.done ? "标记未完成" : "完成任务"}
                onClick={() => onToggle(task)}
              >
                {task.done && <Check size={13} />}
              </button>
              <button
                className="task-name"
                type="button"
                disabled={task.done}
                onClick={() => onSelect(task)}
                aria-pressed={activeId === task.id}
                title={task.done ? "已完成任务" : "选择为当前任务"}
              >
                {task.name}
              </button>
              <div className="task-actions">
                <button
                  type="button"
                  className="task-edit"
                  aria-label="上移任务"
                  title="上移任务"
                  disabled={index === 0}
                  onClick={() => reorder(task.id, shown[index - 1].id)}
                >
                  <ChevronUp size={13} />
                </button>
                <button
                  type="button"
                  className="task-edit"
                  aria-label="下移任务"
                  title="下移任务"
                  disabled={index === shown.length - 1}
                  onClick={() => reorder(task.id, shown[index + 1].id)}
                >
                  <ChevronDown size={13} />
                </button>
                <button
                  type="button"
                  className="task-edit"
                  aria-label="编辑任务"
                  title="编辑任务"
                  onClick={() => onEdit({ ...task })}
                >
                  <Pencil size={12} />
                </button>
                <button
                  type="button"
                  className="task-edit"
                  aria-label="删除任务"
                  title="删除任务"
                  onClick={() => onDelete(task)}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
      <div className="task-footer">
        <span>
          {shown.length} 项 · {tasks.filter((t) => t.done).length} 项已完成
        </span>
        <span>支持拖动排序</span>
      </div>
      <span className="sr-only" role="status">
        {status}
      </span>
    </Glass>
  );
}
