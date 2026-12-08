
import {Router} from 'express';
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
 listBlueprints,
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

router.post('/upload',upload.array('files',12));

// Library list — keep this before the /:id route.
router.get('/',listBlueprints);

// Individual blueprint and editing routes.
router.get('/:id',getProcessedBlueprint);
router.put('/:id/calibration',saveCalibration);
router.put('/:id/studio',saveStudioDraft);
router.put('/:id/map',saveEditableMap);

router.get('/:id/versions',listBlueprintVersions);
router.post('/:id/review',reviewStudioDraft);
router.post('/:id/publish',publishStudioDraft);
router.post('/:id/versions/:version/rollback',rollbackBlueprintVersion);

export {router as blueprintsRouter};
