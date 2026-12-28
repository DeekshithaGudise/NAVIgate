import type {Request,Response,NextFunction} from 'express';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {prisma} from '../models/prisma.js';
export type OrganizationRole='OWNER'|'ADMIN'|'EDITOR'|'VIEWER';
export interface OrganizationActor {userId:string;organizationId:string;email:string;displayName?:string;role:OrganizationRole;}
declare global {namespace Express {interface Locals {organizationActor?:OrganizationActor;}}}
function verifyToken(token:string):{sub:string;exp:number;email?:string;name?:string;organizationId?:string}|null{
 const secret=process.env.NAVIGATE_JWT_SECRET;if(!secret)return null;
 const parts=token.split('.');if(parts.length!==3)return null;
 try{const input=parts[0]+'.'+parts[1],expected=createHmac('sha256',secret).update(input).digest(),supplied=Buffer.from(parts[2].replace(/-/g,'+').replace(/_/g,'/'),'base64');if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied))return null;const header=JSON.parse(Buffer.from(parts[0],'base64url').toString());if(header.alg!=='HS256'||header.typ!=='JWT')return null;const payload=JSON.parse(Buffer.from(parts[1],'base64url').toString());if(typeof payload.sub!=='string'||typeof payload.exp!=='number'||payload.exp<=Date.now()/1000)return null;return payload;}catch{return null;}
}
export function requireOrganizationRole(...roles:OrganizationRole[]){
 return async(req:Request,res:Response,next:NextFunction)=>{
  try{
   const organizationId=String(req.params.organizationId??req.body?.organizationId??'');
   if(!organizationId||organizationId.length>128){res.status(400).json({error:'Organization scope is required.'});return;}
   const authorization=req.header('authorization')??'',token=authorization.startsWith('Bearer ')?authorization.slice(7):'';
   const claims=verifyToken(token);if(!claims){res.status(401).json({error:'A valid organization access token is required.'});return;}
   if(claims.organizationId&&claims.organizationId!==organizationId){res.status(403).json({error:'Access token is scoped to a different organization.'});return;}
   const member=await prisma.organizationMember.findUnique({where:{organizationId_userId:{organizationId,userId:claims.sub}}});
   if(!member){res.status(403).json({error:'You do not belong to this organization.'});return;}
   const role=member.role as OrganizationRole;
   if(!['OWNER','ADMIN','EDITOR','VIEWER'].includes(role)){res.status(403).json({error:'Organization membership role is invalid.'});return;}
   if(roles.length&&!roles.includes(role)){res.status(403).json({error:'Your organization role does not permit this action.'});return;}
   res.locals.organizationActor={userId:claims.sub,organizationId,email:member.email,displayName:member.displayName??undefined,role};
   next();
  }catch(error){next(error);}
 };
}
export const editorRoles:OrganizationRole[]=['OWNER','ADMIN','EDITOR'];
export const adminRoles:OrganizationRole[]=['OWNER','ADMIN'];

export function requireBlueprintOrganizationRole(...roles:OrganizationRole[]){
 return async(req:Request,res:Response,next:NextFunction)=>{
  try{
   const token=(req.header('authorization')??'').replace(/^Bearer /,'');const claims=verifyToken(token);
   const blueprintId=String(req.params.id??'');const blueprint=await prisma.blueprint.findUnique({where:{id:blueprintId},include:{location:true}});
   if(!blueprint){res.status(404).json({error:'Blueprint not found.'});return;}
   if(!claims&&!blueprint.locationId&&req.method==='PUT'){
    const requestedLocation=String(req.body?.calibration?.locationId??'');
    if(requestedLocation){res.status(401).json({error:'An organization token is required before associating a blueprint with a location.'});return;}
    next();return;
   }
   if(!claims){res.status(401).json({error:'A valid organization access token is required.'});return;}
   const organizationId=blueprint.location?.organizationId??claims.organizationId??'';
   if(!organizationId||claims.organizationId&&claims.organizationId!==organizationId){res.status(403).json({error:'This blueprint is not available in your organization scope.'});return;}
   const member=await prisma.organizationMember.findUnique({where:{organizationId_userId:{organizationId,userId:claims.sub}}});
   if(!member){res.status(403).json({error:'You do not belong to the blueprint organization.'});return;}
   const role=member.role as OrganizationRole;if(roles.length&&!roles.includes(role)){res.status(403).json({error:'Your organization role does not permit this blueprint action.'});return;}
   res.locals.organizationActor={userId:claims.sub,organizationId,email:member.email,displayName:member.displayName??undefined,role};next();
  }catch(error){next(error);}
 };
}
