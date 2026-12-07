import type {BlueprintFileResult} from '../../services/blueprintService';
type Pair=[number,number];
function pairs(value:unknown,out:Pair[]=[]):Pair[]{if(Array.isArray(value)){if(value.length>=2&&typeof value[0]==='number'&&typeof value[1]==='number')out.push([value[0],value[1]]);else value.forEach(v=>pairs(v,out));}return out;}
export function VectorPreview({item}:{item:BlueprintFileResult}){
 const features=item.geometry.features as Array<{geometry?:{type:string;coordinates?:unknown;geometries?:unknown[]};properties?:Record<string,unknown>}>;
 const sets=features.flatMap(feature=>{const g=feature.geometry;if(!g)return [];if(g.type==='GeometryCollection')return (g.geometries??[]).map(x=>({type:(x as any).type,coords:pairs((x as any).coordinates)}));return [{type:g.type,coords:pairs(g.coordinates)}];}).filter(x=>x.coords.length>0);
 const all=sets.flatMap(x=>x.coords);if(!all.length)return <div className="bp-preview-placeholder"><span>No renderable vector geometry found.</span><small>Review the original CAD / geographic source manually.</small></div>;
 const xs=all.map(p=>p[0]),ys=all.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),dx=maxX-minX||1,dy=maxY-minY||1;
 const point=([x,y]:Pair)=>[(x-minX)/dx*960+20,680-(y-minY)/dy*660];
 return <div className="bp-vector-preview"><svg viewBox="0 0 1000 700" role="img" aria-label="Rendered vector blueprint">{sets.map((set,i)=>{const pts=set.coords.map(point);const closed=set.type==='Polygon'||set.type==='MultiPolygon';if(set.type==='Point'||set.type==='MultiPoint')return pts.map((p,j)=><circle key={i+'-'+j} cx={p[0]} cy={p[1]} r="5"/>);const str=pts.map(p=>p.join(',')).join(' ');return closed?<polygon key={i} points={str}/>:<polyline key={i} points={str}/>;})}</svg></div>;
}