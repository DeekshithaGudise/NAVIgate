import { Router } from 'express';
import { listLocations,getPublishedNavigationGraph } from '../controllers/locations.controller.js';
const router=Router();router.get('/',listLocations);router.get('/:id/navigation-graph',getPublishedNavigationGraph);export {router as locationsRouter};