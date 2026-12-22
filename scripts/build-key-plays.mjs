import {build} from "vite";
import fs from "node:fs";
const result=await build({configFile:false,publicDir:false,build:{write:false,assetsInlineLimit:100000000,chunkSizeWarningLimit:70000,rollupOptions:{input:"src/preview.tsx",output:{inlineDynamicImports:true}}}});
const js=result.output.find(x=>x.type==="chunk").code.replace(/<\/script/gi,"<\\/script");
const css=result.output.filter(x=>x.fileName.endsWith(".css")).map(x=>x.source).join("\n");
fs.mkdirSync("dist/downloads",{recursive:true});
fs.writeFileSync("dist/downloads/Hockey-Manager-27-Key-Plays.html",'<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Hockey Manager 27 · Ключевые моменты</title><style>'+css+'</style></head><body style="margin:0"><div id="root"></div><script type="module">'+js+'</script></body></html>');
