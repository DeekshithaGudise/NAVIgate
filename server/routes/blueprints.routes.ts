
import {Router} from 'express';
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
router.get('/:id',requireBlueprintOrganizationRole('OWNER','ADMIN','EDITOR','VIEWER'),getProcessedBlueprint);
router.put('/:id/calibration',requireBlueprintOrganizationRole('OWNER','ADMIN','EDITOR'),saveCalibration);
router.put('/:id/studio',requireBlueprintOrganizationRole('OWNER','ADMIN','EDITOR'),saveStudioDraft);
router.put('/:id/map',requireBlueprintOrganizationRole('OWNER','ADMIN','EDITOR'),saveEditableMap);

router.get('/:id/versions',requireBlueprintOrganizationRole('OWNER','ADMIN','EDITOR','VIEWER'),listBlueprintVersions);
router.post('/:id/review',requireBlueprintOrganizationRole('OWNER','ADMIN'),reviewStudioDraft);
router.post('/:id/publish',requireBlueprintOrganizationRole('OWNER','ADMIN'),publishStudioDraft);
router.post('/:id/versions/:version/rollback',requireBlueprintOrganizationRole('OWNER','ADMIN'),rollbackBlueprintVersion);

export {router as blueprintsRouter};
