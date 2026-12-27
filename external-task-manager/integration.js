import { enableTaskApi } from "./api-register.js";

const byId = id => document.getElementById(id);
const ui = {
  connect: byId("connect"), refresh: byId("refresh"), status: byId("integration-status"),
  controls: byId("manager-controls"), categoryForm: byId("external-category-form"),
  categoryName: byId("external-category-name"), categoryLabel: byId("category-label"),
  categorySave: byId("category-save"), categoryCancel: byId("category-cancel"),
  categories: byId("external-categories"), taskForm: byId("external-task-form"),
  title: byId("external-title"), description: byId("external-description"),
  category: byId("external-category"), taskSave: byId("task-save"), taskCancel: byId("task-cancel"),
  tasks: byId("external-tasks"), filterCategory: byId("external-filter-category"),
  filterStatus: byId("external-filter-status")
};

let apiBase = null;
let categories = [];
let tasks = [];
let editingCategory = null;
let editingTask = null;
let busy = false;

function status(message, kind = "info") {
  ui.status.textContent = message;
  ui.status.dataset.kind = kind;
}

function setBusy(value) {
  busy = value;
  ui.controls.disabled = value || !apiBase;
  ui.connect.disabled = value;
  ui.refresh.disabled = value || !apiBase;
}

async function request(path, method = "GET", body) {
  if (!apiBase) throw new Error("Connect to the external manager first.");
  const response = await fetch(new URL(path, apiBase), {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (response.status === 204) return null;
  let data;
  try { data = await response.json(); } catch { throw new Error(`Invalid API response (HTTP ${response.status}).`); }
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

function action(label, callback, danger = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `button button-small ${danger ? "button-danger" : "button-secondary"}`;
  button.textContent = label;
  button.addEventListener("click", callback);
  return button;
}

function option(value, label) {
  const item = document.createElement("option");
  item.value = value;
  item.textContent = label;
  return item;
}

function resetCategory() {
  editingCategory = null;
  ui.categoryForm.reset();
  ui.categoryLabel.textContent = "New category";
  ui.categorySave.textContent = "Add category";
  ui.categoryCancel.hidden = true;
}

function resetTask() {
  editingTask = null;
  ui.taskForm.reset();
  ui.taskSave.textContent = "Add task";
  ui.taskCancel.hidden = true;
}

function editCategory(category) {
  editingCategory = category.id;
  ui.categoryName.value = category.name;
  ui.categoryLabel.textContent = "Edit category";
  ui.categorySave.textContent = "Save category";
  ui.categoryCancel.hidden = false;
  ui.categoryName.focus();
}

function editTask(task) {
  editingTask = task.id;
  ui.title.value = task.title;
  ui.description.value = task.description || "";
  ui.category.value = String(task.category_id);
  ui.taskSave.textContent = "Save task";
  ui.taskCancel.hidden = false;
  ui.title.focus();
}

function render() {
  const selected = ui.category.value;
  const filter = ui.filterCategory.value;
  ui.category.replaceChildren(option("", "Select a category"));
  ui.filterCategory.replaceChildren(option("", "All categories"));
  ui.categories.replaceChildren();
  const names = new Map();
  for (const category of categories) {
    const id = String(category.id);
    names.set(id, category.name);
    ui.category.append(option(id, category.name));
    ui.filterCategory.append(option(id, category.name));
    const item = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = category.name;
    const actions = document.createElement("div");
    actions.className = "external-actions";
    actions.append(action("Edit", () => editCategory(category)), action("Delete", () => {
      if (window.confirm(`Delete category “${category.name}”? Categories with tasks cannot be deleted.`)) {
        mutate(`categories/${encodeURIComponent(id)}`, "DELETE", undefined, "Category deleted.", () => {
          if (String(editingCategory) === id) resetCategory();
        });
      }
    }, true));
    item.append(name, actions);
    ui.categories.append(item);
  }
  if (!categories.length) ui.categories.append(emptyItem("No categories yet."));
  if (names.has(selected)) ui.category.value = selected;
  if (names.has(filter)) ui.filterCategory.value = filter;
  ui.taskSave.disabled = !categories.length;
  ui.tasks.replaceChildren();
  for (const task of tasks) {
    const item = document.createElement("li");
    const line = document.createElement("label");
    line.className = "external-task-line";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = Boolean(task.completed);
    check.addEventListener("change", () => {
      const completed = check.checked;
      check.checked = Boolean(task.completed);
      mutate(`tasks/${encodeURIComponent(task.id)}`, "PATCH", { completed }, "Task status updated.");
    });
    const title = document.createElement("span");
    title.textContent = task.title;
    line.append(check, title);
    const details = document.createElement("p");
    details.className = "external-task-details";
    details.textContent = [names.get(String(task.category_id)) || "Unknown category", task.description].filter(Boolean).join(" · ");
    const actions = document.createElement("div");
    actions.className = "external-actions";
    actions.append(action("Edit", () => editTask(task)), action("Delete", () => {
      if (window.confirm(`Delete task “${task.title}”?`)) {
        mutate(`tasks/${encodeURIComponent(task.id)}`, "DELETE", undefined, "Task deleted.", () => {
          if (String(editingTask) === String(task.id)) resetTask();
        });
      }
    }, true));
    item.append(line, details, actions);
    ui.tasks.append(item);
  }
  if (!tasks.length) ui.tasks.append(emptyItem("No tasks found."));
}

function emptyItem(message) {
  const item = document.createElement("li");
  item.textContent = message;
  return item;
}

async function load() {
  const nextCategories = await request("categories");
  if (!Array.isArray(nextCategories)) throw new Error("Unexpected API data.");
  if (ui.filterCategory.value && !nextCategories.some(item => String(item.id) === ui.filterCategory.value)) {
    ui.filterCategory.value = "";
  }
  const filters = new URLSearchParams();
  if (ui.filterCategory.value) filters.set("category_id", ui.filterCategory.value);
  if (ui.filterStatus.value) filters.set("completed", ui.filterStatus.value);
  const query = filters.toString();
  const nextTasks = await request(`tasks${query ? `?${query}` : ""}`);
  if (!Array.isArray(nextTasks)) throw new Error("Unexpected API data.");
  categories = nextCategories;
  tasks = nextTasks;
  render();
}

async function mutate(path, method, body, message, afterSave) {
  if (busy) return;
  setBusy(true);
  let saved = false;
  try {
    await request(path, method, body);
    saved = true;
    if (afterSave) afterSave();
    await load();
    status(message, "success");
  } catch (error) {
    status(saved ? `Saved, but refresh failed. ${error.message}` : error.message, "error");
  } finally { setBusy(false); }
}

async function refresh() {
  if (busy || !apiBase) return;
  setBusy(true);
  try {
    await load();
    status("External tasks and categories loaded.", "success");
  } catch (error) { status(error.message, "error"); }
  finally { setBusy(false); }
}

async function connect() {
  if (busy) return;
  setBusy(true);
  status("Connecting to the external API…");
  try {
    apiBase = await enableTaskApi();
    await load();
    ui.controls.hidden = false;
    ui.connect.textContent = "Reconnect";
    status("Connected to the external Task Manager.", "success");
  } catch (error) {
    apiBase = null;
    ui.controls.hidden = true;
    status(`Connection failed. ${error.message}`, "error");
  } finally { setBusy(false); }
}

ui.categoryForm.addEventListener("submit", event => {
  event.preventDefault();
  const name = ui.categoryName.value.trim();
  if (!name) return;
  const path = editingCategory === null ? "categories" : `categories/${encodeURIComponent(editingCategory)}`;
  mutate(path, editingCategory === null ? "POST" : "PATCH", { name }, "Category saved.", resetCategory);
});
ui.taskForm.addEventListener("submit", event => {
  event.preventDefault();
  const title = ui.title.value.trim();
  const category_id = ui.category.value;
  if (!title || !category_id) return;
  const body = { title, description: ui.description.value.trim() || null, category_id };
  const path = editingTask === null ? "tasks" : `tasks/${encodeURIComponent(editingTask)}`;
  mutate(path, editingTask === null ? "POST" : "PATCH", body, "Task saved.", resetTask);
});
ui.categoryCancel.addEventListener("click", resetCategory);
ui.taskCancel.addEventListener("click", resetTask);
ui.filterCategory.addEventListener("change", refresh);
ui.filterStatus.addEventListener("change", refresh);
ui.connect.addEventListener("click", connect);
ui.refresh.addEventListener("click", refresh);

// The parent controls only this interface's zoom. Its viewport scrolls independently.
if (window.parent !== window) {
  window.addEventListener("message", event => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    if (event.data?.type !== "task-manager-zoom" || !Number.isFinite(event.data.zoom)) return;
    const zoom = Math.max(70, Math.min(150, event.data.zoom));
    byId("integration-content").style.zoom = `${zoom}%`;
  });
}

connect();
