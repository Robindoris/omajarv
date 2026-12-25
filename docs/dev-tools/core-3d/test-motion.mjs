import assert from 'node:assert/strict';
import * as THREE from 'three';
import {bindCoreMotion} from './motion.mjs';
const model=new THREE.Group(), moving=[];
for(let i=0;i<3;i++){
 const ring=new THREE.Group();ring.name='Orbit_'+i;ring.rotation.set(.6+i*.7,.35*i,.2*i);model.add(ring);
 for(const prefix of ['Armor_','Lamps_','Rails_']){const part=new THREE.Object3D();part.name=prefix+i;ring.add(part);moving.push(part)}
}
for(const name of ['Plasma','Lattice','EnergyCoils']){const part=new THREE.Object3D();part.name=name;model.add(part);moving.push(part)}
const animate=bindCoreMotion(model);animate(0,0);model.updateMatrixWorld(true);
const before=moving.map(o=>o.matrixWorld.clone());animate(2,0);model.updateMatrixWorld(true);
moving.forEach((o,i)=>assert.ok(!o.matrixWorld.equals(before[i]),o.name+' should animate without audio'));
const pose=model.getObjectByName('Plasma').scale.x;animate(2,.8);assert.ok(model.getObjectByName('Plasma').scale.x>pose);
console.log('PASS: all 12 model parts animate at idle; voice adds pulse.');
