import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidUUID,
  sanitizeInput,
  validateImageFile,
  validateVideoFile,
} from "../src/lib/utils.ts";

test("isValidUUID accepts canonical UUIDs only", () => {
  assert.equal(isValidUUID("a12fd9ed-4777-4b4e-9f11-6d6581cf4429"), true);
  assert.equal(isValidUUID("A12FD9ED-4777-4B4E-9F11-6D6581CF4429"), true);
  assert.equal(isValidUUID("a12fd9ed-4777-4b4e-9f11-6d6581cf442"), false);
  assert.equal(isValidUUID("not-a-uuid"), false);
  assert.equal(isValidUUID(""), false);
});

test("sanitizeInput escapes markup and enforces a length cap", () => {
  assert.equal(
    sanitizeInput('<script>alert("x")</script>'),
    "&lt;script&gt;alert(&quot;x&quot;)&lt;&#x2F;script&gt;"
  );
  assert.equal(sanitizeInput("  hello  "), "hello");
  assert.equal(sanitizeInput("abcdef", 3), "abc");
});

test("validateImageFile enforces type and size", () => {
  const ok = new File([new Uint8Array(8)], "photo.png", { type: "image/png" });
  assert.equal(validateImageFile(ok), null);

  const wrongType = new File(["x"], "photo.gif", { type: "image/gif" });
  assert.match(validateImageFile(wrongType), /JPEG, PNG/);

  const tooBig = new File(["x"], "huge.jpg", { type: "image/jpeg" });
  Object.defineProperty(tooBig, "size", { value: 10 * 1024 * 1024 + 1 });
  assert.match(validateImageFile(tooBig), /10MB/);
});

test("validateVideoFile enforces type and size", () => {
  const ok = new File(["x"], "clip.mp4", { type: "video/mp4" });
  assert.equal(validateVideoFile(ok), null);

  const wrongType = new File(["x"], "clip.avi", { type: "video/avi" });
  assert.match(validateVideoFile(wrongType), /MP4, WebM/);

  const tooBig = new File(["x"], "huge.mp4", { type: "video/mp4" });
  Object.defineProperty(tooBig, "size", { value: 100 * 1024 * 1024 + 1 });
  assert.match(validateVideoFile(tooBig), /100MB/);
});
