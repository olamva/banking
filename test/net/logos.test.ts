import assert from "node:assert/strict";
import { test } from "node:test";
import { iconLinks } from "../../src/net/logos.ts";

test("the large touch icon comes first, then the vector icon, then the defaults", () => {
  const html = `
    <link rel="icon" href="/favicon.ico" sizes="16x16">
    <link rel="stylesheet" href="/main.css">
    <link rel="icon" href="/favicon/favicon.svg" type="image/svg+xml">
    <link rel="apple-touch-icon" href="https://cdn.example.no/touch.png">`;
  assert.deepEqual(iconLinks(html, "https://www.example.no/start"), [
    "https://cdn.example.no/touch.png",
    "https://www.example.no/favicon/favicon.svg",
    "https://www.example.no/favicon.ico",
    "https://www.example.no/apple-touch-icon.png",
    "https://www.example.no/favicon.ico",
  ]);
});
