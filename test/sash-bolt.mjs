// Check source-led proportions and assembly contacts in the delivered geometry.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const data=read('public/asset-review/assets/sash-bolt.json');
const trace=read('public/asset-review/references/sash-bolt-trace.json');
const part=label=>{const p=data.parts.find(p=>p.name===label);assert.ok(p,label);return p;};
const bounds=p=>{
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<p.p.length;i++){const a=i%3;min[a]=Math.min(min[a],p.p[i]);max[a]=Math.max(max[a],p.p[i]);}
 return {min,max,size:max.map((v,i)=>v-min[i])};
};
const near=(a,b,tol,label)=>assert.ok(Math.abs(a-b)<=tol,`${label}: ${a} vs ${b}`);
function components(p){
 const parent=new Map();
 const find=k=>{if(!parent.has(k))parent.set(k,k);if(parent.get(k)!==k)parent.set(k,find(parent.get(k)));return parent.get(k);};
 const key=i=>p.p.slice(i,i+3).map(v=>v.toFixed(6)).join(',');
 for(let i=0;i<p.p.length;i+=9){const keys=[key(i),key(i+3),key(i+6)],r=find(keys[0]);for(const k of keys.slice(1))parent.set(find(k),r);}
 return new Set([...parent.keys()].map(find)).size;
}

const upper=bounds(part('Upper hourglass / rebated perimeter'));
const lower=bounds(part('Lower triangle / rebated perimeter'));
near(upper.size[0]/upper.size[1],trace.upperSash.widthHeightPixelsApprox[0]/trace.upperSash.widthHeightPixelsApprox[1],.004,'Upper frame normalized drawing ratio');
near(lower.size[1]/lower.size[0],trace.lowerSash.widthHeightPixelsApprox[1]/trace.lowerSash.widthHeightPixelsApprox[0],.004,'Lower frame normalized drawing ratio');
console.log('ok hourglass and lower triangular frame match independent drawing proportions');

for(const [group,label,headCount] of [['horizontal-bolt','Horizontal',4],['vertical-bolt','Vertical',5]]){
 const groupParts=data.parts.filter(p=>p.group===group);
 const get=suffix=>{const p=groupParts.find(p=>p.name.endsWith(suffix));assert.ok(p,suffix);return p;};
 const plate=bounds(get('shaped backing plate'));
 const guides=get('three shaft guide straps');
 const heads=get('visible slotted mounting heads');
 assert.equal(components(guides),3,`${label}: three separate source-visible guides`);
 assert.equal(components(heads),headCount,`${label}: source-visible mounting head count`);
 near(bounds(guides).min[2],plate.max[2],.0001,`${label}: guide feet contact backing plate`);
 near(bounds(heads).min[2],plate.max[2],.0001,`${label}: mounting heads seat on backing plate`);
 const slider=get('sliding shaft and operating ring');
 assert.ok(slider.motion && /Schematic/.test(slider.motion.status));
 assert.equal(groupParts.filter(p=>p.motion).length,1,`${label}: only shaft/ring moves`);
 console.log('ok',label,'bolt has source-visible guides/heads, seated contacts, schematic sliding shaft');
}
assert.equal(data.parts.filter(p=>p.motion).length,2,'No invented sash hinges or glass movement');
assert.equal(data.parts.filter(p=>p.alpha<1).length,3,'Three seated glazing volumes');
assert.match(data.quality.physicalScale,/Illustrative/);
assert.match(data.quality.finish,/not documented/);

const bytes=readFileSync('public/asset-review/assets/sash-bolt.glb');
const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
assert.ok(gltf.animations?.length,'Portable GLB contains the bolt demonstration');
const animated=new Set(gltf.animations.flatMap(a=>a.channels.map(c=>gltf.nodes[c.target.node].name)));
assert.equal(animated.size,2,'GLB animates exactly the two shaft/ring assemblies');
assert.ok([...animated].every(n=>/sliding shaft and operating ring/.test(n)));
console.log('PASS drawing proportions, visible fasteners, assembly contacts and exported bolt animation');
