import {copyFileSync} from "node:fs";
for(const file of ["pdf.min.mjs","pdf.worker.min.mjs"]){
 copyFileSync("node_modules/pdfjs-dist/build/"+file,"public/"+file);
}
