// Assemble src/ en un index.html autonome (three.js inclus)
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
const r=await build({entryPoints:['src/game.js'],bundle:true,minify:true,format:'iife',write:false,target:'es2020'});
const js=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const shell=readFileSync('src/shell.html','utf8');
writeFileSync('index.html',shell.replace('/*BUNDLE*/',()=>js));
console.log('index.html',(js.length/1024|0)+' Ko de JS');
