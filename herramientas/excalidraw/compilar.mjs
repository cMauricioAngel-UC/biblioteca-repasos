// Ejecutar desde el directorio que contiene package-lock.json.
import { build } from "esbuild";
import { readFileSync, writeFileSync, cpSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
const outdir = resolve(process.argv[2] || "../../web/taller/vendor/excalidraw");
const prod = "node_modules/@excalidraw/excalidraw/dist/prod";
const result = await build({
  stdin: {contents: `
    import React from "react";
    import ReactDOM from "react-dom";
    import * as lib from "@excalidraw/excalidraw";
    Object.assign(window,{React, ReactDOM, ExcalidrawLib:lib});
    export default lib;`, resolveDir:process.cwd()},
  entryNames:"editor", chunkNames:"mod/[name]-[hash]", outdir,
  bundle:true, splitting:true, format:"esm", target:"es2022", minify:true,
  legalComments:"external", metafile:true, conditions:["production"],
  define:{"process.env.NODE_ENV":'"production"'},
  plugins:[{name:"integracion-0181", setup(builder){
    builder.onLoad({filter:/excalidraw\/dist\/prod\/(index|chunk-K2UTITRG|chunk-6U3AYISY)\.js$/}, ({path})=>{
      let contents=readFileSync(path,"utf8");
      function change(from,to){
        if(contents.split(from).length!==2) throw Error("Revisar compatibilidad de " + from);
        contents=contents.replace(from,to);
      }
      if(path.endsWith("/index.js")){
        change('"data-testid":"main-menu-trigger"', '"aria-label":"Menú de la pizarra","aria-expanded":n.openMenu==="canvas","data-testid":"main-menu-trigger"');
        change('"aria-label":g("buttons.resetZoom")','"aria-label":g("buttons.resetZoom")+" "+(o.zoom.value*100).toFixed(0)+"%"');
        change('Ae(window,"unload",this.onUnload,!1)', 'Ae(window,"pagehide",this.onUnload,!1)');
        // El pie móvil no es una barra superior. Calcular el alto relativo al lienzo.
        change('querySelector(".App-toolbar")?.getBoundingClientRect()?.bottom??0,r=this.excalidrawContainerRef',
          'querySelector(".App-toolbar:not(footer)")?.getBoundingClientRect()?.bottom??0,r=this.excalidrawContainerRef');
        change('i=16;return qo().rtl?{top:t+i', 'i=16;t=Math.max(t-this.state.offsetTop,this.state.viewModeEnabled?48:0);return qo().rtl?{top:t+i');
        change('bottom:i,left:Math.max(n?.right??0,0)+i', 'bottom:this.device.editor.isMobile?78:48,left:Math.max((n?.right??0)-this.state.offsetLeft,0)+i');
        // Presentar la acción nativa zoomToFit también como botón de ZoomActions.
        change('name:"zoomToFit",label:', 'name:"zoomToFit",PanelComponent:({updateData:e})=>hc(X,{type:"button",className:"zoom-button zoom-fit-button",icon:ts,title:g("helpDialog.zoomToFit")+" (Shift+1)","aria-label":g("helpDialog.zoomToFit"),onClick:()=>e(null)}),label:');
        change('e("zoomOut"),e("resetZoom"),e("zoomIn")','e("zoomOut"),e("resetZoom"),e("zoomIn"),e("zoomToFit")');
        change('return ir(IL,{children:[c(),!e.viewModeEnabled', 'return ir(IL,{children:[c(),(e.viewModeEnabled||e.openDialog?.name==="elementLinkSelector")&&dt("div",{className:"mobile-read-menu",children:dt(f.Out,{})}),!e.viewModeEnabled');
        // En móvil de lectura usar el mismo componente que en el pie de escritorio.
        change('className:"App-toolbar-content",children:dt(f.Out,{})','className:"App-toolbar-content",children:dt(Ew,{renderAction:t.renderAction,zoom:e.zoom})');
      } else if(path.endsWith("chunk-6U3AYISY.js")){
        contents=contents.replaceAll("Command palette","Paleta de comandos").replaceAll("Find on canvas","Buscar en el lienzo");
      } else {
        // En las recetas, la propia tarjeta activa el enlace. A escala lejana el
        // icono fijo cubriría las notas. Suprimir también su área de clic invisible.
        const icono = 'e.type==="embeddable"&&e.customData?.tarjetaLocal&&n.zoom.value<.42';
        change('if(e.link&&!n.selectedElementIds[e.id]){', 'if(e.link&&!n.selectedElementIds[e.id]&&!('+icono+')){');
        change('b7=(e,t,n,[r,o])=>{let i=4/n.zoom.value', 'b7=(e,t,n,[r,o])=>{if('+icono+')return false;let i=4/n.zoom.value');
        change('r.push(new URL(n,jn.ASSETS_FALLBACK_URL)),r','r');
        contents=contents.replace(/`https:\/\/esm\.sh\/.*?\/dist\/prod\/`/, 'window.EXCALIDRAW_ASSET_PATH');
      }
      return {contents, loader:"js"};
    });
  }}]
});
cpSync(prod+"/index.css",outdir+"/index.css");
cpSync(prod+"/fonts",outdir+"/fonts",{recursive:true});
const licenses = new Set();
for(const input of Object.keys(result.metafile.inputs)){
  if(!input.includes("node_modules/")) continue;
  let dir=dirname(input);
  while(dir!=="." && !existsSync(join(dir,"package.json"))) dir=dirname(dir);
  if(licenses.has(dir)||dir===".") continue;
  licenses.add(dir);
}
let notices="";
for(const dir of [...licenses].sort()){
  const file=readdirSync(dir).find(f=>/^licen[sc]e(\.md|\.txt)?$/i.test(f));
  if(file) notices+=dir+"\n"+readFileSync(join(dir,file),"utf8")+"\n\n";
}
writeFileSync(outdir+"/LICENCIAS.txt",notices);
