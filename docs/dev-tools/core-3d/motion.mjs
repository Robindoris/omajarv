// Animate local transforms from the original pose; never overwrite drag rotation.
export function bindCoreMotion(model) {
 const parts=[];
 model.traverse(o=>{
  if (/^(Orbit_\d+|Plasma|Nucleus|Lattice|EnergyCoils)$/.test(o.name)) {
   parts.push({o,rotation:o.rotation.clone(),scale:o.scale.clone()});
  }
 });
 return (time,level)=>{
  for(const {o,rotation:r,scale:s} of parts){
   o.rotation.copy(r);o.scale.copy(s);
   if(o.name.startsWith('Orbit_')){
    const i=Number(o.name.split('_')[1]);
    o.rotation.z+=(i%2?1:-1)*time*(.45+i*.16);
    o.rotation.x+=Math.sin(time*.4+i)*.16;
    o.rotation.y+=Math.cos(time*.3+i)*.12;
   }else if(o.name==='EnergyCoils'){
    o.rotation.z-=time*.65;o.rotation.y+=Math.sin(time*.45)*.15;
    o.scale.multiplyScalar(1+Math.sin(time*2)*.025+level*.045);
   }else if(o.name==='Lattice'){
    o.rotation.y-=time*.32;o.rotation.x+=time*.17;
    o.scale.multiplyScalar(1+Math.sin(time*1.7)*.035+level*.08);
   }else{
    o.rotation.y+=time*.4;o.rotation.z+=time*.21;
    o.scale.multiplyScalar(1+Math.sin(time*2.4)*.06+level*.12);
   }
  }
 };
}
