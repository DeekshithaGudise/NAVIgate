import {Router,type Request,type Response,type NextFunction} from 'express';
import multer from 'multer';
import path from 'node:path';
import {mkdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createIssueReport} from '../controllers/issues.controller.js';
const router=Router();
const directory=path.resolve(process.cwd(),'uploads','issues');
const RATE_WINDOW_MS=15*60*1000;
const RATE_LIMIT=10;
const requestsByIp=new Map<string,{count:number;resetAt:number}>();
function limitIssueSubmissions(req:Request,res:Response,next:NextFunction){const now=Date.now(),key=req.ip||req.socket.remoteAddress||'unknown';for(const [ip,entry] of requestsByIp){if(entry.resetAt<=now)requestsByIp.delete(ip);}const current=requestsByIp.get(key);if(!current||current.resetAt<=now){requestsByIp.set(key,{count:1,resetAt:now+RATE_WINDOW_MS});next();return;}if(current.count>=RATE_LIMIT){res.setHeader('Retry-After',String(Math.max(1,Math.ceil((current.resetAt-now)/1000))));res.status(429).json({error:'Too many issue reports from this network. Please try again later.'});return;}current.count++;next();}
// In-memory protection is per API process; use a shared limiter if deploying multiple instances.
const storage=multer.diskStorage({destination:async(_req,_file,cb)=>{try{await mkdir(directory,{recursive:true});cb(null,directory);}catch(e){cb(e as Error,directory);}},filename:(_req,file,cb)=>cb(null,randomUUID()+path.extname(file.originalname).toLowerCase())});
const upload=multer({storage,limits:{fileSize:8*1024*1024,files:1},fileFilter:(_req,file,cb)=>{if(!['image/jpeg','image/png','image/webp'].includes(file.mimetype)||!['.jpg','.jpeg','.png','.webp'].includes(path.extname(file.originalname).toLowerCase())){cb(new Error('Issue photos must be JPEG, PNG or WebP images.'));return;}cb(null,true);}});
router.post('/',limitIssueSubmissions,upload.single('photo'),createIssueReport);
export {router as issuesRouter};
