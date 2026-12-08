
import type {Request,Response,NextFunction} from 'express';
import {readFile,writeFile,access} from 'node:fs/promises';
import {timingSafeEqual} from 'node:crypto';
import {prisma} from '../models/prisma.js';
import {
 prepareGraphForPublication,
 saveDraftVersion,
 markVersionReviewed,
 publishReviewedVersion,
 createRollbackVersion,
 type StoredGraphDraft,
 type BlueprintCalibration
} from '../services/graphPublication.service.js';
import {
 processBlueprint,
 persistCalibration,
 processedDir
} from '../services/blueprintProcessor.service.js';

export async function uploadBlueprints(req:Request,res:Response,next:NextFunction){
 try{
  const files=(req.files as Express.Multer.File[]|undefined)??[];
  if(!files.length){
   res.status(400).json({error:'Choose at least one blueprint file.'});
   return;
  }

  const results=[];
  const errors=[];

  for(const file of files){
   try{
    results.push(await processBlueprint({
     path:file.path,
     originalname:file.originalname,
     size:file.size
    }));
   }catch(error){
    errors.push({
     originalFileName:file.originalname,
     error:error instanceof Error?error.message:'Processing failed.'
    });
   }
  }

  res.status(201).json({results,errors});
 }catch(error){
  next(error);
 }
}

function validId(id:string){
 return /^[0-9a-f-]{36}$/i.test(id);
}

function isRecord(value:unknown):value is Record<string,any>{
 return typeof value==='object'&&value!==null&&!Array.isArray(value);
}

/**
 * Keep the database copy in sync with the processed sidecar.
 * The database metadata is the recovery source when local upload storage
 * is unavailable (for example after a redeploy or volume loss).
 */
async function persistBlueprintSnapshot(
 id:string,
 snapshot:Record<string,unknown>
){
 await prisma.blueprint.update({
  where:{id},
  data:{
   metadata:JSON.parse(JSON.stringify(snapshot))
  }
 });
}

/**
 * Persistent Blueprint Library.
 * Database records remain discoverable even if a processed JSON sidecar
 * is temporarily unavailable.
 */
export async function listBlueprints(req:Request,res:Response,next:NextFunction){
 try{
  const blueprints=await prisma.blueprint.findMany({
   orderBy:{createdAt:'desc'},
   select:{
    id:true,
    name:true,
    format:true,
    status:true,
    createdAt:true,
    locationId:true,
    floorId:true,
    metadata:true
   }
  });

  const results=await Promise.all(
   blueprints.map(async blueprint=>{
    let sidecarAvailable=false;

    try{
     await access(`${processedDir}/${blueprint.id}.json`);
     sidecarAvailable=true;
    }catch{
     sidecarAvailable=false;
    }

    const metadata:Record<string,any>=isRecord(blueprint.metadata)?blueprint.metadata as Record<string,any>:{};

    return {
     id:blueprint.id,
     name:blueprint.name,
     format:blueprint.format,
     status:blueprint.status,
     createdAt:blueprint.createdAt,
     locationId:blueprint.locationId,
     floorId:blueprint.floorId,
     sidecarAvailable,
     originalFileName:
      typeof metadata.originalFileName==='string'
       ?metadata.originalFileName
       :blueprint.name,
     processingStatus:
      typeof metadata.processing?.status==='string'
       ?metadata.processing.status
       :null
    };
   })
  );

  res.json({blueprints:results});
 }catch(error){
  next(error);
 }
}

export async function saveCalibration(req:Request,res:Response,next:NextFunction){
 try{
  const id=String(req.params.id);

  if(!validId(id)){
   res.status(400).json({error:'Invalid blueprint identifier.'});
   return;
  }

  const calibration=req.body?.calibration;

  if(!calibration||typeof calibration!=='object'){
   res.status(400).json({error:'Calibration object is required.'});
   return;
  }

  const value=calibration as Record<string,unknown>;
  const finite=(key:string)=>
   typeof value[key]==='number'&&Number.isFinite(value[key]);

  const units=String(value.units??'').toUpperCase();

  if(
   !finite('orientationDegrees')||
   !finite('metersPerPixel')||
   Number(value.metersPerPixel)<0||
   !['METERS','FEET','DEGREES','DRAWING_UNITS'].includes(units)||
   typeof value.manualSetup!=='boolean'||
   !Array.isArray(value.elements)||
   !Array.isArray(value.entrances)||
   !Array.isArray(value.exits)
  ){
   res.status(400).json({
    error:'Calibration fields are invalid. Check scale, orientation and review data.'
   });
   return;
  }

  if(
   value.manualSetup!==true&&
   units!=='DEGREES'&&
   Number(value.metersPerPixel)<=0
  ){
   res.status(400).json({
    error:'A positive scale is required unless manual setup is enabled.'
   });
   return;
  }

  res.json({blueprint:await persistCalibration(id,value)});
 }catch(error){
  next(error);
 }
}

/**
 * Reopen a processed blueprint.
 * Prefer the latest sidecar because it contains editable map and graph data.
 * Fall back to the database metadata when the sidecar is unavailable.
 */
export async function getProcessedBlueprint(req:Request,res:Response,next:NextFunction){
 try{
  const id=String(req.params.id);

  if(!validId(id)){
   res.status(400).json({error:'Invalid blueprint identifier.'});
   return;
  }

  try{
   const data=JSON.parse(
    await readFile(`${processedDir}/${id}.json`,'utf8')
   );

   res.json(data);
   return;
  }catch(error){
   const code=(error as NodeJS.ErrnoException).code;

   if(code!=='ENOENT'){
    throw error;
   }
  }

  const blueprint=await prisma.blueprint.findUnique({
   where:{id},
   select:{
    id:true,
    name:true,
    format:true,
    sourceUrl:true,
    coordinateSystem:true,
    metadata:true,
    status:true,
    createdAt:true,
    locationId:true,
    floorId:true
   }
  });

  if(!blueprint){
   res.status(404).json({error:'Blueprint was not found.'});
   return;
  }

  const metadata:Record<string,any>=isRecord(blueprint.metadata)?blueprint.metadata as Record<string,any>:{};

  res.json({
   ...metadata,
   id:blueprint.id,
   originalFileName:
    typeof metadata.originalFileName==='string'
     ?metadata.originalFileName
     :blueprint.name,
   format:blueprint.format,
   databaseBlueprintId:blueprint.id,
   recovery:{
    source:'DATABASE_METADATA',
    sidecarAvailable:false,
    editableMapAvailable:Boolean(metadata.editableMap),
    studioDraftAvailable:Boolean(metadata.studioDraft)
   },
   database:{
    sourceUrl:blueprint.sourceUrl,
    coordinateSystem:blueprint.coordinateSystem,
    status:blueprint.status,
    createdAt:blueprint.createdAt,
    locationId:blueprint.locationId,
    floorId:blueprint.floorId
   }
  });
 }catch(error){
  next(error);
 }
}

const nodeKinds=new Set([
 'ENTRANCE',
 'JUNCTION',
 'DESTINATION',
 'ELEVATOR',
 'STAIR',
 'RAMP',
 'EXIT',
 'TRANSIT'
]);

export async function saveStudioDraft(req:Request,res:Response,next:NextFunction){
 try{
  const id=String(req.params.id);

  if(!validId(id)){
   res.status(400).json({error:'Invalid blueprint identifier.'});
   return;
  }

  const draft=req.body?.draft as Record<string,unknown>|undefined;

  if(
   !draft||
   draft.version!==1||
   draft.coordinateSpace!=='BLUEPRINT_LOCAL'||
   draft.reviewStatus!=='DRAFT'||
   !Array.isArray(draft.nodes)||
   !Array.isArray(draft.edges)||
   typeof draft.sourceUnits!=='string'
  ){
   res.status(400).json({
    error:'A version 1 blueprint-local graph draft is required.'
   });
   return;
  }

  if(draft.nodes.length>2000||draft.edges.length>5000){
   res.status(413).json({
    error:'Graph draft exceeds the supported review limits.'
   });
   return;
  }

  const nodes=draft.nodes as Array<Record<string,unknown>>;
  const edges=draft.edges as Array<Record<string,unknown>>;
  const nodeIds=new Set<string>();

  for(const node of nodes){
   if(
    typeof node.id!=='string'||
    !node.id||
    nodeIds.has(node.id)||
    typeof node.label!=='string'||
    !nodeKinds.has(String(node.kind))||
    typeof node.x!=='number'||
    !Number.isFinite(node.x)||
    typeof node.y!=='number'||
    !Number.isFinite(node.y)
   ){
    res.status(400).json({
     error:'Graph draft contains an invalid or duplicate node.'
    });
    return;
   }

   nodeIds.add(node.id);
  }

  const edgeIds=new Set<string>();

  for(const edge of edges){
   if(
    typeof edge.id!=='string'||
    !edge.id||
    edgeIds.has(edge.id)||
    typeof edge.fromNodeId!=='string'||
    typeof edge.toNodeId!=='string'||
    !nodeIds.has(edge.fromNodeId)||
    !nodeIds.has(edge.toNodeId)||
    edge.fromNodeId===edge.toNodeId||
    edge.kind!=='CORRIDOR'||
    typeof edge.distance!=='number'||
    !Number.isFinite(edge.distance)||
    edge.distance<=0||
    typeof edge.accessible!=='boolean'||
    typeof edge.bidirectional!=='boolean'
   ){
    res.status(400).json({
     error:'Graph draft contains an invalid connection or dangling node reference.'
    });
    return;
   }

   edgeIds.add(edge.id);
  }

  const target=`${processedDir}/${id}.json`;

  const current=JSON.parse(
   await readFile(target,'utf8')
  ) as Record<string,any>;

  const savedDraft={
   version:1,
   coordinateSpace:'BLUEPRINT_LOCAL',
   sourceUnits:draft.sourceUnits,
   reviewStatus:'DRAFT',
   nodes,
   edges
  } as StoredGraphDraft;

  let version=null;

  if(
   typeof current.databaseBlueprintId==='string'&&
   typeof current.calibration?.locationId==='string'
  ){
   const blueprint=await prisma.blueprint.findFirst({
    where:{
     id:current.databaseBlueprintId,
     locationId:current.calibration.locationId
    }
   });

   if(!blueprint||!blueprint.locationId){
    res.status(409).json({
     error:'The associated database blueprint could not be found. Save its location/building/floor association again.'
    });
    return;
   }

   version=await saveDraftVersion(
    blueprint.id,
    blueprint.locationId,
    savedDraft
   );
  }

  current.studioDraft={
   ...savedDraft,
   savedAt:new Date().toISOString()
  };

  const databaseId=
   typeof current.databaseBlueprintId==='string'
    ?current.databaseBlueprintId
    :id;

  await persistBlueprintSnapshot(databaseId,current);
  await writeFile(target,JSON.stringify(current,null,2));

  res.json({
   blueprint:current,
   version:version?{
    id:version.id,
    version:version.version,
    status:version.status
   }:null
  });
 }catch(error){
  next(error);
 }
}

const mapElementKinds=new Set([
 'ROOM',
 'CORRIDOR',
 'PARKING',
 'ENTRANCE',
 'EXIT',
 'DOOR',
 'STAIR',
 'ELEVATOR',
 'ESCALATOR',
 'RAMP',
 'RECEPTION',
 'EMERGENCY_EXIT',
 'RESTROOM',
 'POI'
]);

export async function saveEditableMap(req:Request,res:Response,next:NextFunction){
 try{
  const id=String(req.params.id);

  if(!validId(id)){
   res.status(400).json({error:'Invalid blueprint identifier.'});
   return;
  }

  const map=req.body?.map as Record<string,unknown>|undefined;

  if(
   !map||
   map.version!==1||
   map.coordinateSpace!=='NORMALIZED_BLUEPRINT'||
   !Array.isArray(map.elements)||
   !Array.isArray(map.floors)||
   map.floors.length===0||
   map.floors.some(f=>typeof f!=='string'||!f.trim())||
   new Set(map.floors as string[]).size!==(map.floors as string[]).length||
   !map.canvas||
   typeof map.canvas!=='object'||
   map.building!==undefined&&typeof map.building!=='string'||
   map.floor!==undefined&&typeof map.floor!=='string'
  ){
   res.status(400).json({
    error:'A version 1 normalized editable map is required.'
   });
   return;
  }

  if(map.elements.length>5000){
   res.status(413).json({
    error:'Map contains more than 5,000 elements.'
   });
   return;
  }

  const canvas=map.canvas as Record<string,unknown>;

  if(canvas.width!==1000||canvas.height!==700){
   res.status(400).json({error:'Map canvas dimensions are invalid.'});
   return;
  }

  const elements=map.elements as Array<Record<string,unknown>>;
  const ids=new Set<string>();

  for(const el of elements){
   const numeric=['x','y','width','height','rotation'];

   if(
    typeof el.id!=='string'||
    !el.id||
    ids.has(el.id)||
    !mapElementKinds.has(String(el.kind))||
    typeof el.label!=='string'||
    typeof el.category!=='string'||
    typeof el.visible!=='boolean'||
    typeof el.floor!=='string'||
    !(map.floors as string[]).includes(el.floor)||
    numeric.some(k=>typeof el[k]!=='number'||!Number.isFinite(el[k]))||
    Number(el.x)<0||
    Number(el.x)>1000||
    Number(el.y)<0||
    Number(el.y)>700||
    Number(el.width)<0||
    Number(el.height)<0||
    Number(el.width)>1000||
    Number(el.height)>700||
    typeof el.description!=='undefined'&&typeof el.description!=='string'
   ){
    res.status(400).json({
     error:'Map contains an invalid element, coordinate or size.'
    });
    return;
   }

   ids.add(el.id);
  }

  const target=`${processedDir}/${id}.json`;

  const current=JSON.parse(
   await readFile(target,'utf8')
  ) as Record<string,unknown>;

  current.editableMap={
   version:1,
   coordinateSpace:'NORMALIZED_BLUEPRINT',
   canvas:{width:1000,height:700},
   building:map.building??'Unassigned building',
   floor:map.floor??'Unassigned floor',
   floors:map.floors,
   elements,
   savedAt:new Date().toISOString()
  };

  const databaseId=
   typeof current.databaseBlueprintId==='string'
    ?current.databaseBlueprintId
    :id;

  await persistBlueprintSnapshot(databaseId,current);
  await writeFile(target,JSON.stringify(current,null,2));

  res.json({blueprint:current});
 }catch(error){
  next(error);
 }
}

function hasAdminAuthorization(req:Request,res:Response):boolean{
 const actor=res.locals.organizationActor as {role?:string}|undefined;
 if(actor&&(actor.role==='OWNER'||actor.role==='ADMIN'))return true;
 const expected=process.env.NAVIGATE_ADMIN_TOKEN;

 if(!expected){
  res.status(503).json({
   error:'Graph publishing is disabled. Configure NAVIGATE_ADMIN_TOKEN on the API server first.'
  });
  return false;
 }

 const supplied=req.header('x-navigate-admin-token')??'';
 const a=Buffer.from(expected);
 const b=Buffer.from(supplied);

 if(a.length!==b.length||!timingSafeEqual(a,b)){
  res.status(403).json({
   error:'Administrator authorization is required for graph review and publication.'
  });
  return false;
 }

 return true;
}

async function loadPublishContext(id:string){
 const target=`${processedDir}/${id}.json`;

 const current=JSON.parse(
  await readFile(target,'utf8')
 ) as Record<string,any>;

 const calibration=current.calibration as BlueprintCalibration|undefined;

 if(
  typeof current.databaseBlueprintId!=='string'||
  !calibration?.locationId
 ){
  throw new Error(
   'Save the blueprint calibration and associate it with a database location first.'
  );
 }

 const blueprint=await prisma.blueprint.findFirst({
  where:{
   id:current.databaseBlueprintId,
   locationId:calibration.locationId
  },
  include:{location:true}
 });

 if(!blueprint){
  throw new Error(
   'The associated database blueprint does not exist in the selected location.'
  );
 }

 const location=blueprint.location;
 const locationId=blueprint.locationId;

 if(!location||!locationId){
  throw new Error(
   'The blueprint must be associated with a valid database location before publishing.'
  );
 }

 if(!calibration.buildingId||!calibration.floorId){
  throw new Error(
   'Choose a building and floor before publishing this floor graph.'
  );
 }

 const [building,floor]=await Promise.all([
  prisma.building.findFirst({
   where:{
    id:calibration.buildingId,
    locationId
   }
  }),
  prisma.floor.findFirst({
   where:{
    id:calibration.floorId,
    locationId,
    buildingId:calibration.buildingId
   }
  })
 ]);

 if(!building||!floor){
  throw new Error(
   'The selected building and floor do not belong to the blueprint location.'
  );
 }

 return {
  target,
  current,
  calibration,
  blueprint,
  building,
  floor,
  location,
  locationId
 };
}

export async function reviewStudioDraft(req:Request,res:Response,next:NextFunction){
 try{
  if(!hasAdminAuthorization(req,res))return;

  const id=String(req.params.id);

  if(!validId(id)){
   res.status(400).json({error:'Invalid blueprint identifier.'});
   return;
  }

  const context=await loadPublishContext(id);
  const draft=context.current.studioDraft as StoredGraphDraft|undefined;

  if(!draft){
   res.status(409).json({
    error:'Save a graph draft before requesting review.'
   });
   return;
  }

  const graph=prepareGraphForPublication(
   draft,
   context.calibration,
   {
    organizationId:context.location.organizationId,
    locationId:context.locationId
   }
  );

  const version=await prisma.mapVersion.findFirst({
   where:{
    blueprintId:context.blueprint.id,
    status:'DRAFT'
   },
   orderBy:{version:'desc'}
  });

  if(!version){
   res.status(409).json({
    error:'No saved database draft version exists. Save the graph draft again.'
   });
   return;
  }

  const reviewed=await markVersionReviewed(
   version.id,
   graph,
   draft,
   context.calibration
  );

  context.current.studioDraft.reviewStatus='REVIEWED';
  context.current.studioDraft.reviewedAt=new Date().toISOString();

  await persistBlueprintSnapshot(context.blueprint.id,context.current);
  await writeFile(
   context.target,
   JSON.stringify(context.current,null,2)
  );

  res.json({
   version:{
    id:reviewed.id,
    version:reviewed.version,
    status:reviewed.status
   },
   validation:{
    valid:true,
    nodeCount:graph.nodes.length,
    edgeCount:graph.edges.length
   }
  });
 }catch(error){
  if(error instanceof Error){
   res.status(422).json({error:error.message});
   return;
  }
  next(error);
 }
}

export async function publishStudioDraft(req:Request,res:Response,next:NextFunction){
 try{
  if(!hasAdminAuthorization(req,res))return;

  const id=String(req.params.id);

  if(!validId(id)){
   res.status(400).json({error:'Invalid blueprint identifier.'});
   return;
  }

  const context=await loadPublishContext(id);

  const version=await prisma.mapVersion.findFirst({
   where:{
    blueprintId:context.blueprint.id,
    status:'REVIEWED'
   },
   orderBy:{version:'desc'}
  });

  if(!version){
   res.status(409).json({
    error:'An administrator must review the latest saved draft before publishing.'
   });
   return;
  }

  const reviewedSnapshot=version.snapshot as any;

  const graph=prepareGraphForPublication(
   reviewedSnapshot.draft as StoredGraphDraft,
   reviewedSnapshot.calibration as BlueprintCalibration,
   {
    organizationId:context.location.organizationId,
    locationId:context.locationId
   }
  );

  const published=await publishReviewedVersion(
   version.id,
   graph,
   {
    buildingId:context.building.id,
    floorId:context.floor.id
   }
  );

  context.current.studioDraft.reviewStatus='PUBLISHED';
  context.current.publishedVersion=published.version;
  context.current.publishedAt=published.publishedAt?.toISOString();

  await persistBlueprintSnapshot(context.blueprint.id,context.current);
  await writeFile(
   context.target,
   JSON.stringify(context.current,null,2)
  );

  res.json({
   version:{
    id:published.id,
    version:published.version,
    status:published.status,
    publishedAt:published.publishedAt
   },
   nodeCount:graph.nodes.length,
   edgeCount:graph.edges.length
  });
 }catch(error){
  if(error instanceof Error){
   res.status(422).json({error:error.message});
   return;
  }
  next(error);
 }
}

export async function listBlueprintVersions(req:Request,res:Response,next:NextFunction){
 try{
  const id=String(req.params.id);

  if(!validId(id)){
   res.status(400).json({error:'Invalid blueprint identifier.'});
   return;
  }

  const current=JSON.parse(
   await readFile(`${processedDir}/${id}.json`,'utf8')
  ) as Record<string,any>;

  if(typeof current.databaseBlueprintId!=='string'){
   res.json({versions:[]});
   return;
  }

  const versions=await prisma.mapVersion.findMany({
   where:{blueprintId:current.databaseBlueprintId},
   orderBy:{version:'desc'},
   select:{
    id:true,
    version:true,
    status:true,
    createdAt:true,
    publishedAt:true,
    snapshot:true
   }
  });

  res.json({
   versions:versions.map(v=>({
    id:v.id,
    version:v.version,
    status:v.status,
    createdAt:v.createdAt,
    publishedAt:v.publishedAt,
    nodeCount:
     Array.isArray((v.snapshot as any)?.graph?.nodes)
      ?(v.snapshot as any).graph.nodes.length
      :Array.isArray((v.snapshot as any)?.draft?.nodes)
       ?(v.snapshot as any).draft.nodes.length
       :0,
    edgeCount:
     Array.isArray((v.snapshot as any)?.graph?.edges)
      ?(v.snapshot as any).graph.edges.length
      :Array.isArray((v.snapshot as any)?.draft?.edges)
       ?(v.snapshot as any).draft.edges.length
       :0
   }))
  });
 }catch(error){
  next(error);
 }
}

export async function rollbackBlueprintVersion(req:Request,res:Response,next:NextFunction){
 try{
  if(!hasAdminAuthorization(req,res))return;

  const id=String(req.params.id);
  const targetVersion=Number(req.params.version);

  if(
   !validId(id)||
   !Number.isSafeInteger(targetVersion)||
   targetVersion<1
  ){
   res.status(400).json({
    error:'Blueprint identifier or version number is invalid.'
   });
   return;
  }

  const context=await loadPublishContext(id);

  const target=await prisma.mapVersion.findUnique({
   where:{
    blueprintId_version:{
     blueprintId:context.blueprint.id,
     version:targetVersion
    }
   }
  });

  const graph=(target?.snapshot as any)?.graph;

  if(
   !target||
   !['PUBLISHED','ARCHIVED'].includes(target.status)||
   !graph||
   !Array.isArray(graph.nodes)||
   !Array.isArray(graph.edges)
  ){
   res.status(404).json({
    error:'A previously published graph version with a valid snapshot was not found.'
   });
   return;
  }

  const restored=await createRollbackVersion(
   context.blueprint.id,
   context.locationId,
   targetVersion,
   graph,
   {
    buildingId:context.building.id,
    floorId:context.floor.id
   }
  );

  if(context.current.studioDraft){
   context.current.studioDraft.reviewStatus='PUBLISHED';
  }
  context.current.publishedVersion=restored.version;
  context.current.publishedAt=restored.publishedAt?.toISOString();

  await persistBlueprintSnapshot(context.blueprint.id,context.current);
  await writeFile(context.target,JSON.stringify(context.current,null,2));

  res.json({
   version:{
    id:restored.id,
    version:restored.version,
    status:restored.status,
    publishedAt:restored.publishedAt
   },
   restoredFrom:targetVersion
  });
 }catch(error){
  if(error instanceof Error){
   res.status(422).json({error:error.message});
   return;
  }
  next(error);
 }
}
