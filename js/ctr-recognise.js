/* PDF and OCR stay in this browser. Only the reviewed model goes to the draft. */
(()=>{
'use strict';
const catalog={
 'd0bd442f623afb6dc9b2ec392cdce18ef7b7e1a138f12401810389f5db565ad0':'rack',
 'cb93fb32f72de610a4442159462e551afce53de58c70a4dd3082b6ecd0e60b41':'box'
};
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const id=()=>crypto.randomUUID();
const candidate=(obj,kind,src,extra={})=>({obj,kind,src,include:true,...extra});
async function exact(hash,allow){
 if(!catalog[hash])return null;
 if(!allow)throw Error('This PDF belongs to BELD. Open Belkheda to import it.');
 if(typeof location!=='undefined'&&!['127.0.0.1','localhost','[::1]'].includes(location.hostname))return null;
 const res=await fetch('BELD/drawing.json',{cache:'no-store'});
 if(!res.ok)throw Error('Keep the BELD folder beside station.html.');
 const raw=await res.text();
 if(await digest(new TextEncoder().encode(raw))!=='b7d0de7672ab1432773f99320d0d8f98397861eaee29cbef1645ec0ceba47b40')throw Error('Check the BELD source data in this release.');
 const d=CTRSHEETS.fromBeld(JSON.parse(raw)),kind=catalog[hash];
 return CTRSHEETS.objects(d).filter(e=>!!e.end===(kind==='box')).map(({obj})=>{
  const pages=Object.keys(obj.sourceSheets);
  return candidate(obj,kind,'BELD · '+(kind==='box'?'Location':'CTR')+' p. '+pages.join(', '),{known:true,images:pages.map(p=>'BELD/'+(kind==='box'?'L':'S')+p+'.jpg')})
 })
}
function ocrWords(tsv){
 const words=[];
 for(const line of (tsv||'').split(/\r?\n/)){
  const f=line.split('\t');if(+f[0]!==5||+f[10]<46||!f[11]?.trim())continue;
  const [x,y,w,h]=f.slice(6,10).map(Number);
  words.push({s:f[11].trim(),x:x+w/2,y:y+h/2,w,h})
 }
 return words
}
function pdfWords(text,view,lib){
 const words=[];
 for(const item of text.items){
  if(!item.str?.trim())continue;
  const [a,b,c,d,x,y]=lib.Util.transform(view.transform,item.transform);
  const w=item.width*view.scale,h=Math.hypot(c,d);
  if(Math.abs(b)>Math.abs(a))continue;
  for(const m of item.str.matchAll(/\S+/g)){
   const factor=w/item.str.length;
   words.push({s:m[0],x:x+(m.index+m[0].length/2)*factor,y:y-.4*h,w:m[0].length*factor,h})
  }
 }
 return words
}
function lines(words){
 const result=[];
 for(const p of words.slice().sort((a,b)=>a.y-b.y)){
  if(!/[0-9a-z]/i.test(p.s)||p.s.length>130)continue;
  let l=result.at(-1);
  if(!l||p.y-l.y>Math.max(6,p.h*.63)){l={y:p.y,pts:[]};result.push(l)}
  l.pts.push(p)
 }
 const phrases=[];
 for(const l of result){
  let t;
  for(const p of l.pts.sort((a,b)=>a.x-b.x)){
   const x=p.x-p.w/2;
   if(t&&x-t.r<Math.max(10,p.h*.96)){t.r=p.x+p.w/2;t.text+=' '+p.s;t.x=(t.l+t.r)/2}
   else{t={l:x,r:x+p.w,x:p.x,y:l.y,h:p.h,text:p.s};phrases.push(t)}
  }
 }
 return phrases
}
function convert(scan,words,src,page,kindHint='auto',type='pdf'){
 const {rows,a}=scan;
 const phrases=lines(words),header=[];
 const typical=rows.map(r=>r.dy).sort((a,b)=>a-b)[rows.length>>1]||50;
 for(const p of phrases){
  // Short LOC references inside a wire label are not box titles.
  if(p.x<a.w*.38||p.x>a.w*.62||p.h<typical*.30)continue;
  const suffix=phrases.find(q=>q.l>=p.r&&q.l-p.r<typical&&Math.abs(q.y-p.y)<6&&/^\d+[a-z]?$/i.test(q.text));
  const name=(p.text+(suffix?' '+suffix.text:'')).toUpperCase().replace(/\s*-\s*/g,'-').match(/^(?:LOCATION(?: BOX)?|LOC)[ .:-]*(\d{1,3}[A-Z]?)(?:\s|$)/);
  if(name)header.push({name:'LOC-'+name[1],y:p.y})
 }
 const title=phrases.find(p=>/\b(?:CTR|RACK)[ .:#-]*(?:NO[ .:]*)?K[ -]*\d+/i.test(p.text));
 const rackName=title?.text.match(/K[ -]*\d+\w*/i)?.[0]?.toUpperCase().replace(/[ -]/g,'');
 const origin=type==='pdf'?'PDF p. '+page:type==='cad'?'DXF':'Image';
 const groups=[],sourceName=type==='pdf'?src+' · p. '+page:src;
 let current=null;
 for(const [j,r] of rows.entries()){
  const box=header.filter(p=>p.y<r.y-.55*r.dy).at(-1);
  const kind=kindHint==='auto'?box?'box':'rack':kindHint;
  const owner=kind==='box'?box?.name||'LOC-P'+page:rackName||'Rack p. '+page;
  if(!current||owner!==current.obj.name){
   current=candidate({id:id(),name:owner,rows:[],connections:[],fuseDetails:[],reviewStatus:origin+' · unverified',importPage:page},kind,sourceName);
   groups.push(current)
  }
  const obj=current.obj;
  const tag=words.find(p=>p.x<r.x-r.pitch*.63&&p.x>r.x-r.pitch*3&&Math.abs(p.y-r.y)<r.dy*.25&&/^[A-Za-z]{1,2}$/.test(p.s));
  let label=tag?.s.toUpperCase()||'?'+(obj.rows.length+1);
  if(obj.rows.some(t=>t.label===label))label='?'+(obj.rows.length+1);
  const row={id:id(),label,sourceSheet:origin,terminals:[],reviewNote:'Verify symbols, numbering, labels and connections against the source.'};
  obj.rows.push(row);
  const brackets=[...CTRScan.spans(a,r,-1),...CTRScan.spans(a,r,1)];
  const names=new Map(),numbers=new Set();
  for(const [k,p] of r.pts.entries()){
   const num=words.find(w=>Math.abs(w.y-p.y)<r.dy*.2&&w.x>p.x+r.pitch*.09&&w.x<p.x+r.pitch*.91&&/^\d{1,3}[A-Z]?$/.test(w.s));
   if(num&&!numbers.has(num.s)){numbers.add(num.s);names.set(k,num.s)}
  }
  // Retain recognized numbers only if the entire strip is consistent.
  const ok=names.size===r.pts.length&&new Set([...names.values()].map(n=>n.replace(/^0+(?=\d)/,''))).size===names.size;
  for(const [k,p] of r.pts.entries()){
   const number=ok?names.get(k):String(k+1).padStart(2,'0');
   row.terminals.push({id:id(),number,status:'SPARE',conductorStyle:p.straight?'STRAIGHT':'FUSE',particular:'',lowerParticular:'',locationBox:'',locationTerminal:'',remarks:'',needsReview:true,sourceNumber:names.get(k)||'unread',unverifiedNumber:!ok,inferred:!!p.inferred})
  }
  for(const q of phrases){
   const dy=q.y-r.y,sign=Math.sign(dy);
   if(Math.abs(dy)<r.dy*.55||Math.abs(dy)>r.dy*1.7||q.x<r.x-r.pitch*.65||q.x>r.pts.at(-1).x+r.pitch*.65||
     rows.some(other=>Math.abs(other.y-q.y)<Math.abs(dy))||header.some(h=>h.y===q.y)||/^\d+$/.test(q.text))continue;
   const nearby=brackets.filter(b=>b.side===(sign<0?'UPPER':'LOWER')&&q.x>=b.x1-r.pitch*.35&&q.x<=b.x2+r.pitch*.35&&(q.y-b.y)*sign>=0)
    .sort((m,n)=>Math.abs(m.y-q.y)-Math.abs(n.y-q.y)||m.end-m.start-(n.end-n.start));
   const span=nearby[0];
   if(span)span.label=(span.label+' '+q.text).trim().slice(0,100);
   else{
    const t=row.terminals[Math.round((q.x-r.x)/r.pitch)],field=sign<0?'particular':'lowerParticular';
    if(t&&q.r-q.l<=r.pitch*1.75)t[field]=(t[field]+' '+q.text).trim().slice(0,110)
   }
  }
  for(const b of brackets){
   const core=b.label.match(/\b(?:\d+X)?\d+[CQ]\b/i)?.[0]||'',location=b.label.match(/\bLOC[- ]?\d+[A-Z]?\b/i)?.[0]||'';
   obj.connections.push({id:id(),position:b.side,type:core||location?'CABLE':'BRIDGE',fromTerminalId:row.terminals[b.start].id,toTerminalId:row.terminals[b.end].id,particular:b.label,cableCore:core,connectedLocation:location,remarks:'Review '+origin})
  }
  for(const [i,t] of row.terminals.entries()){
   const labels=[t.particular,t.lowerParticular,...brackets.filter(b=>b.start<=i&&i<=b.end).map(b=>b.label)].filter(Boolean);
   if(labels.some(x=>!/^SP(?:ARE)?$/i.test(x)))t.status='IN USE'
  }
 }
 return groups
}
const url=rel=>new URL(rel,document.baseURI).href;
let library;
function ocrLibrary(){
 if(!library)library=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=url('vendor/ocr/tesseract.min.js');
  script.onload=()=>resolve(window.Tesseract);script.onerror=()=>reject(Error('OCR unavailable'));
  document.head.append(script)
 });
 return library
}
async function newReader(){
 const api=await ocrLibrary();
 const worker=await api.createWorker('eng',1,{workerPath:url('vendor/ocr/worker.min.js'),workerBlobURL:false,
  corePath:url('vendor/ocr/tesseract-core-lstm.js'),langPath:url('vendor/ocr/'),gzip:false,cacheMethod:'none',errorHandler:()=>{}});
 await worker.setParameters({tessedit_pageseg_mode:'11'});
 return worker
}
function pageList(range,total){
 if(!range.trim())return Array.from({length:total},(_,i)=>i+1);
 const set=new Set();
 for(const part of range.split(',')){
  const m=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
  if(!m||+m[1]<1||+(m[2]||m[1])>total||+(m[2]||m[1])<+m[1])throw Error('Check page numbers. This PDF has '+total+' pages.');
  for(let j=+m[1];j<=+(m[2]||m[1]);j++)set.add(j)
 }
 return [...set].sort((a,b)=>a-b)
}

async function imageCanvas(file){
 let img;
 try{
  img=await createImageBitmap(file,{imageOrientation:'from-image'});
  if(!img.width||!img.height||img.width*img.height>54000000)throw Error('size');
  const canvas=document.createElement('canvas');
  const scale=Math.min(2380/Math.max(img.width,img.height),2);
  canvas.width=Math.max(1,Math.round(img.width*scale));
  canvas.height=Math.max(1,Math.round(img.height*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  return canvas
 }catch(e){throw Error(e.message==='size'?'Choose a smaller image (up to 54 MP).':'Cannot open image. Export as JPG, PNG or WebP.')}
 finally{img?.close?.()}
}
function inputType(bytes,file){
 const head=new TextDecoder().decode(bytes.subarray(0,1024));
 if(head.includes('%PDF-'))return 'pdf';
 if((bytes[0]===255&&bytes[1]===216&&bytes[2]===255)||(bytes[0]===137&&head.slice(1,4)==='PNG')||(/^RIFF/.test(head)&&head.slice(8,12)==='WEBP'))return 'image';
 if(/^AC10|^AutoCAD Binary/.test(head)||/\.(dwg|dxf)$/i.test(file.name))return 'cad';
 throw Error('Choose a PDF, JPG, PNG, WebP or ASCII DXF drawing.')
}

async function scanFiles(files,settings,progress,signal){
 let reader,ocrFailed=false;
 const result=[],missed=[],warnings=[],seen=new Set();
 const stop=()=>{if(signal.aborted)throw Error('Cancelled')};
 const cancel=()=>{reader?.terminate();reader=null};

 async function processSheet(canvas,file,pageNo,hash,src,getWords,type){
  let sheet;
  try{
   stop();
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
   let scan=CTRScan.analyse(pixels,settings.angle);
   // Short rows in a cropped photo or single-rack sheet may have very large symbols.
   if(!scan.rows.length&&Math.max(canvas.width,canvas.height)>1100){
    const small=document.createElement('canvas');
    small.width=Math.max(1,Math.round(canvas.width*.5));small.height=Math.max(1,Math.round(canvas.height*.5));
    const g=small.getContext('2d',{willReadFrequently:true});g.drawImage(canvas,0,0,small.width,small.height);
    const retry=CTRScan.analyse(g.getImageData(0,0,small.width,small.height),settings.angle);
    if(retry.rows.length){
     const original=getWords;
     getWords=async deg=>(await original(deg)).map(t=>({...t,x:t.x/2,y:t.y/2,w:t.w/2,h:t.h/2}));
     canvas.width=0;canvas=small;scan=retry
    }else small.width=0
   }
   if(!scan.rows.length){missed.push(src);return}
   sheet=document.createElement('canvas');sheet.width=scan.a.w;sheet.height=scan.a.h;
   const g=sheet.getContext('2d');g.translate(sheet.width/2,sheet.height/2);g.rotate(scan.angle*Math.PI/180);g.drawImage(canvas,-canvas.width/2,-canvas.height/2);
   let words=await getWords(scan.angle);stop();
   if(words.length<5&&settings.ocr&&!ocrFailed){
    progress('Reading labels · '+src);
    try{
     reader??=await newReader();stop();
     const {data}=await reader.recognize(sheet,{},{tsv:true,text:false});
     const extra=ocrWords(data.tsv);
     // Preserve original CAD/PDF text when OCR returns fewer or conflicting words.
     words=words.concat(extra.filter(p=>!words.some(q=>Math.abs(p.x-q.x)<(p.w+q.w)/2&&Math.abs(p.y-q.y)<(p.h+q.h)/2)))
    }catch(err){stop();ocrFailed=true;warnings.push('OCR unavailable. Check labels and numbers manually.')}
   }
   if(words.length<5)warnings.push('Little or no text on '+src+'. Enter missing labels manually.');
   if(words.length>12000)throw Error('Too many labels. Export just the rack or location box.');
   const entries=convert(scan,words,file.name,pageNo,settings.kind,type),image=sheet.toDataURL('image/jpeg',.84);
   for(const [i,e] of entries.entries()){
    e.images=[image];e.obj.importKey=hash+':'+pageNo+':'+i;result.push(e)
   }
   if(result.reduce((n,e)=>n+CTRSHEETS.count(e.obj),0)>18000)throw Error('Large drawing. Select fewer pages or files.')
  }finally{if(sheet)sheet.width=0;canvas.width=0}
  stop()
 }

 signal.addEventListener('abort',cancel);
 try{
  for(const file of files){
   stop();
   if(!file.size||file.size>80*1024*1024)throw Error('Choose a non-empty file up to 80 MB.');
   progress('Reading '+file.name);
   const bytes=new Uint8Array(await file.arrayBuffer());stop();
   const type=inputType(bytes,file);
   if(settings.source&&settings.source!=='all'&&type!==settings.source)throw Error('Choose the selected format or use All files.');
   const hash=await digest(bytes);
   if(seen.has(hash))continue;seen.add(hash);
   if(type!=='pdf'){
    if(type==='cad'&&!window.CTRCad){
     try{await import('./ctr-cad.js')}catch{throw Error('CAD reader unavailable. Keep ctr-cad.js in the js folder.')}
     stop()
    }
    const cad=type==='cad'?window.CTRCad.read(bytes):null;
    if(cad)warnings.push(...cad.warnings);
    await processSheet(cad?.canvas||await imageCanvas(file),file,1,hash,file.name,cad?.words||(()=>[]),type);
    continue
   }
   const matched=await exact(hash,settings.beld);
   if(matched&&!settings.range&&settings.angle===null&&(settings.kind==='auto'||settings.kind===catalog[hash])){
    result.push(...matched);continue
   }
   const lib=await import('../vendor/pdf/pdf.js');
   lib.GlobalWorkerOptions.workerSrc=url('vendor/pdf/pdf.worker.js');
   const task=lib.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,maxImageSize:38000000,
    wasmUrl:url('vendor/pdf/wasm/'),standardFontDataUrl:url('vendor/pdf/standard_fonts/'),useSystemFonts:true});

   const close=()=>task.destroy().catch(()=>{});signal.addEventListener('abort',close);
   try{
    const pdf=await task.promise;
    if(pdf.numPages>150&&!settings.range)throw Error('Choose a page range for a PDF over 150 pages.');
    const pages=pageList(settings.range,pdf.numPages);
    if(pages.length>150)throw Error('Choose up to 150 pages at once.');
    for(const pageNo of pages){
     stop();const src=file.name+' · '+pageNo+'/'+pdf.numPages;
     progress(src);
     const page=await pdf.getPage(pageNo),normal=page.getViewport({scale:1}),scale=2380/Math.max(normal.width,normal.height);
     const view=page.getViewport({scale}),canvas=document.createElement('canvas');
     canvas.width=Math.round(view.width);canvas.height=Math.round(view.height);
     const ctx=canvas.getContext('2d',{willReadFrequently:true});
     await page.render({canvasContext:ctx,viewport:view}).promise;stop();
     try{
      await processSheet(canvas,file,pageNo,hash,src,async angle=>{
       const tx=await page.getTextContent(),rotated=page.getViewport({scale,rotation:(page.rotate+angle)%360});
       return pdfWords(tx,rotated,lib)
      },'pdf')
     }finally{page.cleanup()}
    }
   }finally{signal.removeEventListener('abort',close);await task.destroy().catch(()=>{})}
  }
  stop();
  return {items:result,missed,warnings}
 }finally{signal.removeEventListener('abort',cancel);cancel()}
}
window.CTRRecognise=Object.freeze({scanFiles,convert,digest,exact,ocrWords,pageList,pdfWords})
})();

