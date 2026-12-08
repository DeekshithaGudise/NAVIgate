import {Router} from 'express';
import {getDestinationIndex} from '../controllers/search.controller.js';
const router=Router();
router.get('/destinations',getDestinationIndex);
export {router as searchRouter};
