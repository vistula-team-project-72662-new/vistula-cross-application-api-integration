import test from "node:test";
import assert from "node:assert/strict";
import { handleTaskApi } from "../external-task-manager/task-api.js";

const base = new URL("https://example.test/external-task-manager/api/");
const config = {
  supabaseUrl: "https://example.supabase.co",
  supabasePublishableKey: "sb_publishable_test",
  tableName: "tasks",
  categoryTableName: "categories"
};

function makeRequest(path, method = "GET", body) {
  return new Request(new URL(path, base), {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

test("task filters are forwarded to the configured table", async () => {
  const response = await handleTaskApi(makeRequest("tasks?category_id=2&completed=false"), config, base, async url => {
    const target = new URL(url);
    assert.equal(target.pathname, "/rest/v1/tasks");
    assert.equal(target.searchParams.get("category_id"), "eq.2");
    assert.equal(target.searchParams.get("completed"), "eq.false");
    return Response.json([{ id: 1, title: "Example", category_id: 2 }]);
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json())[0].id, 1);
});

test("category and task writes use the documented routes and statuses", async () => {
  for (const [path, method, body, expected] of [
    ["categories", "POST", { name: "Research" }, 201],
    ["categories/2", "PATCH", { name: "Study" }, 200],
    ["tasks", "POST", { title: "Review", category_id: "2" }, 201],
    ["tasks/1", "PATCH", { completed: true }, 200],
    ["tasks/1", "DELETE", undefined, 204]
  ]) {
    const response = await handleTaskApi(makeRequest(path, method, body), config, base, async (url, options) => {
      assert.equal(options.method, method);
      if (body !== undefined) assert.deepEqual(JSON.parse(options.body), body);
      return Response.json([{ id: 1, ...body }]);
    });
    assert.equal(response.status, expected);
  }
});

test("invalid filters and bodies are rejected without contacting Supabase", async () => {
  const noFetch = () => { throw new Error("Unexpected upstream request"); };
  for (const request of [makeRequest("tasks?completed=yes"), makeRequest("tasks", "POST", { title: "Missing category" })]) {
    assert.equal((await handleTaskApi(request, config, base, noFetch)).status, 400);
  }
});
