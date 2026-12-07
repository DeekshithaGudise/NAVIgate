import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { healthRouter } from './routes/health.routes.js';
import { locationsRouter } from './routes/locations.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
const app=express();const port=Number(process.env.API_PORT??4000);
app.use(cors({origin:process.env.CLIENT_ORIGIN??'http://localhost:5173'}));app.use(express.json({limit:'2mb'}));app.use('/api/health',healthRouter);app.use('/api/locations',locationsRouter);app.use(errorHandler);
app.listen(port,()=>console.info(`NAVigate API listening on http://localhost:${port}`));