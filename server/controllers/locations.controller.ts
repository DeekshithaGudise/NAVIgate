import type { Request,Response,NextFunction } from 'express';
import { locationService } from '../services/location.service.js';
export async function listLocations(_req:Request,res:Response,next:NextFunction){try{res.json(await locationService.list());}catch(error){next(error);}}