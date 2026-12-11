import {readFile} from "node:fs/promises";

const files = {
  "/": ["./index.html", "text/html"],
  "/login": ["./login.html", "text/html"],
  "/app.js": ["../admin/app.js", "text/javascript"],
  "/dashboard.js": ["../admin/dashboard.js", "text/javascript"],
  "/style.css": ["../admin/style.css", "text/css"]
};

export async function loadAssets() {
  const entries = await Promise.all(Object.entries(files).map(async ([route, [file, type]]) => {
    const body = await readFile(new URL(file, import.meta.url), "utf8");
    return [route, { body, type: `${type}; charset=utf-8` }];
  }));
  return Object.fromEntries(entries);
}
