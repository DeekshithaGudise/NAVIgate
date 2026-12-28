
import {Router,type Request,type Response,type NextFunction} from 'express';
import {requireBlueprintOrganizationRole} from '../middleware/organizationAuth.js';
import multer from 'multer';
import path from 'node:path';
import {mkdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';

import {
 originalDir,
 allowed,
 extension
} from '../services/blueprintProcessor.service.js';

import {
 uploadBlueprints,
 saveCalibration,
 getProcessedBlueprint,
 saveStudioDraft,
 saveEditableMap,
 reviewStudioDraft,
 publishStudioDraft,
 listBlueprintVersions,
 rollbackBlueprintVersion
} from '../controllers/blueprints.controller.js';

const router=Router();
const UPLOAD_WINDOW_MS=60*60*1000;
const UPLOAD_LIMIT=3;
const uploadRequestsByIp=new Map<string,{count:number;resetAt:number}>();
function limitPublicBlueprintUploads(req:Request,res:Response,next:NextFunction){
 const now=Date.now(),key=req.ip||req.socket.remoteAddress||'unknown';
 for(const [ip,entry] of uploadRequestsByIp){if(entry.resetAt<=now)uploadRequestsByIp.delete(ip);}
 const current=uploadRequestsByIp.get(key);
 if(!current||current.resetAt<=now){uploadRequestsByIp.set(key,{count:1,resetAt:now+UPLOAD_WINDOW_MS});next();return;}
 if(current.count>=UPLOAD_LIMIT){res.setHeader('Retry-After',String(Math.max(1,Math.ceil((current.resetAt-now)/1000))));res.status(429).json({error:'Too many blueprint uploads from this network. Please try again later.'});return;}
 current.count++;next();
}

const storage=multer.diskStorage({
 destination:async(_req,_file,cb)=>{
  try{
   await mkdir(originalDir,{recursive:true});
   cb(null,originalDir);
  }catch(error){
   cb(error as Error,originalDir);
  }
 },
 filename:(_req,file,cb)=>
  cb(null,`${randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
});

const upload=multer({
 storage,
 limits:{
  fileSize:35*1024*1024,
  files:12
 },
 fileFilter:(_req,file,cb)=>{
  if(!allowed.has(extension(file.originalname))){
   cb(new Error('Unsupported file type. Upload PDF, PNG, JPG, SVG, DXF or GeoJSON.'));
   return;
  }
  cb(null,true);
 }
});

// Public import is retained for first-time Blueprint Studio setup; throttle it to limit anonymous storage/CPU abuse.\nrouter.post('/upload',limitPublicBlueprintUploads,upload.array('files',12),uploadBlueprints);


// Individual blueprint and editing routes.
router.get('/:id',requireBlueprintOrganizationRole('OWNER','ADMIN','EDITOR','VIEWER'),getProcessedBlueprint);
router.put('/:id/calibration',requireBlueprintOrganizationRole('OWNER','ADMIN','EDITOR'),saveCalibration);
router.put('/:id/studio',requireBlueprintOrganizationRole('OWNER','ADMIN','EDITOR'),saveStudioDraft);
router.put('/:id/map',requireBlueprintOrganizationRole('OWNER','ADMIN','EDITOR'),saveEditableMap);

router.get('/:id/versions',requireBlueprintOrganizationRole('OWNER','ADMIN','EDITOR','VIEWER'),listBlueprintVersions);
router.post('/:id/review',requireBlueprintOrganizationRole('OWNER','ADMIN'),reviewStudioDraft);
router.post('/:id/publish',requireBlueprintOrganizationRole('OWNER','ADMIN'),publishStudioDraft);
router.post('/:id/versions/:version/rollback',requireBlueprintOrganizationRole('OWNER','ADMIN'),rollbackBlueprintVersion);

export {router as blueprintsRouter};
