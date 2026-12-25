import {bindCoreMotion} from './motion.mjs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
window.createJarvisCore=function(canvas,getLevel,fetchAsset){
 const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,1,.1,30);camera.position.z=5.1;
 const group=new THREE.Group();scene.add(group);
 let mode='idle',reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,model,animateModel,drag=false,lastX=0,lastY=0,last=0,spin=0;
 const material=new THREE.MeshBasicMaterial({color:0x66ccff});
 const armor=new THREE.MeshStandardMaterial({color:0x233640,metalness:.8,roughness:.28});
 const lattice=new THREE.MeshBasicMaterial({color:0xffffff,wireframe:true,transparent:true,opacity:.35});
 const solid=v=>{v=(v||'').trim();const m=v.match(/^rgba?\(([^)]+)\)$/);if(!m)return v;const p=m[1].split(/[,/\s]+/).filter(Boolean).map(Number);return`rgb(${Math.round(p[0])},${Math.round(p[1])},${Math.round(p[2])})`};
 scene.add(new THREE.HemisphereLight(0xddeeff,0x151522,2));
 const key=new THREE.DirectionalLight(0xffffff,4);key.position.set(3,4,5);scene.add(key);
 const rim=new THREE.DirectionalLight(0x88ccff,3);rim.position.set(-4,-2,2);scene.add(rim);
 const points=new Float32Array(180*3);
 for(let i=0;i<180;i++){const a=i*2.399963,r=1.35+(i%7)*.035,z=1-2*(i+.5)/180;points[i*3]=r*Math.sqrt(1-z*z)*Math.cos(a);points[i*3+1]=r*z;points[i*3+2]=r*Math.sqrt(1-z*z)*Math.sin(a)}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(points,3));
 const motes=new THREE.Points(geometry,new THREE.PointsMaterial({color:0x88ddff,size:.018,transparent:true,opacity:.65}));group.add(motes);
 const glow=new THREE.Mesh(new THREE.SphereGeometry(.43,24,16),new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{tint:{value:new THREE.Color(0x66ccff)}},vertexShader:'varying vec3 n; varying vec3 v; void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'uniform vec3 tint; varying vec3 n; varying vec3 v; void main(){float a=pow(1.-abs(dot(normalize(n),normalize(v))),2.);gl_FragColor=vec4(tint,a*.6);}'}));group.add(glow);
 fetchAsset('/core.glb').then(r=>{if(!r.ok)throw Error('Asset unavailable');return r.arrayBuffer()}).then(b=>new GLTFLoader().parse(b,'',g=>{model=g.scene;model.traverse(o=>{if(o.isMesh)o.material=o.name.startsWith('Armor')?armor:o.name==='Lattice'?lattice:material});group.add(model);animateModel=bindCoreMotion(model)},()=>fallback())).catch(fallback);
 function fallback(){const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.8,2),material);model=orb;group.add(orb)}
 canvas.style.touchAction='none';canvas.style.pointerEvents='auto';canvas.removeAttribute('aria-hidden');canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Interactive 3D core. Drag to rotate; double tap to reset.');
 canvas.addEventListener('pointerdown',e=>{drag=true;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId)});
 canvas.addEventListener('pointermove',e=>{if(!drag)return;group.rotation.y+=(e.clientX-lastX)*.01;group.rotation.x+=(e.clientY-lastY)*.01;lastX=e.clientX;lastY=e.clientY});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,()=>drag=false);
 canvas.addEventListener('dblclick',()=>group.rotation.set(0,0,0));
 const observer=new ResizeObserver(()=>{const box=canvas.parentElement.getBoundingClientRect();if(!box.width||!box.height)return;renderer.setSize(box.width,box.height,false);camera.aspect=box.width/box.height;camera.updateProjectionMatrix()});observer.observe(canvas.parentElement);
 function frame(t){requestAnimationFrame(frame);const dt=Math.min((t-last)/1000,.05);last=t;if(document.hidden||!canvas.getBoundingClientRect().width)return;
 const css=getComputedStyle(document.documentElement);material.color.set(solid(css.getPropertyValue(mode==='thinking'?'--amber':mode==='error'?'--red':'--core'))||'#66ccff');
 armor.color.set(solid(css.getPropertyValue('--panel'))||'#233640');rim.color.copy(material.color);motes.material.color.copy(material.color);glow.material.uniforms.tint.value.copy(material.color);
 const level=Math.min(1,Math.max(0,Number(getLevel(t))||0));
 if(!reduced){spin+=dt*(mode==='thinking'?2.2:1);motes.rotation.y+=dt*.18;motes.rotation.x+=dt*.045;motes.material.opacity=.55+Math.sin(spin*1.6)*.12;glow.scale.setScalar(1.12+Math.sin(spin*2.4)*.06+level*.2);group.scale.setScalar(1+level*.08);if(animateModel)animateModel(spin,level)}else group.scale.setScalar(1);
 renderer.render(scene,camera);
 }requestAnimationFrame(frame);
 return {setMode:m=>mode=m,setReduced:r=>reduced=r};
};
