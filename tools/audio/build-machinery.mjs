// node tools/audio/build-machinery.mjs [ffmpeg executable]
// Sources: run tools/audio/dl.mjs from tools/audio, with the IDs below.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { writeWav } from './lib.mjs';
const ffmpeg = process.argv[2] || 'ffmpeg';
const sources = [ ['698991','machine_gears',8,12,.7], ['854140','machine_wind',5,5,.85] ];
for ( const [id,name,start,duration,rate] of sources ) {
 const meta = JSON.parse(readFileSync(`tools/audio/raw/${id}.json`));
 if (!meta.license.includes('/publicdomain/zero/1.0/')) throw Error('CC0 source required');
 // Slow the small mechanism down, remove mic rumble/hiss, overlap the wrap,
 // and normalize both layers consistently. All output remains mono for HRTF.
 const raw = execFileSync(ffmpeg,['-v','error','-ss',String(start),'-t',String(duration*rate),'-i',`tools/audio/raw/${id}.ogg`,'-af',`aresample=44100,asetrate=44100*${rate},aresample=48000,highpass=f=70,lowpass=f=3500`,'-ac','1','-f','f32le','-'],{maxBuffer:16e6});
 const samples = new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 const overlap=14400, loop=new Float32Array(samples.length-overlap);
 for(let i=0;i<loop.length;i++) loop[i]=i<overlap ? samples[loop.length+i]*Math.cos(i/overlap*Math.PI/2)+samples[i]*Math.sin(i/overlap*Math.PI/2) : samples[i];
 if(loop.length<48000)throw Error('Empty/short machinery excerpt');
 const work=`tools/audio/raw/${name}-loop.wav`;writeWav(work,[loop]);
 execFileSync(ffmpeg,['-y','-v','error','-i',work,'-af','loudnorm=I=-23:TP=-3:LRA=7','-ac','1','-ar','48000','-c:a','libopus','-b:a','80k',`public/audio/${name}.ogg`]);
}
writeFileSync('public/audio/machinery-sources.json',JSON.stringify(sources.map(([id,name,start,duration,rate])=>({...JSON.parse(readFileSync(`tools/audio/raw/${id}.json`)),asset:`${name}.ogg`,excerptStart:start,duration,rate,processing:'mono; 70–3500 Hz; 300 ms loop crossfade; -23 LUFS / -3 dBTP'})),null,2)+'\n');
