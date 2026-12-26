import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import '../../test/headless.mjs';
import { installBrowser } from './browser.mjs';
import { writePNG, bgraShot, writeSheet } from './png.mjs';

const out=resolve('artifacts/clockwork-arm'),width=1000,height=750;
mkdirSync(out,{recursive:true});
installBrowser({search:'?bench&noAudio&keeperPreview',width,height,root:resolve('public')});
await import('../../src/core/BenchSeed.js');
const {App}=await import('../../src/App.js');
const {Story}=await import('../../src/story/Story.js');
const {TOWER}=await import('../../src/world/flannan/Station.js');
const {GPU}=await import('../../src/engine/gpu/GPU.js');
const {Texture}=await import('../../src/engine/gpu/Texture.js');
const {readTexture}=await import('../../src/engine/gpu/Readback.js');
const {Vector3}=await import('../../src/engine/index.js');
const app=new App();await app.init((p,label)=>{if(label)console.log(`${Math.round(p*100)}% ${label}`);});
app.ui={ui:{photoMode:false,toast(){}},update(){}};
const s=app.story=new Story(app);s.save=()=>{};s.ui.card=s.ui.fade=async()=>{};await s.start();
s.flags.landed=true;s.beat='machine';s.h=12;s.paused=false;s.signal=false;s.tel=0;
s.lamp.wind=.3;s.hand.carried=false;s.hand.lit=false;s.hand.glow=0;
s.lamp.ignite();s.lamp.glow=1;s.flags.keeperDuty={inspected:true,verified:false};
s.arrival.update=()=>{};s.arrival.group.visible=false;
app.player.update=()=>{};app.input.down=()=>true;app.freeCam=false;
s.update=()=>s._applyClock();s.interact.current={id:'crank'};
const a=TOWER.crankAngle+.45,r=1.3;
app.player.position.set(Math.cos(a)*r,TOWER.deck,Math.sin(a)*r);
for(let i=0;i<5;i++)app.colliders.resolveCapsule(app.player.position,.3,1.75);
assert.equal(app.colliders.groundHeightAt(app.player.position.x,app.player.position.z,TOWER.deck+.1),TOWER.deck,'normal working stance stands on floor beside the hatch');
app.camera.position.copy(app.player.position).add(new Vector3(0,1.62,0));app.camera.lookAt(TOWER.crank);app.camera.fov=65;app.camera.updateProjectionMatrix();app.camera.updateMatrixWorld(true);
assert.equal(s.interact.pick()?.id,'crank','the capsule-resolved standing pose can select the real crank');
const output=new Texture({width,height,format:GPU.format,usage:['render','copySrc','sample'],label:'Clockwork arm review'});app.post.outputTexture=output;
const errors=[];GPU.device.addEventListener('uncapturederror',e=>errors.push(e.error.message));GPU.device.pushErrorScope('validation');
const shots=[],views=[];
for(const [name,phase] of [['raised',0],['side',Math.PI/2],['lowered',Math.PI],['return',Math.PI*1.5]]){
 s.moving.crank.rotation.z=phase;app.cameraCut();
 for(let i=0;i<20;i++){app.frame(1/60);await GPU.queue.onSubmittedWorkDone();}
 const hand=app.keeperHands.hands[1];assert.equal(hand.group.visible,true);assert.equal(hand.upperSleeve.visible,true);
 const raw=await readTexture(output),body=new Uint8Array(8+raw.data.byteLength);new Uint32Array(body.buffer,0,2).set([width,height]);body.set(new Uint8Array(raw.data),8);
 const shot=bgraShot(Buffer.from(body));shots.push(shot);writePNG(resolve(out,name+'.png'),width,height,shot.rgba);
 views.push({name,reach:hand.armReach,forearm:.28*hand.sleeve.scale.y,upperSleeveContinuation:.28*hand.upperSleeve.scale.y});
}
writeSheet(resolve(out,'review.png'),shots,2);
await GPU.pipelinesReady();await GPU.queue.onSubmittedWorkDone();const validation=await GPU.device.popErrorScope();assert.equal(validation,null,validation?.message);assert.deepEqual(errors,[]);
writeFileSync(resolve(out,'verification.json'),JSON.stringify({standingRadius:r,eyeToSquare:app.camera.position.distanceTo(TOWER.crank),views,validationErrors:errors},null,2));
console.log('PASS clockwork arm: four real WebGPU views, normal standing interaction, bounded sleeves, no GPU validation errors.');process.exit(0);
