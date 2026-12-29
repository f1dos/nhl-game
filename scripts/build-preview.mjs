// Builds single-file previews with the 3D arena inlined (the regular build
// loads it lazily, which a file:// page cannot do):
//   dist/downloads/Hockey-Manager-27-preview.html          full game
//   dist/downloads/Hockey-Manager-27-broadcast-demo.html   live match broadcast
import fs from "node:fs";
import path from "node:path";
import { build } from "vite";

const root = process.cwd();
const out = path.join(root, "dist-preview");
await build({ configFile: false,
  root,
  base: "./",
  logLevel: "warn",
  build: {
    outDir: out,
    // Both previews move outside dist. Include the lobby photo and any new
    // imported artwork as well as the arena and audio.
    assetsInlineLimit: 100_000_000,
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
let html = fs.readFileSync(path.join(out, "index.html"), "utf8");
html = html.replace(/<script[^>]+src="([^"]+)"[^>]*><\/script>/g, (_, src) =>
  '<script type="module">' +
  fs.readFileSync(path.join(out, src), "utf8").replace(/<\/script/gi, "<\\/script") +
  "</script>",
);
html = html.replace(/<link[^>]+href="([^"]+\.css)"[^>]*>/g, (_, src) =>
  "<style>" + fs.readFileSync(path.join(out, src), "utf8") + "</style>",
);
const downloads = path.join(root, "dist", "downloads");
// Vite emits index.html favicons even with a high inline limit. The same
// reference can be reused by new URL(..., import.meta.url) in the app.
const icon=html.match(/<link rel="icon"[^>]*href="(\.\/assets\/manager-icon-[^"]+\.jpg)"/)?.[1];
if(icon)html=html.replaceAll(icon,"data:image/jpeg;base64,"+fs.readFileSync(path.join(out,icon)).toString("base64"));
const loose=html.match(/\.\/assets\/[\w-]+\.(?:png|webp|jpg|svg|gif|glb|hdr|wav|bin|woff2?)/i);
if(loose)throw Error("Offline game still references "+loose[0]);
fs.mkdirSync(downloads, { recursive: true });
fs.writeFileSync(path.join(downloads, "Hockey-Manager-27-preview.html"), html);
fs.writeFileSync(
  path.join(downloads, "Hockey-Manager-27-broadcast-demo.html"),
  html.replace("<head>", '<head><script>window.__NHL_DEMO__="broadcast"</script>'),
);
fs.writeFileSync(path.join(downloads,"Hockey-Manager-27-model-lab.html"), html.replace("<head>", '<head><script>window.__NHL_DEMO__="models"</script>'));
fs.rmSync(out, { recursive: true, force: true });
console.log("Built single-file previews in dist/downloads.");
