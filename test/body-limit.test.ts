import assert from "node:assert/strict";
import test from "node:test";
import { PayloadTooLarge, readLimitedJson } from "../lib/body.ts";

test("a declared body over the cap is refused before it is read", async () => {
  const request = new Request("http://localhost/api/imkat/projects", { method: "POST" });
  Object.defineProperty(request, "headers", { value: new Headers({ "content-length": "250000" }) });
  Object.defineProperty(request, "body", {
    get() {
      throw new Error("body was read");
    },
  });
  await assert.rejects(readLimitedJson(request, 1000), PayloadTooLarge);
});

test("a stream over the cap is refused while it is still arriving", async () => {
  const request = new Request("http://localhost/api/imkat/projects", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "x".repeat(5000),
  });
  await assert.rejects(readLimitedJson(request, 1000), PayloadTooLarge);
});

test("a small project body still parses", async () => {
  const request = new Request("http://localhost/api/imkat/projects", {
    method: "POST",
    headers: { "content-type": "application/json", "content-length": "13" },
    body: "{\"name\":\"A\"}",
  });
  const body = (await readLimitedJson(request, 1000)) as { name: string };
  assert.equal(body.name, "A");
});
