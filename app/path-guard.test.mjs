// Run with: node --test app/ (from the repo root). No dependencies.
import assert from "node:assert/strict";
import { normalize } from "node:path";
import { test } from "node:test";
import { resolveGamePath } from "./path-guard.mjs";

const PAGE = normalize("/opt/world/web/dist");

test("the home path serves index.html", () => {
  assert.equal(resolveGamePath(PAGE, "/"), normalize(`${PAGE}/index.html`));
});

test("game files stay inside the page directory", () => {
  assert.equal(resolveGamePath(PAGE, "/assets/app.js"), normalize(`${PAGE}/assets/app.js`));
  assert.equal(resolveGamePath(PAGE, "/a%20b.txt"), normalize(`${PAGE}/a b.txt`));
});

test("a malformed % sequence gives null instead of throwing", () => {
  assert.equal(resolveGamePath(PAGE, "/%"), null);
  assert.equal(resolveGamePath(PAGE, "/%E0%A4%A"), null);
  assert.equal(resolveGamePath(PAGE, "/%ZZ"), null);
  assert.equal(resolveGamePath(PAGE, "/bad%"), null);
});

test("path traversal is refused", () => {
  assert.equal(resolveGamePath(PAGE, "/../secret"), null);
  assert.equal(resolveGamePath(PAGE, "/..%2Fsecret"), null);
  assert.equal(resolveGamePath(PAGE, "/%2e%2e/secret"), null);
  assert.equal(resolveGamePath(PAGE, "/assets/../../main.js"), null);
  assert.equal(resolveGamePath(PAGE, "/../dist-evil/x"), null);
});

test("an encoded backslash stays a plain file name on posix", () => {
  assert.equal(resolveGamePath(PAGE, "/..%5Csecret"), normalize(`${PAGE}/..\\secret`));
});

test("a sibling directory sharing the prefix is refused", () => {
  assert.equal(resolveGamePath(PAGE, "/../dist2/index.html"), null);
  assert.equal(resolveGamePath(PAGE + "/", "/../x"), null);
});
