import { prisma } from '../models/prisma.js';
export const locationService={async list(){return prisma.location.findMany({orderBy:{name:'asc'},include:{buildings:true}});}};