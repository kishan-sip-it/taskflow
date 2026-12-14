import { neon } from "@neondatabase/serverless";

// With DATABASE_URL set (e.g. on Vercel with Neon), tasks are kept in Postgres.
// Without it (local dev), tasks live in memory and reset when the server restarts.
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;

let nextId = 4;

const seedTodos = [
  {
    id: 1,
    text: "Explore the Day 2 project",
    completed: true,
    status: "Completed",
    priority: "Low",
    description: "Review the React + Node project structure.",
    assignee: "Kishan",
    dueDate: ""
  },
  {
    id: 2,
    text: "Build the Kanban workflow",
    completed: false,
    status: "InProgress",
    priority: "High",
    description: "Implement drag-and-drop task movement across board columns.",
    assignee: "Kishan",
    dueDate: ""
  },
  {
    id: 3,
    text: "Verify CRUD operations",
    completed: false,
    status: "Pending",
    priority: "Medium",
    description: "Create, edit, complete, move and delete a task.",
    assignee: "Kishan",
    dueDate: ""
  }
];

let todos = seedTodos.map((todo) => ({ ...todo }));

function normalizeTask(input, fallback = {}) {
  const title = typeof input?.title === "string"
    ? input.title.trim()
    : typeof input?.text === "string"
      ? input.text.trim()
      : fallback.text || "";

  const status = ["Pending", "InProgress", "Completed"].includes(input?.status)
    ? input.status
    : fallback.status || (input?.completed ? "Completed" : "Pending");

  return {
    ...fallback,
    text: title,
    completed: status === "Completed",
    status,
    priority: ["High", "Medium", "Low"].includes(input?.priority)
      ? input.priority
      : fallback.priority || "Medium",
    description: typeof input?.description === "string"
      ? input.description.trim()
      : fallback.description || "",
    assignee: typeof input?.assignee === "string" && input.assignee.trim()
      ? input.assignee.trim()
      : fallback.assignee || "Kishan",
    dueDate: typeof input?.dueDate === "string" ? input.dueDate : fallback.dueDate || ""
  };
}

let ready = null;

function ensureTable() {
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS todos (id SERIAL PRIMARY KEY, data JSONB NOT NULL)`;
    const [{ count }] = await sql`SELECT COUNT(*)::int AS count FROM todos`;
    if (count === 0) {
      for (const { id: _id, ...data } of seedTodos) {
        await sql`INSERT INTO todos (data) VALUES (${JSON.stringify(data)}::jsonb)`;
      }
    }
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

const fromRow = (row) => ({ ...row.data, id: row.id });

export async function listTodos() {
  if (!sql) return todos;

  await ensureTable();
  const rows = await sql`SELECT id, data FROM todos ORDER BY id`;
  return rows.map(fromRow);
}

export async function createTodo(input) {
  if (!sql) {
    const todo = normalizeTask(input, { id: nextId++ });
    todos.push(todo);
    return todo;
  }

  await ensureTable();
  const { id: _id, ...data } = normalizeTask(input);
  const [row] = await sql`INSERT INTO todos (data) VALUES (${JSON.stringify(data)}::jsonb) RETURNING id, data`;
  return fromRow(row);
}

export async function updateTodo(id, changes) {
  if (!sql) {
    const index = todos.findIndex((todo) => todo.id === id);
    if (index === -1) return null;

    const current = todos[index];
    todos[index] = {
      ...normalizeTask(changes, current),
      id: current.id
    };

    return todos[index];
  }

  await ensureTable();
  const [existing] = await sql`SELECT id, data FROM todos WHERE id = ${id}`;
  if (!existing) return null;

  const { id: _id, ...data } = normalizeTask(changes, existing.data);
  const [row] = await sql`UPDATE todos SET data = ${JSON.stringify(data)}::jsonb WHERE id = ${id} RETURNING id, data`;
  return fromRow(row);
}

export async function deleteTodo(id) {
  if (!sql) {
    const index = todos.findIndex((todo) => todo.id === id);
    if (index === -1) return false;

    todos.splice(index, 1);
    return true;
  }

  await ensureTable();
  const rows = await sql`DELETE FROM todos WHERE id = ${id} RETURNING id`;
  return rows.length > 0;
}
