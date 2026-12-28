import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareGraphForPublication,type StoredGraphDraft} from '../../server/services/graphPublication.service';

const scope={organizationId:'tenant-hospital',locationId:'city-hospital'};
const calibration={locationId:'city-hospital',buildingId:'tower-a',floorId:'ground',units:'DEGREES',manualSetup:false,buildingBoundaryConfirmed:true};
function draft(sourceUnits='DEGREES'):StoredGraphDraft{return {
 version:1,coordinateSpace:'BLUEPRINT_LOCAL',sourceUnits,reviewStatus:'DRAFT',
 nodes:[
  {id:'entrance',label:'Main entrance',kind:'ENTRANCE',x:77.5,y:13},
  {id:'lobby',label:'Lobby junction',kind:'JUNCTION',x:77.5001,y:13},
 ],
 edges:[{id:'corridor',fromNodeId:'entrance',toNodeId:'lobby',kind:'CORRIDOR',distance:0.0001,accessible:true,bidirectional:true}],
};}
test('geographic graph publication converts longitude/latitude segments to metres',()=>{
 const graph=prepareGraphForPublication(draft(),calibration,scope);
 assert.equal(graph.organizationId,scope.organizationId);
 assert.equal(graph.nodes[0].longitude,77.5);
 assert.equal(graph.nodes[0].latitude,13);
 assert.ok(graph.edges[0].distanceMeters>10&&graph.edges[0].distanceMeters<12);
});
test('feet coordinates and edge lengths are converted to metres',()=>{
 const value=draft('FEET');
 value.nodes[1].x=10;
 value.edges[0].distance=10;
 const graph=prepareGraphForPublication(value,{...calibration,units:'FEET'},scope);
 assert.equal(graph.nodes[1].x,3.048);
 assert.equal(graph.edges[0].distanceMeters,3.048);
});
test('publication rejects unit mismatches and uncalibrated CAD drawing units',()=>{
 assert.throws(()=>prepareGraphForPublication(draft('DEGREES'),{...calibration,units:'METERS'},scope),/source units and confirmed calibration units must match/i);
 assert.throws(()=>prepareGraphForPublication(draft('DRAWING_UNITS'),{...calibration,units:'DRAWING_UNITS'},scope),/CAD drawing units need an explicit source-unit calibration/i);
});
test('publication rejects disconnected or invalid graph drafts',()=>{
 const broken=draft();
 broken.nodes.push({id:'isolated',label:'Unconnected room',kind:'DESTINATION',x:77.51,y:13});
 assert.throws(()=>prepareGraphForPublication(broken,calibration,scope),/Every published node must connect/i);
 const invalid=draft();invalid.edges[0].distance=0;
 assert.throws(()=>prepareGraphForPublication(invalid,calibration,scope),/invalid or dangling connection/i);
});
test('publication requires location, building, floor and confirmed calibration',()=>{
 assert.throws(()=>prepareGraphForPublication(draft(),{...calibration,floorId:undefined},scope),/location, building and floor/i);
 assert.throws(()=>prepareGraphForPublication(draft(),{...calibration,buildingBoundaryConfirmed:false},scope),/confirm the building boundary/i);
});
