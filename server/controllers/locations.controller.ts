import type { Request,Response,NextFunction } from 'express';
import { locationService } from '../services/location.service.js';
import {prisma} from '../models/prisma.js';
export async function listLocations(_req:Request,res:Response,next:NextFunction){try{res.json(await locationService.list());}catch(error){next(error);}}
export async function getPublishedNavigationGraph(req:Request,res:Response,next:NextFunction){try{
 const locationId=String(req.params.id);if(!locationId||locationId.length>128){res.status(400).json({error:'Invalid location identifier.'});return;}
 const location=await prisma.location.findUnique({where:{id:locationId},include:{organization:true,mapVersions:{where:{status:'PUBLISHED'},include:{nodes:{include:{floor:true,building:true}},edges:true},orderBy:{version:'desc'}}}});
 if(!location){res.status(404).json({error:'Location not found.'});return;}
 const nodes=location.mapVersions.flatMap(version=>version.nodes.map(node=>({
  id:node.id,organizationId:location.organizationId,locationId:location.id,buildingId:node.buildingId??undefined,floorId:node.floorId??undefined,
  floorLevel:node.floor?.level,floorName:node.floor?.name,buildingName:node.building?.name,kind:node.kind,x:node.x,y:node.y,coordinateUnits:node.latitude!==null&&node.longitude!==null?'DEGREES' as const:'METERS' as const,
  latitude:node.latitude??undefined,longitude:node.longitude??undefined,label:node.label??undefined,accessible:node.accessible,
 })));
 const edges=location.mapVersions.flatMap(version=>version.edges.filter(edge=>!edge.isBlocked).map(edge=>({
  id:edge.id,fromNodeId:edge.fromNodeId,toNodeId:edge.toNodeId,kind:edge.kind,distanceMeters:edge.distanceMeters,
  bidirectional:edge.bidirectional,accessible:edge.accessible,travelTimeSeconds:edge.travelTimeSeconds??undefined,
  blocked:edge.isBlocked,
 })));
 res.json({organizationId:location.organizationId,locationId:location.id,version:location.mapVersions.map(v=>`${v.blueprintId}:${v.version}`).join('|'),nodes,edges});
 }catch(error){next(error);}}
