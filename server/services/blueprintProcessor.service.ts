import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import DxfParser from 'dxf-parser';
import sanitizeHtml from 'sanitize-html';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';
import {prisma} from '../models/prisma.js';

const root=path.resolve(process.cwd(),'uploads');
const originalDir=path.join(root,'original');
const processedDir=path.join(root,'processed');
const allowed=new Set(['.pdf','.png','.jpg','.jpeg','.svg','.dxf','.geojson']);
export interface ProcessedBlueprint {
 id:string; originalFileName:string; format:string; originalPath:string; processedPath:string;
 metadata:{width:number;height:number;pages?:number;units?:string;coordinateSystem:string;scaleKnown:boolean;orientationDegrees:number;sourceBytes:number;scaleMetersPerPixel?:number};
 extractedText:string[]; detectedElements:Array<{id:string;type:string;label:string;confidence:number;source:'OCR'|'VECTOR'|'HEURISTIC';reviewRequired:boolean}>;
 geometry:{type:'FeatureCollection';features:unknown[]}; processing:{status:'READY_FOR_REVIEW'|'MANUAL_SETUP_REQUIRED';warnings:string[];processedAt:string};
}
function extension(name:string){return path.extname(name).toLowerCase();}
function safeName(name:string){return path.basename(name).replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,120)||'blueprint';}
function validateSignature(buffer:Buffer,ext:string){
 if(ext==='.pdf'&&!buffer.subarray(0,5).toString('ascii').startsWith('%PDF-'))throw new Error('The file extension is PDF but its content is not a PDF document.');
 if(ext==='.png'&&buffer.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw new Error('The PNG signature is invalid.');
 if((ext==='.jpg'||ext==='.jpeg')&&!(buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff))throw new Error('The JPEG signature is invalid.');
 if(ext==='.svg'&&!/<svg\\b/i.test(buffer.toString('utf8').slice(0,20000)))throw new Error('The file does not contain an SVG root element.');
 if(ext==='.dxf'&&!/\\bSECTION\\b|\\bENTITIES\\b/i.test(buffer.toString('utf8').slice(0,10000)))throw new Error('The DXF structure could not be recognized.');
}
function emptyGeometry(){return {type:'FeatureCollection' as const,features:[] as unknown[]};}
function textDetections(lines:string[]){return lines.filter(Boolean).slice(0,200).map((label)=>({id:randomUUID(),type:/entrance|exit|door/i.test(label)?'ACCESS_POINT':/stair|lift|elevator/i.test(label)?'VERTICAL_CONNECTOR':/corridor|passage/i.test(label)?'CORRIDOR':'ROOM_LABEL',label:label.trim().slice(0,120),confidence:0.45,source:'OCR' as const,reviewRequired:true}));}
async function extractPdf(buffer:Buffer){const doc=await getDocument({data:new Uint8Array(buffer),useSystemFonts:true}).promise;const lines:string[]=[];let width=0,height=0;for(let n=1;n<=Math.min(doc.numPages,50);n++){const page=await doc.getPage(n);const view=page.getViewport({scale:1});if(n===1){width=view.width;height=view.height;}const content=await page.getTextContent();for(const item of content.items){if('str' in item&&item.str.trim())lines.push(item.str.trim());}}return {width,height,pages:doc.numPages,lines};}
async function extractImage(buffer:Buffer){const meta=await sharp(buffer,{limitInputPixels:100_000_000}).metadata();let lines:string[]=[];try{const worker=await createWorker('eng');const result=await worker.recognize(buffer);lines=(result.data.text??'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);await worker.terminate();}catch(error){console.warn('OCR unavailable for this image:',error);}return {width:meta.width??0,height:meta.height??0,lines};}
function parseGeoJson(buffer:Buffer){const parsed=JSON.parse(buffer.toString('utf8'));if(!parsed||!['FeatureCollection','Feature','Point','MultiPoint','LineString','MultiLineString','Polygon','MultiPolygon','GeometryCollection'].includes(parsed.type))throw new Error('The GeoJSON document does not contain a supported GeoJSON object.');const fc=parsed.type==='FeatureCollection'?parsed:parsed.type==='Feature'?{type:'FeatureCollection',features:[parsed]}:{type:'FeatureCollection',features:[{type:'Feature',properties:{},geometry:parsed}]};const coords:number[][]=[];const walk=(v:unknown):void=>{if(Array.isArray(v)){if(v.length>=2&&typeof v[0]==='number'&&typeof v[1]==='number')coords.push([v[0],v[1]]);else v.forEach(walk);}};walk(fc.features);const xs=coords.map(c=>c[0]),ys=coords.map(c=>c[1]);return {geometry:fc,width:xs.length?Math.max(...xs)-Math.min(...xs):0,height:ys.length?Math.max(...ys)-Math.min(...ys):0,lines:[] as string[]};}
function parseDxf(buffer:Buffer){const parser=new DxfParser();const drawing=parser.parseSync(buffer.toString('utf8'));const entities=(drawing.entities??[]) as Array<Record<string,any>>;const points:number[][]=[];for(const entity of entities){const add=(p:any)=>{if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))points.push([p.x,p.y]);};add(entity.start);add(entity.end);add(entity.center);for(const v of entity.vertices??[])add(v);for(const v of entity.controlPoints??[])add(v);}const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);return {geometry:{type:'FeatureCollection' as const,features:[] as unknown[]},width:xs.length?Math.max(...xs)-Math.min(...xs):0,height:ys.length?Math.max(...ys)-Math.min(...ys):0,lines:[],entityCount:entities.length};}
export async function processBlueprint(file:{path:string;originalname:string;size:number}):Promise<ProcessedBlueprint>{
 const ext=extension(file.originalname);if(!allowed.has(ext))throw new Error('Unsupported blueprint format.');
 const id=randomUUID();await mkdir(originalDir,{recursive:true});await mkdir(processedDir,{recursive:true});const buffer=await readFile(file.path);validateSignature(buffer,ext);let width=0,height=0,pages:number|undefined,lines:string[]=[],geometry=emptyGeometry(),units:string|undefined,warnings:string[]=[];
 if(ext==='.pdf'){const result=await extractPdf(buffer);({width,height,lines}=result);pages=result.pages;if(!lines.length)warnings.push('No selectable text was found in the PDF. Use manual review or OCR on a rendered page.');}
 else if(['.png','.jpg','.jpeg'].includes(ext)){const result=await extractImage(buffer);({width,height,lines}=result);if(!lines.length)warnings.push('OCR did not return readable labels. Review the map manually.');}
 else if(ext==='.svg'){const svg=buffer.toString('utf8');const clean=sanitizeHtml(svg,{allowedTags:['svg','g','path','rect','circle','ellipse','line','polyline','polygon','text','tspan','defs','clipPath','mask','linearGradient','radialGradient','stop','title','desc'],allowedAttributes:{'*':['id','class','transform','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','width','height','viewBox','d','points','fill','stroke','stroke-width','opacity','font-size','text-anchor','xmlns','offset','stop-color','stop-opacity','clip-path','mask']},allowedSchemes:[]});const vb=svg.match(/viewBox=["']\s*([\d. -]+)["']/i);const w=svg.match(/\bwidth=["']([\d.]+)/i),h=svg.match(/\bheight=["']([\d.]+)/i);const dims=vb?.[1].trim().split(/[ ,]+/).map(Number);width=dims?.[2]??Number(w?.[1]??0);height=dims?.[3]??Number(h?.[1]??0);lines=[...clean.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)].map(m=>m[1].replace(/<[^>]+>/g,' ').trim()).filter(Boolean);await writeFile(path.join(processedDir,`${id}.sanitized.svg`),clean);}
 else if(ext==='.geojson'){const result=parseGeoJson(buffer);geometry=result.geometry;width=result.width;height=result.height;units='DEGREES';}
 else if(ext==='.dxf'){const result=parseDxf(buffer);geometry=result.geometry;width=result.width;height=result.height;units='DRAWING_UNITS';if(!result.entityCount)warnings.push('No CAD entities were detected. Check the DXF version or use a PDF/image export.');else warnings.push(`DXF entities detected: ${result.entityCount}. CAD geometry extraction requires review before publishing.`);}
 const detections=textDetections(lines);
 if(!width||!height)warnings.push('Dimensions could not be inferred reliably. Define the map bounds during manual setup.');
 if(!detections.length&&ext!=='.geojson'&&ext!=='.dxf')warnings.push('No room labels were detected. Add rooms and circulation areas manually.');
 const result:ProcessedBlueprint={id,originalFileName:safeName(file.originalname),format:ext.slice(1).toUpperCase(),originalPath:path.relative(root,file.path),processedPath:path.relative(root,path.join(processedDir,`${id}.json`)),metadata:{width,height,pages,units,coordinateSystem:ext==='.geojson'?'WGS84 longitude/latitude':'SOURCE_LOCAL_UNCALIBRATED',scaleKnown:false,orientationDegrees:0,sourceBytes:file.size},extractedText:lines.slice(0,500),detectedElements:detections,geometry,processing:{status:(!width||!height||!detections.length)?'MANUAL_SETUP_REQUIRED':'READY_FOR_REVIEW',warnings,processedAt:new Date().toISOString()}};
 await mkdir(originalDir,{recursive:true});await mkdir(processedDir,{recursive:true});await writeFile(path.join(processedDir,`${id}.json`),JSON.stringify(result,null,2));return result;
}
export async function persistCalibration(id:string,calibration:Record<string,unknown>){const target=path.join(processedDir,`${id}.json`);const current=JSON.parse(await readFile(target,'utf8')) as ProcessedBlueprint&{calibration?:Record<string,unknown>;databaseBlueprintId?:string};current.calibration=calibration;const calibrated=calibration.manualSetup!==true&&Number(calibration.metersPerPixel)>0;current.metadata.scaleKnown=calibrated;current.metadata.scaleMetersPerPixel=calibrated?Number(calibration.metersPerPixel):undefined;current.metadata.orientationDegrees=Number(calibration.orientationDegrees??0);current.metadata.coordinateSystem=String(calibration.units??current.metadata.coordinateSystem);current.processing.status='READY_FOR_REVIEW';current.processing.warnings=current.processing.warnings.filter(w=>!w.includes('manual setup'));current.processing.processedAt=new Date().toISOString();if(typeof calibration.locationId==='string'&&calibration.locationId){
 const locationId=calibration.locationId;const floorId=typeof calibration.floorId==='string'&&calibration.floorId?calibration.floorId:undefined;
 if(floorId){const floor=await prisma.floor.findFirst({where:{id:floorId,locationId}});if(!floor)throw new Error('Selected floor does not belong to the selected location.');}
 const data={locationId,floorId,name:current.originalFileName,format:current.format,sourceUrl:`/uploads/${current.originalPath}`,coordinateSystem:{units:calibration.units??'UNKNOWN',orientationDegrees:current.metadata.orientationDegrees,scaleMetersPerPixel:current.metadata.scaleMetersPerPixel??null,sourceReference:current.metadata.coordinateSystem},metadata:current as unknown as object,status:'READY' as const};
 const saved=floorId?await prisma.blueprint.upsert({where:{floorId},create:data,update:data}):await prisma.blueprint.create({data});
 current.databaseBlueprintId=saved.id;
 }
 await writeFile(target,JSON.stringify(current,null,2));return current;}
export {originalDir,processedDir,mimeByExt,allowed,extension};