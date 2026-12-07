import { PrismaClient,MapEnvironment } from '@prisma/client';
const prisma=new PrismaClient();
async function main(){
 const org=await prisma.organization.upsert({where:{slug:'nmit-demo'},update:{},create:{name:'NMIT Demonstration Environment',slug:'nmit-demo',description:'Sample data only; NAVigate is venue-agnostic.'}});
 const location=await prisma.location.create({data:{organizationId:org.id,name:'NMIT Campus',address:'Bengaluru, Karnataka, India',environment:MapEnvironment.HYBRID,timezone:'Asia/Kolkata'}});
 const building=await prisma.building.create({data:{locationId:location.id,name:'BS Block',code:'BS'}});
 const categoryDefs=[['Academic','academic','#3978df'],['Laboratory','laboratory','#7b61c9'],['Library','library','#168b83'],['Faculty','faculty','#66788b'],['Vertical transport','vertical-transport','#d18b35'],['Accessibility','accessibility','#259b76'],['Amenities','amenities','#d47a58'],['Access & parking','access-parking','#718096']] as const;
 const categoryMap=new Map<string,string>();
 for(const [name,slug,color] of categoryDefs){const c=await prisma.category.create({data:{organizationId:org.id,name,slug,color}});categoryMap.set(slug,c.id);}
 const floors=[];for(const f of [{name:'Ground Floor',level:0},{name:'First Floor',level:1},{name:'Second Floor',level:2}])floors.push(await prisma.floor.create({data:{locationId:location.id,buildingId:building.id,...f}}));
 const destinations=[['ISE Department','academic',0],['ISE Labs','laboratory',1],['Intel Unnati Lab','laboratory',1],['Library','library',0],['Faculty Cabins','faculty',2],['Elevators','vertical-transport',0],['Staircases','vertical-transport',0],['Ramps','accessibility',0],['Washrooms','amenities',0],['Entrances','access-parking',0],['Parking Areas','access-parking',0],['Cafeteria','amenities',0]] as const;
 for(const [name,slug,index] of destinations)await prisma.destination.create({data:{locationId:location.id,buildingId:building.id,floorId:floors[index].id,categoryId:categoryMap.get(slug)!,name,searchableTerms:[name.toLowerCase(),slug],accessible:true}});
 console.info(`Seeded NMIT demo with ${destinations.length} destinations.`);
}
main().catch(e=>{console.error(e);process.exit(1)}).finally(async()=>prisma.$disconnect());