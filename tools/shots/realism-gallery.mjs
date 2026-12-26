import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readPNG } from './png.mjs';

const out = resolve( 'artifacts/realism-pass' );
mkdirSync( out, { recursive: true } );
const views = [
	[ 'approach', 'The station approach', 'The familiar winter light and landscape, with the material changes in context.' ],
	[ 'path', 'The worn tramway', 'Compacted peaty fines and mineral aggregate share colour, roughness and shallow relief.' ],
	[ 'floor', 'Keeper’s floorboards', 'Small, filtered iron fixings sit at board ends, with the existing timber grain retained.' ],
	[ 'flags', 'Stone underfoot', 'Shallow rounded edges give the flag joints relief under grazing light.' ],
	[ 'glass', 'Through the lantern glass', 'Clear pane centres, faint waviness in reflections and salt concentrated beside the putty.' ],
	[ 'apparatus', 'The apparatus', 'Fine surface normals broaden unresolved highlights, while shadow bias follows the physical face.' ],
	[ 'night', 'Inside after dark', 'A check on the same finishes under the station’s warm local lights.' ],
	[ 'wetLanding', 'Rain at the landing', 'Wind-facing surfaces take the rain. Porous stone darkens while retaining its grain.' ],
	[ 'wetGallery', 'The exposed gallery', 'Broken wetting and limited upward surface films, with sheltered rooms kept dry.' ],
];
// Fail visibly if the gallery mixes cameras or incomplete capture runs.
for ( const profile of [ 'desktop', 'mobile' ] ) {
	const before = JSON.parse( readFileSync( resolve( out, profile, 'before-verification.json' ), 'utf8' ) );
	const after = JSON.parse( readFileSync( resolve( out, profile, 'after-verification.json' ), 'utf8' ) );
	assert.deepEqual( before.errors, [] ); assert.deepEqual( after.errors, [] );
	assert.equal( after.hashesUnchanged, true );
	for ( const [ name ] of views ) {
		assert.deepEqual( before.views[ name ], after.views[ name ], `${profile}/${name}: cameras and conditions must match` );
		for ( const tag of [ 'before', 'after' ] ) {
			const image = readPNG( readFileSync( resolve( out, profile, `${tag}-${name}.png` ) ) );
			assert.equal( image.width, after.width ); assert.equal( image.height, after.height );
		}
	}
}
writeFileSync( resolve( out, 'index.html' ), `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Seven Hunters · Realism passes</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#111a1d;color:#e5e5dc;font:16px/1.5 system-ui,sans-serif}main{max-width:1340px;padding:28px;margin:auto}h1{font:normal 36px/1.2 Georgia,serif;margin:6px 0 14px}p{max-width:82ch;color:#b8c6c7}header>small{color:#a9b9ba;letter-spacing:.15em;text-transform:uppercase}nav{display:flex;flex-wrap:wrap;gap:8px;margin:24px 0}button,select{font:inherit;color:inherit;background:#1e2c30;border:1px solid #43575b;border-radius:5px;padding:9px 12px;cursor:pointer}button[aria-pressed=true]{background:#c5b287;color:#142024;border-color:#c5b287}button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid #e6c987;outline-offset:3px}.settings{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin:16px 0}.stage{position:relative;aspect-ratio:1.6;background:#071013;overflow:hidden;border:1px solid #43575b}.stage img{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.stage .after{clip-path:inset(0 0 0 50%)}.line{position:absolute;left:50%;top:0;bottom:0;width:2px;background:#e6c987}.tag{position:absolute;top:14px;background:#122126dd;padding:5px 12px;font-size:13px;letter-spacing:.1em}.before-label{left:14px}.after-label{right:14px}input{width:100%;accent-color:#c5b287;margin:16px 0}h2{font:normal 25px Georgia,serif;margin-bottom:0}.links{display:flex;gap:20px;flex-wrap:wrap}a{color:#d0bd95}footer{border-top:1px solid #35494d;margin-top:28px;padding-top:12px;font-size:13px;color:#9aabad}@media(max-width:650px){main{padding:16px}h1{font-size:30px}}
</style>
<main><header><small>Seven Hunters · 5 November 2026</small><h1>Weather, materials, and light</h1><p>Four focused realism passes in the game’s own renderer. Compare the preserved starting scene with the revised materials at the same camera, time and output size.</p></header>
<nav aria-label="Review viewpoints" id="views"></nav>
<div class="settings"><label>Render profile <select id="profile"><option value="desktop">Desktop · 1280 × 800</option><option value="mobile">16-texture profile · 844 × 550</option></select></label><span>Drag the divider to compare.</span></div>
<div class="stage" id="stage"><img id="before" alt="Game scene before the realism pass"><img id="after" class="after" alt="Same game scene after the realism pass"><div class="line" id="line"></div><span class="tag before-label">BEFORE</span><span class="tag after-label">AFTER</span></div>
<label for="divider">Before / after divider</label><input id="divider" type="range" min="0" max="100" value="50">
<h2 id="name"></h2><p id="note"></p><p class="links"><a id="beforeLink" target="_blank" rel="noopener">Open before image</a><a id="afterLink" target="_blank" rel="noopener">Open after image</a></p>
<footer>Native WebGPU captures, deterministic scene seed, stopped simulation and 48 settling frames. These are game renders. The compatibility profile runs on the desktop adapter with a 16-texture limit; it does not measure physical phone performance. Baseline source is preserved under baseline-src/src. No new render passes, geometry or texture maps were added.</footer></main>
<script>
const views=${JSON.stringify(views)};
let selected=views[0][0];
const get=id=>document.getElementById(id);
for(const [id,name]of views){const button=document.createElement('button');button.textContent=name;button.dataset.view=id;button.onclick=()=>{selected=id;draw()};get('views').append(button)}
function draw(){const profile=get('profile').value;const view=views.find(v=>v[0]===selected);for(const tag of ['before','after']){const url=profile+'/'+tag+'-'+selected+'.png';get(tag).src=url;get(tag+'Link').href=url}get('stage').style.aspectRatio=profile==='desktop'?'1.6':String(844/550);get('name').textContent=view[1];get('note').textContent=view[2];for(const button of get('views').children)button.setAttribute('aria-pressed',String(button.dataset.view===selected))}
get('profile').onchange=draw;
get('divider').oninput=()=>{const value=get('divider').value;get('after').style.clipPath='inset(0 0 0 '+value+'%)';get('line').style.left=value+'%'};
draw();
</script></html>` );
console.log( 'Saved', resolve( out, 'index.html' ) );
