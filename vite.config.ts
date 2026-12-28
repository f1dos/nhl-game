import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

// Standalone HTML builds bypass this config and keep embedded images.
const atlases = new Map([
  ["../assets/match-night/face-pages.json", ["faces", "webp", "webp"]],
  ["../assets/regen-portraits.json", ["prospect", "jpeg", "jpg"]],
  [
    "../assets/regen-portraits-expansion.json",
    ["prospect-extra", "jpeg", "jpg"],
  ],
]);
const prefix = "\0hm27/";
const clubMarks = "../assets/clubhouse/additional-crests.json";
function careerAssets(): Plugin {
  return {
    name: "hm27-career-assets",
    enforce: "pre",
    apply: "build",
    resolveId(source, importer) {
      if (atlases.has(source) || source === clubMarks) return prefix + source + ".js";
      // These two engine consumers need NHL results only. Keep the full
      // data for the player profile in its own on-demand chunk.
      if (
        source === "../data/pre-career-stats.json" &&
        importer &&
        /\/src\/engine\/(awards|playmaking)\.ts$/.test(importer)
      )
        return prefix + source + ".js";
    },
    load(id) {
      if (!id.startsWith(prefix)) return;
      const source = id.slice(prefix.length, -3);
      const file = new URL("./src/" + source.slice(3), import.meta.url);
      this.addWatchFile(fileURLToPath(file));
      const data = JSON.parse(readFileSync(file, "utf8"));
      // Resolve logos locally, without putting the raster bytes in the JS
      // bundle or in a save. Emit once per team into the Textures pack.
      if (source === clubMarks) {
        const entries = new Map<string,string>();
        const add=(code:string,ext:string,bytes:Buffer)=>{
          if(entries.has(code))this.error("Duplicate club crest "+code);
          const ref=this.emitFile({type:"asset",name:"crest-"+code+"."+ext,source:bytes});
          entries.set(code,JSON.stringify(code)+":import.meta.ROLLUP_FILE_URL_"+ref);
        };
        for (const [code,uri] of Object.entries(data as Record<string,string>)) {
          const image=/^data:image\/(png|webp|jpeg);base64,(.+)$/.exec(uri);
          if (!image) return this.error("Invalid club crest "+code);
          add(code,image[1]==="jpeg"?"jpg":image[1],Buffer.from(image[2],"base64"));
        }
        const dir=new URL("marks/",file);
        for (const name of readdirSync(dir).sort()) {
          if (!/^[A-Z0-9]+\.(png|webp|jpg)$/.test(name)) continue;
          const path=new URL(name,dir);
          this.addWatchFile(fileURLToPath(path));
          const [code,ext]=name.split(".");
          add(code,ext,readFileSync(path));
        }
        return "export default {"+[...entries.values()].join(",")+"};";
      }
      const atlas = atlases.get(source);
      if (!atlas) {
        const seasons: Record<string, unknown[][]> = {};
        for (const [key, rows] of Object.entries(
          data as Record<string, unknown[][]>,
        )) {
          const sample = rows
            .filter((r) => r[1] === "NHL")
            .map(([year, league, , phase, gp, g, a]) => [
              year,
              league,
              null,
              phase,
              gp,
              g,
              a,
            ]);
          if (sample.length) seasons[key] = sample;
        }
        return "export default " + JSON.stringify(seasons) + ";";
      }
      const [name, mime, extension] = atlas;
      const header = "data:image/" + mime + ";base64,";
      const urls = (data as string[]).map((page, i) => {
        if (!page.startsWith(header))
          this.error("Invalid image " + name + " " + i);
        const ref = this.emitFile({
          type: "asset",
          name: name + "-" + i + "." + extension,
          source: Buffer.from(page.slice(header.length), "base64"),
        });
        return "import.meta.ROLLUP_FILE_URL_" + ref;
      });
      return "export default [" + urls.join(",") + "];";
    },
  };
}

export default defineConfig({
  plugins: [careerAssets()],
  build: { rollupOptions: { input: ["index.html", "key-plays.html"] } },
});
