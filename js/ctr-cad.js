/* Read flat ASCII DXF model space locally. No scripts, fonts or external references are loaded. */
(()=>{
'use strict';
const num=(e,k,d=0)=>{
 const val=Number(e.get(k)?.[0]??d);
 if(!Number.isFinite(val)||Math.abs(val)>1e12)throw Error('Check the DXF coordinates.');
 return val
};
const str=(e,k)=>e.get(k)?.[0]||'';
function parse(bytes){
 const head=new TextDecoder().decode(bytes.subarray(0,32));
 if(/^AC10|^AutoCAD Binary|[\0]/.test(head))throw Error('Export the drawing as ASCII DXF or PDF first.');
 if(bytes.length>24*1024*1024)throw Error('Export one DXF drawing at a time, up to 24 MB.');
 const raw=new TextDecoder().decode(bytes).replace(/^\uFEFF/,'').trim().split(/\r\n|\n|\r/);
 if(raw.length>2400000)throw Error('Export a smaller selection as DXF.');
 const blocks=new Map(),entities=[],hidden=new Set();
 let section='',block=null;
 for(let i=0;i+1<raw.length;){
  if(raw[i].trim()!=='0'){i+=2;continue}
  const type=raw[i+1].trim().toUpperCase(),e=new Map();e.type=type;i+=2;
  for(;i+1<raw.length&&raw[i].trim()!=='0';i+=2){
   const k=+raw[i];if(!e.has(k))e.set(k,[]);e.get(k).push(raw[i+1].trim())
  }
  if(type==='SECTION'){section=str(e,2).toUpperCase();continue}
  if(type==='ENDSEC'){section='';block=null;continue}
  if(section==='TABLES'&&type==='LAYER'&&(num(e,62)<0||num(e,70)&1))hidden.add(str(e,2));
  if(section==='BLOCKS'){
   if(type==='BLOCK'){block={base:[num(e,10),num(e,20)],items:[]};blocks.set(str(e,2).toUpperCase(),block)}
   else if(type==='ENDBLK')block=null;
   else if(block)block.items.push(e)
  }else if(section==='ENTITIES'&&!num(e,67))entities.push(e)
 }
 if(!entities.length)throw Error('No DXF model space drawing. Export the CTR sheet as ASCII DXF or PDF.');
 return {blocks,entities,hidden}
}
function read(bytes){
 const {blocks,entities,hidden}=parse(bytes);
 const circles=[],lines=[],texts=[],skipped=new Set();
 let visits=0;
 const line=(a,b)=>{
  if(lines.length>=180000)throw Error('Too many DXF lines. Export a single rack.');
  lines.push([a,b])
 };
 function draw(items,project,depth){
  if(depth>10)throw Error('Too many nested DXF blocks.');
  let last,start,closed;
  for(const e of items){
   if(++visits>150000)throw Error('DXF too complex. Select just the drawing or use PDF.');
   if(num(e,60)||hidden.has(str(e,8)))continue;
   const x=num(e,10),y=num(e,20),p=project(x,y),q=project(num(e,11),num(e,21));
   const dir=num(e,50)*Math.PI/180,c=Math.cos(dir),s=Math.sin(dir);
   switch(e.type){
    case 'LINE':line(p,q);break;
    case 'CIRCLE':{
     const r=num(e,40),z=project(x+r,y);
     if(r>0)circles.push([p,Math.hypot(z[0]-p[0],z[1]-p[1])]);break
    }
    case 'ARC':{
     const r=num(e,40),angle=((num(e,51)-num(e,50))%360+360)%360*Math.PI/180;
     let prev=project(x+r*c,y+r*s);
     for(let i=1;i<=24;i++){
      const a=dir+i*angle/24,t=project(x+r*Math.cos(a),y+r*Math.sin(a));line(prev,t);prev=t
     }
     break
    }
    case 'POLYLINE':last=start=null;closed=num(e,70)&1;break;
    case 'VERTEX':if(last)line(last,p);else start=p;last=p;break;
    case 'SEQEND':if(last&&closed)line(last,start);last=start=null;break;
    case 'LWPOLYLINE':{
     const xs=e.get(10)||[],ys=e.get(20)||[];let first,prev;
     if(e.get(42)?.some(v=>Number(v)))skipped.add('curved polylines');
     for(let i=0;i<Math.min(xs.length,ys.length);i++){
      const a=project(+xs[i],+ys[i]);
      if(prev)line(prev,a);else first=a;
      prev=a
     }
     if(prev&&(num(e,70)&1))line(prev,first);break
    }
    case 'INSERT':{
     const block=blocks.get(str(e,2).toUpperCase());
     if(!block){skipped.add('external blocks');break}
     const sx=num(e,41,1),sy=num(e,42,1),[bx,by]=block.base;
     const cols=num(e,70,1),rows=num(e,71,1);
     if(rows*cols>2000||rows>2000||cols>2000||cols<1||rows<1)throw Error('Export a smaller DXF array.');
     if(!block.items.length)break;
     for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const dx=j*num(e,44),dy=i*num(e,45);
      draw(block.items,(a,b)=>{
       const u=(a-bx)*sx+dx,v=(b-by)*sy+dy;
       return project(x+u*c-v*s,y+u*s+v*c)
      },depth+1)
     }
     break
    }
    case 'TEXT':case 'MTEXT':case 'ATTRIB':{
     if(e.type==='ATTRIB'&&num(e,70)&1)break;
     const label=((e.get(3)||[]).join('')+str(e,1)).replace(/\\P/g,' ').replace(/\\[A-Za-z][^;]*;|[{}]/g,'').trim().slice(0,130);
     if(!label)break;
     const mt=e.type==='MTEXT',h=num(e,40,1);
     const pos=!mt&&e.has(11)&&(num(e,72)||num(e,73))?q:p;
     const hor=mt?(num(e,71,1)-1)%3:num(e,72),ver=mt?Math.floor((num(e,71,1)-1)/3):num(e,73)===2?1:num(e,73)===3?0:2;
     const v=project(x+c*h,y+s*h),u=project(x-s*h,y+c*h);
     const size=Math.hypot(v[0]-p[0],v[1]-p[1]);
     if(!size)break;
     const angle=Math.atan2(v[1]-p[1],v[0]-p[0]),off=(hor===1?0:hor===2?-.5:.5)*.68*label.length;
     const center=pos.map((k,i)=>k+(v[i]-p[i])*off+(u[i]-p[i])*(ver-1)*.5);
     texts.push({center,size,angle,label});break
    }
    case 'ATTDEF':case 'POINT':case 'HATCH':case 'SOLID':case 'DIMENSION':break;
    default:skipped.add(e.type.slice(0,30))
   }
  }
 }
 draw(entities,(x,y)=>[x,y],0);
 if(!circles.length&&!lines.length)throw Error('No supported DXF lines or circles. Try a PDF export.');
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 function include([x,y],pad=0){
  if(!Number.isFinite(x+y+pad))throw Error('Invalid DXF point.');
  x0=Math.min(x0,x-pad);x1=Math.max(x1,x+pad);y0=Math.min(y0,y-pad);y1=Math.max(y1,y+pad)
 }
 for(const [a,b] of lines){include(a);include(b)}
 for(const [p,r] of circles)include(p,r);
 for(const t of texts)include(t.center,t.size);
 const radius=circles.map(t=>t[1]).sort((a,b)=>a-b)[circles.length>>1];
 const scale=Math.min(2170/Math.max(x1-x0,y1-y0),radius?5.4/radius:Infinity);
 if(!Number.isFinite(scale)||scale<=0)throw Error('Invalid DXF extents.');
 const canvas=document.createElement('canvas');
 canvas.width=Math.ceil((x1-x0)*scale)+190;canvas.height=Math.ceil((y1-y0)*scale)+190;
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),point=([x,y])=>[95+(x-x0)*scale,95+(y1-y)*scale];
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.lineWidth=1.65;ctx.strokeStyle='#111';
 for(const [a,b] of lines){ctx.beginPath();ctx.moveTo(...point(a));ctx.lineTo(...point(b));ctx.stroke()}
 for(const [a,r] of circles){ctx.beginPath();ctx.arc(...point(a),r*scale,0,2*Math.PI);ctx.fill();ctx.stroke()}
 ctx.fillStyle='#111';ctx.textAlign='center';ctx.textBaseline='middle';
 const words=[];
 for(const t of texts){
  const [x,y]=point(t.center),h=t.size*scale;
  if(h<1||h>400)continue;
  ctx.save();ctx.translate(x,y);ctx.rotate(-t.angle);ctx.font=h+'px sans-serif';
  const w=ctx.measureText(t.label).width;
  ctx.fillText(t.label,0,0);ctx.restore();words.push({x,y,w,h,s:t.label,angle:t.angle})
 }
 return {canvas,warnings:skipped.size?['Check unsupported DXF details · '+[...skipped].slice(0,5).join(', ')]:[],
  words:deg=>words.filter(t=>Math.abs(Math.sin(t.angle-deg*Math.PI/180))<.2).map(t=>{
   const {x,y}=t,w=canvas.width,h=canvas.height;
   const [a,b]=deg===90?[h-y,x]:deg===180?[w-x,h-y]:deg===270?[y,w-x]:[x,y];
   return {...t,x:a,y:b}
  })}
}
window.CTRCad=Object.freeze({read})
})();
