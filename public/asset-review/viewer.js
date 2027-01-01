// Isolated WebGL2 art-review viewer. This does not use the game's renderer.
const ZERO=[0,0,0];
export function partOffset(part,explode=0,operation=0){const e=part.explode||ZERO,m=part.motion,a=m?.axis||ZERO;return e.map((v,i)=>v*explode+a[i]*(m?.distance||0)*operation);}
function bounds(part){const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<part.p.length;i++){const a=i%3;min[a]=Math.min(min[a],part.p[i]);max[a]=Math.max(max[a],part.p[i]);}return{min,max};}
export class ReviewViewer {
 constructor(canvas){
  this.canvas=canvas;this.gl=canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});if(!this.gl)throw Error('This review needs WebGL 2.');const gl=this.gl;
  const vs=`#version 300 es
precision highp float;
in vec3 aP;in vec3 aN;in vec2 aUV;in vec3 aB;in vec4 aT;
uniform vec3 center;uniform vec3 offset;uniform float scale;uniform vec2 orbit;uniform float aspect;uniform float zoom;
out vec3 vN;out vec3 vP;out vec2 vUV;out vec3 vB;out vec4 vT;
vec3 rot(vec3 p){float c=cos(orbit.x),s=sin(orbit.x);p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);c=cos(orbit.y);s=sin(orbit.y);return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);}
void main(){vec3 p=rot((aP+offset-center)*scale);p.z-=zoom;vP=p;vN=rot(aN);vT=vec4(rot(aT.xyz),aT.w);vUV=aUV;vB=aB;gl_Position=vec4(p.x*2.6/aspect,p.y*2.6,-1.002*p.z-.02002,-p.z);}`;
  const fs=`#version 300 es
precision highp float;
in vec3 vN;in vec3 vP;in vec2 vUV;in vec3 vB;in vec4 vT;
uniform sampler2D baseMap;uniform sampler2D normalMap;uniform sampler2D mrMap;
uniform int mode;uniform bool warm;uniform bool normalEnabled;uniform bool hasTangent;uniform float opacity;uniform float transmission;uniform float ior;out vec4 outColor;
const float PI=3.14159265;
vec3 linearRGB(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
vec3 displayRGB(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),c));}
vec3 film(vec3 c){return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);}
vec3 fresnel(float d,vec3 f0){return f0+(1.-f0)*pow(1.-clamp(d,0.,1.),5.);}
// Analytic studio cards make smooth metal legible; this is not a captured HDR environment.
vec3 studio(vec3 r,float rough){vec3 env=mix(vec3(.17,.20,.22),vec3(.75,.79,.82),smoothstep(-.7,.8,r.y));float width=mix(110.,2.,rough*rough);float card=pow(max(dot(r,normalize(vec3(-.55,.3,.9))),0.),width);float strip=pow(max(dot(r,normalize(vec3(.9,.1,.45))),0.),width*.65);float top=pow(max(dot(r,normalize(vec3(-.2,1.,-.1))),0.),width*.5);env+=vec3(1.9)*card+vec3(.85)*strip+vec3(.8)*top;return warm?env*vec3(1.12,.96,.76):env;}
vec3 lightBRDF(vec3 n,vec3 v,vec3 l,vec3 radiance,vec3 base,float metal,float rough,vec3 f0){float nl=max(dot(n,l),0.),nv=max(dot(n,v),.001);vec3 h=normalize(v+l);float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);float a=rough*rough,a2=a*a;float denom=nh*nh*(a2-1.)+1.;float D=a2/max(PI*denom*denom,.00001);float k=(rough+1.)*(rough+1.)/8.;float G=(nl/(nl*(1.-k)+k))*(nv/(nv*(1.-k)+k));vec3 F=fresnel(vh,f0),spec=D*G*F/max(4.*nl*nv,.001);return ((1.-F)*(1.-metal)*base/PI+spec)*radiance*nl;}
void main(){
 vec3 n=normalize(vN);n*=gl_FrontFacing?1.:-1.;vec3 bc=linearRGB(texture(baseMap,vUV).rgb);vec3 mr=texture(mrMap,vUV).rgb;
 if(normalEnabled){vec3 t,b;if(hasTangent){t=normalize(vT.xyz-n*dot(n,vT.xyz));b=cross(n,t)*vT.w;}
 else{vec3 q1=dFdx(vP),q2=dFdy(vP);vec2 s1=dFdx(vUV),s2=dFdy(vUV);float det=s1.x*s2.y-s1.y*s2.x;t=(q1*s2.y-q2*s1.y)*(det<0.?-1.:1.);t-=n*dot(n,t);if(dot(t,t)<1e-15)t=cross(n,abs(n.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.));t=normalize(t);b=cross(n,t)*(det<0.?-1.:1.);}
 vec3 nt=texture(normalMap,vUV).xyz*2.-1.;n=normalize(t*nt.x+b*nt.y+n*nt.z);}
 vec3 col;float alpha=1.;
 if(mode==2){vec2 g=floor(vUV*16.);col=mix(vec3(.16,.23,.26),vec3(.8,.76,.57),mod(g.x+g.y,2.));}
 else if(mode==3)col=n*.5+.5;else if(mode==4)col=vec3(mr.g);else if(mode==5)col=vec3(mr.b);else if(mode==6)col=vec3(mr.r);
 else{float rough=clamp(mr.g,.045,1.),metal=clamp(mr.b,0.,1.);vec3 v=normalize(-vP);float dielectric=pow((ior-1.)/(ior+1.),2.);vec3 f0=mix(vec3(dielectric),bc,metal);vec3 key=warm?vec3(3.1,1.9,.95):vec3(2.7);col=lightBRDF(n,v,normalize(vec3(-.55,.75,.9)),key,bc,metal,rough,f0);col+=lightBRDF(n,v,normalize(vec3(.8,.25,.5)),vec3(1.2),bc,metal,rough,f0);col+=lightBRDF(n,v,normalize(vec3(.2,.8,-.6)),vec3(1.7),bc,metal,rough,f0);vec3 F=fresnel(max(dot(n,v),0.),f0);col+=bc*(1.-metal)*(1.-F)*mix(.2,.42,max(n.y,0.))*mr.r;col+=studio(reflect(-v,n),rough)*mix(f0,F,.65)*(1.-rough*.4)*mix(.8,1.,mr.r);
 if(transmission>0.){float edge=pow(1.-max(dot(n,v),0.),4.);col=mix(bc*.2+studio(reflect(-v,n),rough)*(.18+edge),col,1.-transmission*.65);alpha=clamp(opacity+edge*.48,.04,.86);}else alpha=opacity;col=displayRGB(film(col));}
 if(mode==1){vec3 d=fwidth(vB);vec3 a=smoothstep(vec3(0.),d*1.25,vB);float edge=min(min(a.x,a.y),a.z);col=mix(vec3(.06,.13,.14),col,edge);alpha=1.;}outColor=vec4(col,alpha);
}`;
  const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};this.program=gl.createProgram();gl.attachShader(this.program,compile(gl.VERTEX_SHADER,vs));gl.attachShader(this.program,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(this.program);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(this.program));
  this.uniform={};for(const key of ['center','offset','scale','orbit','aspect','zoom','mode','warm','normalEnabled','hasTangent','opacity','transmission','ior','baseMap','normalMap','mrMap'])this.uniform[key]=gl.getUniformLocation(this.program,key);
  Object.assign(this,{parts:[],textures:{},center:ZERO,scale:1,yaw:-.35,pitch:.22,zoom:2.8,mode:0,warm:false,normalEnabled:true,spin:false,explode:0,operation:0,focus:'all',selectedPart:0});
  let drag=null;canvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);this.spin=false;});canvas.addEventListener('pointermove',e=>{if(!drag)return;this.yaw+=(e.clientX-drag[0])*.008;this.pitch=Math.max(-1.5,Math.min(1.5,this.pitch+(e.clientY-drag[1])*.008));drag=[e.clientX,e.clientY];});canvas.addEventListener('pointerup',()=>drag=null);canvas.addEventListener('pointercancel',()=>drag=null);
  canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoom=Math.max(1.4,Math.min(8,this.zoom+e.deltaY*.002));},{passive:false});canvas.addEventListener('keydown',e=>{if(e.key.startsWith('Arrow')){e.preventDefault();if(e.key==='ArrowLeft')this.yaw-=.12;if(e.key==='ArrowRight')this.yaw+=.12;if(e.key==='ArrowUp')this.pitch-=.12;if(e.key==='ArrowDown')this.pitch+=.12;}});
  let previous=0;const frame=t=>{if(this.spin)this.yaw+=Math.min(.05,(t-previous)/1000)*.2;previous=t;this.draw();requestAnimationFrame(frame);};requestAnimationFrame(frame);
 }
 async texture(url){if(this.textures[url])return this.textures[url];const pending=(async()=>{const gl=this.gl,img=new Image();img.src=url;await img.decode();const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);return t;})();this.textures[url]=pending;try{return await pending}catch(e){delete this.textures[url];throw e;}}
 dispose(parts){for(const p of parts){this.gl.deleteVertexArray(p.vao);for(const b of p.buffers)this.gl.deleteBuffer(b);}}
 clear(){this.generation=(this.generation||0)+1;this.dispose(this.parts);this.parts=[];this.data=null;}
 async setModel(data){
  const gl=this.gl,generation=this.generation=(this.generation||0)+1,next=[];
  try{for(const[index,p]of data.parts.entries()){
   const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buffers=[];const bary=new Float32Array(p.p.length);for(let i=0;i<bary.length;i+=9){bary[i]=1;bary[i+4]=1;bary[i+8]=1;}
   const hasTangent=!!p.t&&p.t.length===p.p.length/3*4&&p.t.every(Number.isFinite);
   for(const[name,array,n]of [['aP',p.p,3],['aN',p.n,3],['aUV',p.uv,2],['aB',bary,3],['aT',hasTangent?p.t:null,4]]){const at=gl.getAttribLocation(this.program,name);if(!array){gl.disableVertexAttribArray(at);gl.vertexAttrib4f(at,1,0,0,1);continue;}const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(array),gl.STATIC_DRAW);gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,n,gl.FLOAT,false,0,0);}
   const glass=p.material.includes('glass');const part={vao,buffers,maps:null,count:p.p.length/3,material:p.material,index,data:p,bounds:bounds(p),hasTangent,opacity:p.alpha??(glass ? .16 : 1),transmission:p.transmission??(glass ? .85 : 0),ior:p.ior??1.5};next.push(part);
   part.maps=await Promise.all(['basecolor','normal','metalrough'].map(s=>this.texture(`assets/${p.material}-${s}.png`)));if(generation!==this.generation){this.dispose(next);return false;}
  }
  this.dispose(this.parts);this.parts=next;this.data=data;this.focus='all';this.selectedPart=0;this.explode=0;this.operation=0;this.updateFrame();this.defaultPitch=(this.max[1]-this.min[1])<Math.max(this.max[0]-this.min[0],this.max[2]-this.min[2])*.3?1.:.22;this.resetView();this.canvas.dataset.tangentParts=String(next.filter(p=>p.hasTangent).length);this.canvas.dataset.partCount=String(next.length);return true;
  }catch(e){this.dispose(next);throw e;}
 }
 resetView(){this.yaw=-.35;this.pitch=this.defaultPitch||.22;this.zoom=2.8;this.spin=false;}
 visible(part){return this.focus==='all'||(this.focus==='part'?part.index===this.selectedPart:part.data.group===this.focus);}
 updateFrame(){
  const parts=this.parts.filter(p=>this.visible(p));if(!parts.length)return;const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const p of parts){const offset=partOffset(p.data,this.explode,this.operation);for(let a=0;a<3;a++){min[a]=Math.min(min[a],p.bounds.min[a]+offset[a]);max[a]=Math.max(max[a],p.bounds.max[a]+offset[a]);}}
  this.min=min;this.max=max;this.center=min.map((v,i)=>(v+max[i])/2);
  const aspect=Math.max(.2,this.canvas.clientWidth/Math.max(1,this.canvas.clientHeight)),rmin=[Infinity,Infinity],rmax=[-Infinity,-Infinity];
  for(let corner=0;corner<8;corner++){const x=(corner&1?max[0]:min[0])-this.center[0],y=(corner&2?max[1]:min[1])-this.center[1],z=(corner&4?max[2]:min[2])-this.center[2],rx=Math.cos(this.yaw)*x+Math.sin(this.yaw)*z,rz=-Math.sin(this.yaw)*x+Math.cos(this.yaw)*z,ry=Math.cos(this.pitch)*y-Math.sin(this.pitch)*rz;for(const[a,value]of[[0,rx],[1,ry]]){rmin[a]=Math.min(rmin[a],value);rmax[a]=Math.max(rmax[a],value);}}
  this.scale=1.65/Math.max(.001,(rmax[0]-rmin[0])/aspect,rmax[1]-rmin[1]);
 }
 draw(){
  const gl=this.gl,c=this.canvas,dpr=Math.min(2,devicePixelRatio||1),w=Math.max(1,Math.round(c.clientWidth*dpr)),h=Math.max(1,Math.round(c.clientHeight*dpr));if(c.width!==w||c.height!==h){c.width=w;c.height=h;}gl.viewport(0,0,w,h);gl.clearColor(...(this.warm?[.25,.23,.20,1]:[.25,.29,.31,1]));gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(this.program);if(!this.parts.length)return;this.updateFrame();
  const u=this.uniform;gl.uniform3fv(u.center,this.center);gl.uniform1f(u.scale,this.scale);gl.uniform2f(u.orbit,this.yaw,this.pitch);gl.uniform1f(u.aspect,w/h);gl.uniform1f(u.zoom,this.zoom);gl.uniform1i(u.mode,this.mode);gl.uniform1i(u.warm,this.warm);gl.uniform1i(u.normalEnabled,this.normalEnabled);
  const visible=this.parts.filter(p=>this.visible(p));const transparent=p=>this.mode===0&&(p.opacity<1||p.transmission>0);const depth=p=>{const o=partOffset(p.data,this.explode,this.operation),b=p.bounds,xyz=b.min.map((v,i)=>(v+b.max[i])/2+o[i]-this.center[i]);return(-Math.sin(this.yaw)*xyz[0]+Math.cos(this.yaw)*xyz[2])*Math.cos(this.pitch)+xyz[1]*Math.sin(this.pitch);};const order=[...visible.filter(p=>!transparent(p)),...visible.filter(transparent).sort((a,b)=>depth(a)-depth(b))];
  for(const p of order){const blend=transparent(p);if(blend){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);}else gl.disable(gl.BLEND);gl.depthMask(!blend);gl.uniform3fv(u.offset,partOffset(p.data,this.explode,this.operation));gl.uniform1i(u.hasTangent,p.hasTangent);gl.uniform1f(u.opacity,p.opacity);gl.uniform1f(u.transmission,p.transmission);gl.uniform1f(u.ior,p.ior);gl.bindVertexArray(p.vao);p.maps.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);});gl.uniform1i(u.baseMap,0);gl.uniform1i(u.normalMap,1);gl.uniform1i(u.mrMap,2);gl.drawArrays(gl.TRIANGLES,0,p.count);}
  gl.depthMask(true);gl.disable(gl.BLEND);c.dataset.visibleParts=String(visible.length);
 }
}
