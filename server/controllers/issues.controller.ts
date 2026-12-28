import type {Request,Response,NextFunction} from 'express';
import {unlink} from 'node:fs/promises';
import {prisma} from '../models/prisma.js';
const issueTypes=new Set(['INCORRECT_ROOM_LOCATION','MISSING_DESTINATION','BLOCKED_PASSAGE','INCORRECT_ROUTE','ELEVATOR_NOT_WORKING','ACCESSIBILITY_PROBLEM','OTHER']);
async function discardUploadedPhoto(req:Request){if(req.file)await unlink(req.file.path).catch(()=>undefined);}
export async function createIssueReport(req:Request,res:Response,next:NextFunction){
 try{
  const submissionKey=req.get('Idempotency-Key')?.trim()||null;
  if(submissionKey&&submissionKey.length>128){await discardUploadedPhoto(req);res.status(400).json({error:'Invalid report submission key.'});return;}
  if(submissionKey){
   const existing=await prisma.issueReport.findUnique({where:{submissionKey}});
   if(existing){await discardUploadedPhoto(req);res.status(200).json({issue:existing,duplicate:true});return;}
  }
  const locationId=String(req.body.locationId??''),type=String(req.body.type??''),description=String(req.body.comments??req.body.description??'').trim();
  if(!locationId||locationId.length>128||!issueTypes.has(type)||!description||description.length>4000){await discardUploadedPhoto(req);res.status(400).json({error:'Location, valid issue type and comments (up to 4,000 characters) are required.'});return;}
  const location=await prisma.location.findUnique({where:{id:locationId}});
  if(!location){await discardUploadedPhoto(req);res.status(404).json({error:'Location not found.'});return;}
  const buildingId=String(req.body.buildingId??'')||null,floorId=String(req.body.floorId??'')||null,nodeId=String(req.body.nodeId??'')||null,edgeId=String(req.body.edgeId??'')||null;
  if(buildingId&&!await prisma.building.findFirst({where:{id:buildingId,locationId}})){await discardUploadedPhoto(req);res.status(400).json({error:'Building does not belong to this location.'});return;}
  if(floorId&&!await prisma.floor.findFirst({where:{id:floorId,locationId,...(buildingId?{buildingId}:{})}})){await discardUploadedPhoto(req);res.status(400).json({error:'Floor does not belong to this location/building.'});return;}
  if(nodeId&&!await prisma.navigationNode.findFirst({where:{id:nodeId,locationId}})){await discardUploadedPhoto(req);res.status(400).json({error:'Map node does not belong to this location.'});return;}
  if(edgeId&&!await prisma.navigationEdge.findFirst({where:{id:edgeId,fromNode:{locationId}}})){await discardUploadedPhoto(req);res.status(400).json({error:'Map connection does not belong to this location.'});return;}
  const photoUrl=req.file?'/uploads/issues/'+req.file.filename:null;
  try{
   const issue=await prisma.issueReport.create({data:{locationId,buildingId,floorId,nodeId,edgeId,type,description,photoUrl,submissionKey}});
   res.status(201).json({issue});
  }catch(error){
   if(submissionKey&&typeof error==='object'&&error!==null&&'code'in error&&(error as {code?:string}).code==='P2002'){
    const existing=await prisma.issueReport.findUnique({where:{submissionKey}});
    if(existing){await discardUploadedPhoto(req);res.status(200).json({issue:existing,duplicate:true});return;}
   }
   await discardUploadedPhoto(req);
   throw error;
  }
 }catch(error){next(error);}
}
export async function listOrganizationIssues(req:Request,res:Response,next:NextFunction){try{const issues=await prisma.issueReport.findMany({where:{location:{organizationId:req.params.organizationId}},include:{location:{select:{name:true}},},orderBy:{createdAt:'desc'},take:500});res.json({issues});}catch(e){next(e);}}
export async function updateIssueStatus(req:Request,res:Response,next:NextFunction){try{const issue=await prisma.issueReport.findFirst({where:{id:req.params.issueId,location:{organizationId:req.params.organizationId}}});if(!issue){res.status(404).json({error:'Issue report not found in this organization.'});return;}const status=String(req.body.status??'');if(!['OPEN','IN_REVIEW','RESOLVED','REJECTED'].includes(status)){res.status(400).json({error:'Invalid issue status.'});return;}const resolutionNote=typeof req.body.resolutionNote==='string'?req.body.resolutionNote.trim().slice(0,2000):'';const saved=await prisma.issueReport.update({where:{id:issue.id},data:{status:status as 'OPEN'|'IN_REVIEW'|'RESOLVED'|'REJECTED',resolutionNote:resolutionNote||null,resolvedAt:status==='RESOLVED'?new Date():null}});res.json({issue:saved});}catch(e){next(e);}}
