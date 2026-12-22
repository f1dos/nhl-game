import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const dist = path.join(root, "dist");
fs.mkdirSync(path.join(dist, "downloads"), { recursive: true });
await import("./build-preview.mjs");
fs.copyFileSync(path.join(dist,"downloads","Hockey-Manager-27-preview.html"),path.join(dist,"downloads","Hockey-Manager-27.html"));
console.log("Built standalone game previews.");
