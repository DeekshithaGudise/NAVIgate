import type {Request,Response,NextFunction} from 'express';
import {prisma} from '../models/prisma.js';

type RecordValue=Record<string,any>;
const isRecord=(value:unknown):value is RecordValue=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const metadataRecord=(value:unknown):RecordValue=>isRecord(value)?value as RecordValue:{};
const text=(value:unknown)=>typeof value==='string'?value.trim():'';
const unique=(values:unknown[])=>[...new Set(values.map(text).filter(Boolean))];

function kindAliases(kind:string,label:string){
 const aliases:string[]=[];
 const normalized=kind.toUpperCase();
 if(normalized==='ELEVATOR')aliases.push('lift','elevator');
 if(normalized==='RESTROOM')aliases.push('washroom','toilet','bathroom','restroom');
 if(normalized==='STAIR')aliases.push('stairs','staircase');
 if(normalized==='ENTRANCE')aliases.push('entry','entry point','main entrance','main entry');
 if(normalized==='EMERGENCY_EXIT')aliases.push('emergency exit','fire exit');
 if(normalized==='PARKING')aliases.push('parking area','car park');
 if(normalized==='ROOM')aliases.push('room');
 if(normalized==='RECEPTION')aliases.push('front desk','help desk');
 return unique([...aliases,label]);
}

function categoryAliases(category:string){
 const value=category.toLocaleLowerCase();
 if(value.includes('faculty'))return ['professor','professors','faculty cabin','professor cabin','office'];
 if(value.includes('vertical'))return ['elevator','lift','stairs','staircase','ramp'];
 if(value.includes('amenit'))return ['washroom','restroom','toilet','cafeteria'];
 if(value.includes('academic'))return ['department','departments'];
 if(value.includes('laborator'))return ['lab','laboratory'];
 if(value.includes('library'))return ['reading room','books'];
 if(value.includes('access'))return ['entrance','entry','parking'];
 return [];
}

function categoryFor(kind:string,category:string){
 if(category)return category;
 const map:Record<string,string>={
  ROOM:'Classrooms',POI:'Facilities',PARKING:'Parking',ENTRANCE:'Entrances',EXIT:'Entrances',
  EMERGENCY_EXIT:'Entrances',ELEVATOR:'Facilities',STAIR:'Facilities',ESCALATOR:'Facilities',
  RAMP:'Facilities',RECEPTION:'Facilities',RESTROOM:'Amenities'
 };
 return map[kind.toUpperCase()]??'Custom Categories';
}

function makeEntry(input:RecordValue){
 const name=text(input.name);
 const aliases=unique([...(Array.isArray(input.aliases)?input.aliases:[]),...(Array.isArray(input.searchableTerms)?input.searchableTerms:[])]);
 return {
  id:String(input.id),name,description:text(input.description),aliases,searchableTerms:aliases,
  category:text(input.category)||'Custom Categories',categoryId:text(input.categoryId)||'custom',
  icon:text(input.icon)||undefined,locationId:String(input.locationId),locationName:text(input.locationName),
  buildingId:text(input.buildingId)||undefined,buildingName:text(input.buildingName)||undefined,
  floorId:text(input.floorId)||undefined,floorName:text(input.floorName)||undefined,
  floorLevel:typeof input.floorLevel==='number'?input.floorLevel:undefined,nodeId:text(input.nodeId)||undefined,
  accessible:input.accessible!==false,source:text(input.source)||'MAP',blueprintId:text(input.blueprintId)||undefined,
  mapX:typeof input.mapX==='number'?input.mapX:undefined,mapY:typeof input.mapY==='number'?input.mapY:undefined,
  mapCoordinateSpace:text(input.mapCoordinateSpace)||undefined,mapImageUrl:text(input.mapImageUrl)||undefined,
  mapFormat:text(input.mapFormat)||undefined,popularityScore:typeof input.popularityScore==='number'?input.popularityScore:0
 };
}

export async function getDestinationIndex(req:Request,res:Response,next:NextFunction){
 try{
  const requestedLocation=text(req.query.locationId);
  if(requestedLocation.length>128){res.status(400).json({error:'Invalid location identifier.'});return;}
  const locations=await prisma.location.findMany({
   where:requestedLocation?{id:requestedLocation}:undefined,
   include:{
    buildings:{include:{floors:true}},floors:true,
    destinations:{include:{category:true,building:true,floor:true,node:true}},
    blueprints:{select:{id:true,name:true,format:true,floorId:true,metadata:true,status:true}},
    mapVersions:{where:{status:'PUBLISHED'},include:{nodes:{include:{building:true,floor:true}}},orderBy:{version:'desc'}}
   }
  });
  const entries=new Map<string,ReturnType<typeof makeEntry>>();
  const add=(candidate:RecordValue)=>{
   const entry=makeEntry(candidate);
   if(!entry.name)return;
   const key=[entry.locationId,entry.buildingId??'',entry.floorId??'',entry.name.toLocaleLowerCase()].join('|');
   const previous=entries.get(key);
   if(!previous){entries.set(key,entry);return;}
   const preferred=entry.source==='DESTINATION'?entry:previous;
   const supplemental=entry.source==='DESTINATION'?previous:entry;
   entries.set(key,{
    ...supplemental,...preferred,
    aliases:unique([...preferred.aliases,...supplemental.aliases]),
    searchableTerms:unique([...preferred.searchableTerms,...supplemental.searchableTerms]),
    nodeId:preferred.nodeId??supplemental.nodeId,
    blueprintId:preferred.blueprintId??supplemental.blueprintId,
    mapX:preferred.mapX??supplemental.mapX,mapY:preferred.mapY??supplemental.mapY,
    mapCoordinateSpace:preferred.mapCoordinateSpace??supplemental.mapCoordinateSpace,
    mapImageUrl:preferred.mapImageUrl??supplemental.mapImageUrl,mapFormat:preferred.mapFormat??supplemental.mapFormat,
    popularityScore:Math.max(preferred.popularityScore,supplemental.popularityScore)
   });
  };
  for(const location of locations){
   const buildings=new Map(location.buildings.map(building=>[building.id,building]));
   const floors=new Map(location.floors.map(floor=>[floor.id,floor]));
   for(const destination of location.destinations){
    add({
     id:destination.id,name:destination.name,description:destination.description,
     searchableTerms:[...destination.searchableTerms,...categoryAliases(destination.category.name)],aliases:categoryAliases(destination.category.name),category:destination.category.name,
     categoryId:destination.categoryId,icon:destination.category.icon,locationId:location.id,locationName:location.name,
     buildingId:destination.buildingId,buildingName:destination.building?.name,
     floorId:destination.floorId,floorName:destination.floor?.name,floorLevel:destination.floor?.level,
     nodeId:destination.nodeId,accessible:destination.accessible,source:'DESTINATION'
    });
   }
   for(const blueprint of location.blueprints){
    const metadata=metadataRecord(blueprint.metadata);
    const editableMap=isRecord(metadata.editableMap)?metadata.editableMap:{};
    const mapElements=Array.isArray(editableMap.elements)?editableMap.elements:[];
    const calibration=isRecord(metadata.calibration)?metadata.calibration:{};
    const buildingId=text(calibration.buildingId),floorId=text(calibration.floorId)||text(blueprint.floorId);
    const building=buildings.get(buildingId),floor=floors.get(floorId);
    const originalPath=text(metadata.originalPath).replace(/\\/g,'/');
    const mapImageUrl=originalPath&&['PNG','JPG','JPEG','SVG','WEBP'].includes(blueprint.format.toUpperCase())
     ?'/uploads/'+originalPath.replace(/^uploads\//,''):undefined;
    for(const raw of mapElements){
     if(!isRecord(raw)||raw.visible===false)continue;
     const kind=text(raw.kind).toUpperCase();
     if(['CORRIDOR','DOOR'].includes(kind))continue;
     const name=text(raw.label);if(!name)continue;
     add({
      id:'map:'+blueprint.id+':'+text(raw.id),name,description:text(raw.description),
      aliases:[...kindAliases(kind,name),...categoryAliases(categoryFor(kind,text(raw.category)))],category:categoryFor(kind,text(raw.category)),
      locationId:location.id,locationName:location.name,buildingId,
      buildingName:text(editableMap.building)||building?.name,floorId,
      floorName:text(raw.floor)||text(editableMap.floor)||floor?.name,floorLevel:floor?.level,
      accessible:!['STAIR'].includes(kind),source:'UPLOADED_MAP',blueprintId:blueprint.id,
      mapX:typeof raw.x==='number'?raw.x:undefined,mapY:typeof raw.y==='number'?raw.y:undefined,
      mapCoordinateSpace:'NORMALIZED_BLUEPRINT',mapImageUrl,mapFormat:blueprint.format,
      popularityScore:['ENTRANCE','RESTROOM','ELEVATOR'].includes(kind)?3:1
     });
    }
    const studioDraft=isRecord(metadata.studioDraft)?metadata.studioDraft:{};
    const graphNodes=Array.isArray(studioDraft.nodes)?studioDraft.nodes:[];
    for(const raw of graphNodes){
     if(!isRecord(raw)||!['DESTINATION','ENTRANCE','EXIT','ELEVATOR','RAMP','STAIR','TRANSIT'].includes(text(raw.kind).toUpperCase()))continue;
     const name=text(raw.label);if(!name)continue;
     const kind=text(raw.kind).toUpperCase();
     add({
      id:'draft:'+blueprint.id+':'+text(raw.id),name,aliases:[...kindAliases(kind,name),...categoryAliases(categoryFor(kind,''))],
      category:categoryFor(kind,''),locationId:location.id,locationName:location.name,
      buildingId,buildingName:building?.name,floorId,floorName:floor?.name,floorLevel:floor?.level,
      accessible:kind!=='STAIR',source:'GRAPH_DRAFT',blueprintId:blueprint.id,
      mapX:typeof raw.x==='number'?raw.x:undefined,mapY:typeof raw.y==='number'?raw.y:undefined,
      mapCoordinateSpace:'BLUEPRINT_LOCAL',mapImageUrl,mapFormat:blueprint.format
     });
    }
   }
   for(const version of location.mapVersions){
    for(const node of version.nodes){
     if(!node.label||!['DESTINATION','ENTRANCE','EXIT','ELEVATOR','RAMP','STAIR','TRANSIT'].includes(node.kind))continue;
     add({
      id:node.id,name:node.label,aliases:[...kindAliases(node.kind,node.label),...categoryAliases(categoryFor(node.kind,''))],category:categoryFor(node.kind,''),
      locationId:location.id,locationName:location.name,buildingId:node.buildingId,
      buildingName:node.building?.name,floorId:node.floorId,floorName:node.floor?.name,
      floorLevel:node.floor?.level,nodeId:node.id,accessible:node.accessible,source:'PUBLISHED_GRAPH',
      popularityScore:node.kind==='ENTRANCE'||node.kind==='ELEVATOR'?3:2
     });
    }
   }
  }

  // Blueprints can be edited before they are associated with a venue.
  // Keep their named map elements searchable instead of silently dropping them.
  if(!requestedLocation){
   const unassignedBlueprints=await prisma.blueprint.findMany({
    where:{locationId:null},
    select:{id:true,name:true,format:true,metadata:true}
   });
   for(const blueprint of unassignedBlueprints){
    const metadata=metadataRecord(blueprint.metadata);
    const editableMap=isRecord(metadata.editableMap)?metadata.editableMap:{};
    const elements=Array.isArray(editableMap.elements)?editableMap.elements:[];
    const originalPath=text(metadata.originalPath).replace(/\\/g,'/');
    const mapImageUrl=originalPath&&['PNG','JPG','JPEG','SVG','WEBP'].includes(blueprint.format.toUpperCase())
     ?'/uploads/'+originalPath.replace(/^uploads\//,''):undefined;
    for(const raw of elements){
     if(!isRecord(raw)||raw.visible===false)continue;
     const kind=text(raw.kind).toUpperCase();
     if(['CORRIDOR','DOOR'].includes(kind))continue;
     const name=text(raw.label);if(!name)continue;
     add({
      id:'map:'+blueprint.id+':'+text(raw.id),name,description:text(raw.description),
      aliases:[...kindAliases(kind,name),...categoryAliases(categoryFor(kind,text(raw.category)))],category:categoryFor(kind,text(raw.category)),
      locationId:'unassigned',locationName:blueprint.name,
      buildingName:text(editableMap.building)||undefined,floorName:text(raw.floor)||text(editableMap.floor)||undefined,
      accessible:kind!=='STAIR',source:'UPLOADED_MAP',blueprintId:blueprint.id,
      mapX:typeof raw.x==='number'?raw.x:undefined,mapY:typeof raw.y==='number'?raw.y:undefined,
      mapCoordinateSpace:'NORMALIZED_BLUEPRINT',mapImageUrl,mapFormat:blueprint.format,
      popularityScore:['ENTRANCE','RESTROOM','ELEVATOR'].includes(kind)?3:1
     });
    }
    const studioDraft=isRecord(metadata.studioDraft)?metadata.studioDraft:{};
    const graphNodes=Array.isArray(studioDraft.nodes)?studioDraft.nodes:[];
    for(const raw of graphNodes){
     if(!isRecord(raw)||!['DESTINATION','ENTRANCE','EXIT','ELEVATOR','RAMP','STAIR','TRANSIT'].includes(text(raw.kind).toUpperCase()))continue;
     const name=text(raw.label);if(!name)continue;
     const kind=text(raw.kind).toUpperCase();
     add({
      id:'draft:'+blueprint.id+':'+text(raw.id),name,aliases:[...kindAliases(kind,name),...categoryAliases(categoryFor(kind,''))],
      category:categoryFor(kind,''),locationId:'unassigned',locationName:blueprint.name,
      buildingName:text(editableMap.building)||undefined,floorName:text(editableMap.floor)||undefined,
      accessible:kind!=='STAIR',source:'GRAPH_DRAFT',blueprintId:blueprint.id,
      mapX:typeof raw.x==='number'?raw.x:undefined,mapY:typeof raw.y==='number'?raw.y:undefined,
      mapCoordinateSpace:'BLUEPRINT_LOCAL',mapImageUrl,mapFormat:blueprint.format
     });
    }
   }
  }
  const results=[...entries.values()].sort((a,b)=>a.name.localeCompare(b.name));
  const categories=[...new Set(results.map(item=>item.category))].sort((a,b)=>a.localeCompare(b));
  res.setHeader('Cache-Control','no-store');
  res.json({destinations:results,categories,count:results.length,locations:locations.map(location=>({id:location.id,name:location.name}))});
 }catch(error){next(error);}
}
