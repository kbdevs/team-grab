import { expect, test } from "vite-plus/test";
import { parseTarget } from "../src/utils/parse-target.js";

test.each([
  ["3000", "http://localhost:3000/"],
  ["localhost:5173", "http://localhost:5173/"],
  ["127.0.0.1:8080/docs", "http://127.0.0.1:8080/docs"],
  ["https://my-app.pages.dev/pricing?a=1", "https://my-app.pages.dev/pricing?a=1"],
  ["calm-river.trycloudflare.com", "https://calm-river.trycloudflare.com/"],
])("reads %s", (value, expected) => {
  expect(parseTarget(value).href).toBe(expected);
});

test.each(["file:///etc/passwd", "ftp://example.com", "not a link", "99999"])(
  "refuses %s",
  (value) => {
    expect(() => parseTarget(value)).toThrow();
  },
);
