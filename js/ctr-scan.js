/* Offline detection of terminal pairs and brackets. Pixel coordinates refer to
   an upright sheet. Detections are draft suggestions, never reviewed circuits. */
(()=>{
'use strict';
const med=a=>a.length?a.slice().sort((a,b)=>a-b)[a.length>>1]:0;
const between=(x,a,b)=>x>=a&&x<=b;
function threshold({data,width:w,height:h},contrast){
 const n=w*h,s=w+1,grey=new Uint8Array(n),ink=new Uint8Array(n),sat=new Uint32Array(s*(h+1));
 for(let y=0,k=0;y<h;y++){
  let t=0;
  for(let x=0;x<w;x++,k++){
   const v=grey[k]=(data[k*4]+2*data[k*4+1]+data[k*4+2])>>2;
   t+=v;sat[(y+1)*s+x+1]=t+sat[y*s+x+1]
  }
 }
 for(let y=0,k=0;y<h;y++){
  const y0=Math.max(0,y-12),y1=Math.min(h,y+13),a=y0*s,b=y1*s;
  for(let x=0;x<w;x++,k++){
   const l=Math.max(0,x-12),r=Math.min(x+13,w);
   const avg=(sat[b+r]-sat[b+l]-sat[a+r]+sat[a+l])/((r-l)*(y1-y0));
   ink[k]=grey[k]<avg-contrast||grey[k]<75?1:0
  }
 }
 return {ink,w,h}
}
function rotate(src,angle){
 if(!angle)return src;
 const {w,h,ink}=src,a=new Uint8Array(ink.length);
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
  a[angle===90?x*h+h-y-1:angle===180?ink.length-1-k:(w-x-1)*h+y]=ink[k]
 }
 return {w:angle===180?w:h,h:angle===180?h:w,ink:a}
}
// Enclosed white spaces inside the hollow rings. Pairing filters out text.
function rings({ink,w,h}){
 const flags=ink.slice(),queue=new Int32Array(w*h),result=[];
 for(let start=0;start<flags.length;start++){
  if(flags[start])continue;
  let n=1,lo=w,hi=0,top=h,bot=0;
  flags[start]=1;queue[0]=start;
  for(let j=0;j<n;j++){
   const i=queue[j],x=i%w,y=Math.floor(i/w);
   lo=Math.min(lo,x);hi=Math.max(hi,x);top=Math.min(top,y);bot=Math.max(bot,y);
   if(x&& !flags[i-1]){flags[i-1]=1;queue[n++]=i-1}
   if(x<w-1&&!flags[i+1]){flags[i+1]=1;queue[n++]=i+1}
   if(y&&!flags[i-w]){flags[i-w]=1;queue[n++]=i-w}
   if(y<h-1&&!flags[i+w]){flags[i+w]=1;queue[n++]=i+w}
  }
  const dx=hi-lo+1,dy=bot-top+1;
  if(n>=7&&between(dx,3,23)&&between(dy,3,23)&&between(dx/dy,.59,1.65)&&n>dx*dy*.48)
   result.push({x:(hi+lo)/2,y:(top+bot)/2,d:(dx+dy)/2})
 }
 return result
}
function isInk(a,x,y,rx=0,ry=0){
 x=Math.round(x);y=Math.round(y);
 for(let j=Math.max(0,y-ry);j<=Math.min(a.h-1,y+ry);j++)
  for(let i=Math.max(0,x-rx);i<=Math.min(a.w-1,x+rx);i++)if(a.ink[j*a.w+i])return true;
 return false
}
function density(a,x,y,dx,dy,rx,ry){
 const n=Math.max(1,Math.round(Math.hypot(dx,dy))),step=1/n;let sum=0;
 for(let i=0;i<=n;i++)if(isInk(a,x+dx*i*step,y+dy*i*step,rx,ry))sum++;
 return sum/(n+1)
}
function detect(a,pts){
 const pairs=[],cols=new Map();
 for(const p of pts){
  const k=Math.floor(p.x/6);if(!cols.has(k))cols.set(k,[]);
  cols.get(k).push(p)
 }
 for(const p of pts){
  const k=Math.floor(p.x/6);
  for(let c=k-1;c<=k+1;c++)for(const q of cols.get(c)||[]){
   const dy=q.y-p.y,dx=q.x-p.x,d=(p.d+q.d)/2;
   if(!between(dy,23,160)||!between(dy/d,4,19)||Math.abs(dx)>Math.max(4,dy*.08)||!between(p.d/q.d,.55,1.85))continue;
   const x=(p.x+q.x)/2,y=(p.y+q.y)/2;
   const straight=density(a,p.x+dx*.12,p.y+dy*.12,dx*.76,dy*.76,2,0);
   if(straight<.7&&density(a,x,y-.36*dy,0,dy*.72,Math.ceil(.32*dy),0)<.8)continue;
   pairs.push({x,y,dy,d,straight:straight>=.78});
   if(pairs.length>12000)return []
  }
 }
 const rows=[];
 for(const p of pairs.sort((a,b)=>a.y-b.y)){
  let r=rows.findLast(v=>p.y-v.y<Math.max(8,p.dy*.2)&&Math.abs(v.dy-p.dy)<v.dy*.15);
  if(!r){r={y:p.y,dy:p.dy,pts:[]};rows.push(r)}
  r.pts.push(p);r.y+=(p.y-r.y)/r.pts.length
 }
 const out=[];
 for(const group of rows){
  if(group.pts.length<4)continue;
  const dy=med(group.pts.map(p=>p.dy)),points=[];
  for(const p of group.pts.sort((u,v)=>u.x-v.x)){
   if(points.length&&p.x-points.at(-1).x<dy*.24)continue;
   points.push(p)
  }
  let best=null;
  // Fit a repeated pitch. Only bridge short internal gaps when both flanking
  // rings and a conductor stroke are present in that position.
  for(let j=1;j<points.length;j++){
   const step=points[j].x-points[j-1].x;
   if(!between(step/dy,.33,2.9))continue;
   const run=[points[j-1],points[j]];
   for(let k=j+1;k<points.length;k++){
    const prev=run.at(-1),delta=points[k].x-prev.x;
    const pitch=(prev.x-run[0].x)/(run.length-1);
    if(delta<pitch*.76)continue;
    if(delta>pitch*2.21)break;
    if(between(delta/pitch,1.82,2.18)){
     const x=(prev.x+points[k].x)/2,y=(prev.y+points[k].y)/2;
     if(density(a,x,y-.37*dy,0,.74*dy,2,0)<.78)break;
     run.push({x,y,dy,straight:true,inferred:true})
    }else if(delta>pitch*1.21)break;
    run.push(points[k])
   }
   if(!best||run.length>best.length)best=run
  }
  if(!best||best.length<4||best.length>256||best.filter(p=>p.straight).length<Math.ceil(best.length*.15)&&best.length<8)continue;
  // Restore broken ring detections only where a real stroke is present on
  // the measured pitch. Stop at a blank position or a page border.
  const step=(best.at(-1).x-best[0].x)/(best.length-1);
  for(const dir of [-1,1]){
   while(best.length<256){
    const anchor=dir===1?best.at(-1):best[0],x=anchor.x+step*dir,y=anchor.y;
    if(x<step/2||x>a.w-step/2)break;
    let next=points.find(t=>Math.abs(t.x-x)<step*.22&&Math.abs(t.y-y)<dy*.1);
    if(!next){
     let bestX=x,score=0;
     for(let b=-Math.ceil(step*.13);b<=step*.13;b++){
      const f=density(a,x+b,y-dy*.38,0,dy*.76,1,0);
      if(f>score){score=f;bestX=x+b}
     }
     const heads=[-1,1].every(v=>isInk(a,bestX,y+v*dy*.5,5,5));
     if(!heads)break;
     if(score<.81){
      if(density(a,x,y-dy*.38,0,dy*.76,Math.floor(dy*.31),0)<.94)break;
      bestX=x
     }
     next={x:bestX,y,dy,straight:score>=.81,inferred:true}
    }
    if(dir===1)best.push(next);else best.unshift(next)
   }
  }

  const x=best[0].x,y=med(best.map(p=>p.y)),pitch=(best.at(-1).x-x)/(best.length-1);
  out.push({x,y,pitch,dy,pts:best})
 }
 // Suppress false matches between two separate terminal lines.
 const pick=[];
 for(const row of out.sort((a,b)=>b.pts.length-a.pts.length)){
  if(!pick.some(p=>Math.abs(p.y-row.y)<Math.max(p.dy,row.dy)*.9))pick.push(row)
 }
 return pick.sort((a,b)=>a.y-b.y)
}
function analyse(im,angle=null){
 // Compare a light and a dark threshold. Select one complete page result.
 const first=readAt(im,angle,23);
 if(first.rows.length>=2&&first.rows.every(r=>r.pts.length>=28&&!r.pts.some(t=>t.inferred)))return first;
 const second=readAt(im,angle,54);
 return second.score>first.score?second:first
}
function readAt(im,angle,contrast){
 const raw=threshold(im,contrast),pts=rings(raw);
 if(pts.length>18000)return {score:0,angle:0,rows:[],a:raw};
 const run=deg=>{
  const a=rotate(raw,deg),dots=pts.map(p=>deg===90?{x:raw.h-1-p.y,y:p.x,d:p.d}:deg===270?{x:p.y,y:raw.w-1-p.x,d:p.d}:deg===180?{x:raw.w-1-p.x,y:raw.h-1-p.y,d:p.d}:p);
  const rows=detect(a,dots);
  return {a,angle:deg,rows,score:rows.reduce((n,r)=>n+r.pts.length,0)}
 };
 if(angle!=null)return run(angle);
 let result=[run(0),run(90)].sort((a,b)=>b.score-a.score)[0];
 // The printed terminal numbers normally sit to the right of the strokes.
 let vote=0;
 for(const r of result.rows)for(const p of r.pts)if(p.straight){
  for(let dir of [-1,1])for(let i=18;i<=74;i+=4)for(let j=-20;j<=20;j+=5)
   vote+=dir*Number(isInk(result.a,p.x+dir*r.pitch*i/100,p.y+r.dy*j/100))
 }
 if(vote<0)result=run(result.angle+180);
 return result
}
function spans(a,row,sign){
 const {pts,pitch,dy}=row,links=[];
 // Track contiguous horizontal strokes outside the terminal heads.
 for(let h=4;h<dy*.66;h++){
  let first=-1;
  for(let i=0;i<pts.length;i++){
   const p=pts[i],q=pts[i+1],y=p.y+sign*(dy/2+h);
   const crosses=q&&density(a,p.x+2,y,q.x-p.x-4,q.y-p.y,0,1)>.86;
   if(crosses){if(first<0)first=i;continue}
   if(first<0)continue;
   const v=pts[first],z=v.y+sign*(dy/2+h);
   const leg=Math.min(h,Math.max(4,dy*.09));
   if(density(a,v.x,z,0,-sign*leg,2,0)>.65&&density(a,p.x,y,0,-sign*leg,2,0)>.65&&
     !links.some(l=>l.start===first&&l.end===i))
    links.push({start:first,end:i,side:sign<0?'UPPER':'LOWER',x1:v.x,x2:p.x,y:(z+y)/2,label:''});
   first=-1
  }
 }
 return links
}
window.CTRScan={analyse,spans};
})();

