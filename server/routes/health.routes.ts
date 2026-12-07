import { Router } from 'express';
const router=Router();
router.get('/',(_req,res)=>res.json({status:'ok',service:'navigate-api',timestamp:new Date().toISOString()}));
export {router as healthRouter};