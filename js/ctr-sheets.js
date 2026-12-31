// Shared station / approved snapshot / printable drawing engine.
(() => {
'use strict';
const esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const pending='End assignment pending';
const count=b=>b.rows.reduce((n,r)=>n+r.terminals.length,0);
// Display order is independent of source page order and immutable snapshots.
// Never sort the saved arrays in place. Keep duplicate rack numbers distinct.
function rackCode(rack){
 const m=String(rack?.name||'').match(/^\s*(?:(?:CTR\s+)?RACK\s*[:#-]?\s*)?K\s*-?\s*(\d+)([A-Z]*)(?=$|[\s(/:._-])/i);
 if(!m||!Number.isSafeInteger(Number(m[1])))return null;
 return {number:Number(m[1]),suffix:m[2].toUpperCase()}
}
function orderedRacks(racks){
 return (racks||[]).map((obj,source)=>({obj,source,k:rackCode(obj)})).sort((a,b)=>{
  if(!a.k||!b.k)return Number(!!b.k)-Number(!!a.k)||a.source-b.source;
  return a.k.number-b.k.number||a.k.suffix.localeCompare(b.k.suffix,'en')||a.source-b.source
 }).map(item=>item.obj)
}
function objects(d){
 const arr=orderedRacks(d.stationCtrRacks).map(obj=>({obj,end:null}));
 for(const end of orderedEnds(d))for(const loc of end.locations||[]){
  if(!loc.rows?.length&&loc.racks?.length){
   for(const rack of loc.racks)arr.push({obj:{...rack,name:loc.name+' / '+rack.name},end})
  }else arr.push({obj:loc,end})
 }return arr
}
const visibleLabel=(r,n)=>r.printed?.[n-1]??n;
const paperName=b=>b.k==='S'?'CTR':'Location';
function covers(row,i){return [...row.u,...row.d].filter(([a,b])=>a<=i&&i<=b)}
function sections(r){let start=1;return r.wrap.map(w=>{const a=start;start+=w;return [a,start-1]})}
// Interactive targets use source indices. Sorting labels into drawing lanes must
// never change which terminal or connection is edited.
function draw(r,ri,first,last,record=false,interactive=false){
 const ops=record?[]:null;
 const W=1950, pitch=Math.min(54,1710/Math.max(last-first,1)),x=i=>Math.round(120+(i-first)*pitch);
 const ink='#183149',green='#006760',note='#895513';
 // Drawing units at 18px Courier. Leave space for fallback fonts and kerning.
 const units=t=>Array.from(String(t)).reduce((w,c)=>w+(/[^ -~\u00a0-\u00ff]/.test(c)?1.08:.63),0);
 function lanes(entries){
  const levels=[],placed=[];
  for(const [a,b,txt,target] of entries.filter(([a,b])=>b>=first&&a<=last).sort((l,r)=>(l[1]-l[0])-(r[1]-r[0]))){
   const l=x(Math.max(a,first)),h=x(Math.min(b,last)),label=(a<first?'<  ':'')+(txt==='~'?'':txt)+(b>last?'  >':'');
   let level=0, shown=label,center,zone,size,width;
   while(true){
    const marker=n=>String(visibleLabel(r,n)).replace(/^0+(?=\d)/,'');
    const tag='['+marker(a)+(a===b?'':'-'+marker(b))+'] ';
    shown=label&&level>0&&(h-l<160||label.length*11>h-l)?tag+label:label;
    const em=Math.max(1,units(shown));
    size=Math.min(19,Math.floor(17900/em)/10);
    width=Math.ceil(em*size)+10;
    const half=width/2+10;
    center=Math.round(Math.max(85+half,Math.min(W-half-10,(l+h)/2)));
    zone=[Math.min(l-3,center-half),Math.max(h+3,center+half)];
    if(!levels[level]?.some(([p,q])=>q>zone[0]&&p<zone[1]))break;
    level++;
   }
   (levels[level]??=[]).push(zone);placed.push({l,h,a,b,target,center,label:shown,level,size,width,unmarked:txt==='~',single:a===b});
  }return [levels.length,placed]
 }
 const [top,up]=lanes(r.u),[bottom,down]=lanes(r.d);
 const y=50+top*46,H=y+50+bottom*46;
 const path=(d,color,width=2)=>(ops?.push(['path',d,color,width]),'<path d="'+d+'" stroke="'+color+'" stroke-width="'+width+'" fill="none"/>');
 const text=(a,b,t,size=18,fill=ink,bold=false)=>(ops?.push(['text',a,b,t,size,fill,bold,true]),'<text x="'+a+'" y="'+b+'" text-anchor="middle" fill="'+fill+'" font-size="'+size+'" font-weight="'+(bold?'bold':'normal')+'" font-family="Courier New,Liberation Mono,monospace" letter-spacing="0">'+esc(t)+'</text>');
 let out='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" aria-label="Row '+esc(r.l)+' positions '+first+' to '+last+'">';
 ops?.push(['circle',44,y,30,'#edf4f7','#a9bfcd',2]);
 if(interactive)out+='<g class="cd-hot" data-hot="row" data-row="'+ri+'" role="button" tabindex="0" aria-label="Edit row '+esc(r.l)+'">';
 out+='<circle cx="44" cy="'+y+'" r="30" fill="#edf4f7" stroke="#a9bfcd" stroke-width="2"/>'+text(44,y+7,r.l,Math.min(24,Math.floor(53/Math.max(1,units(r.l)))),ink,true);
 if(interactive)out+='</g>';
 function brackets(items,sign){
  for(const {l,h,a,b,target,center,label,level,size,width,unmarked,single} of items){
   const v=y+sign*(40+level*46),color=unmarked?'#667882':(sign>0?green:ink);
   if(interactive){
    const connection=Number.isInteger(target),side=sign>0?'Lower':'Upper';
    const name=connection?'Edit connection':'Edit '+(target==='box'?'destination':side.toLowerCase()+' label');
    const hint=name+' · '+r.l+' '+visibleLabel(r,a)+(a===b?'':'–'+visibleLabel(r,b));
    out+='<g class="cd-hot" data-hot="'+(connection?'connection':'label')+'" role="button" tabindex="0" aria-label="'+esc(hint)+'" data-row="'+ri+'" data-first="'+a+'" data-last="'+b+'" '+
      (connection?'data-idx="'+target+'"':'data-field="'+esc(target)+'"')+'>';
    // Transparent geometry increases the click area of thin or unlabelled lines.
    out+='<path class="cd-hit" d="M'+l+' '+(v-8*sign)+' V'+v+' H'+h+' v'+(-8*sign)+'" fill="none" stroke="transparent" stroke-width="15" pointer-events="stroke"/>';
    if(label){
     const base=v+(sign===1?23:-9);
     out+='<rect class="cd-hit" x="'+(center-width/2)+'" y="'+(base-16)+'" width="'+width+'" height="21" fill="transparent" pointer-events="all" rx="3"/>'
    }
   }
   if(!single&&l!==h)out+=path('M'+l+' '+(v-9*sign)+' V'+v+' H'+h+' v'+(-9*sign),color);
   else out+=path('M'+l+' '+(v-8*sign)+' v'+(8*sign),color);
   if(label){
    const yy=v+(sign===1?23:-9);
    if(Math.abs(center-(l+h)/2)>24)out+=path('M'+Math.round((l+h)/2)+' '+v+' H'+center,color,1);
    out+=text(center,yy,label,size,color,true)
   }
   if(interactive)out+='</g>'
  }
 }
 brackets(up,-1);brackets(down,1);
 for(let i=first;i<=last;i++){
  const xx=x(i),fuse=r.f.includes(i),a=y-21,v=y+21;
  const color=r.memo?.[i]?note:ink;
  if(r.memo?.[i])ops?.push(['rect',xx-9,a-7,pitch-1,56,'#fff0c9']);
  out+='<g class="term" role="button" tabindex="0" data-row="'+ri+'" data-pos="'+i+'" aria-label="Edit '+esc(r.l)+' position '+i+'"'+(interactive?' data-hot="terminal" data-number="'+esc(visibleLabel(r,i))+'"':'')+'>'+(interactive?'':'<title>'+esc('Position '+i+' · '+(r.memo?.[i]||'Edit terminal'))+'</title>')+'<rect x="'+(xx-9)+'" y="'+(a-7)+'" width="'+(pitch-1)+'" height="56" fill="'+(r.memo?.[i]?'#fff0c9':'white')+'" fill-opacity="'+(r.memo?.[i]?1:0)+'"/>';
  if(!r.open?.includes(i))out+=path('M'+xx+' '+a+(fuse?' c-20 11 20 31 0 42':' V'+v),color,2.4);
  for(const cy of [a,v])ops?.push(['circle',xx,cy,5.5,'#ffffff',color,2.2]);
  for(const cy of [a,v])out+='<circle cx="'+xx+'" cy="'+cy+'" r="5.5" stroke="'+color+'" stroke-width="2.2" fill="white"/>';
  const num=String(visibleLabel(r,i)),space=pitch-19;
  const font=Math.min(17,Math.floor(10*space/Math.max(1,units(num)))/10);
  out+=text(xx+Math.round((pitch-1)/2),y+Math.round(font*.34),num,font,r.exception?.[i]?note:color,true)+'</g>';
 }
 return {svg:out+'</svg>',H,W,ops}
}
function fromBeld(book){
 if(!Array.isArray(book)||book.length!==32||book.filter(v=>v.k==='S').length!==4||book.filter(v=>v.k==='L').length!==28)throw Error('Invalid BELD source');
 const endOf=()=>pending,refs=(b,r)=>[].concat(r.p).map(p=>b.pages[p]).join(' / ');
 const d={schemaVersion:2,stationCtrRacks:[],connectedEnds:[]};
 const ends=new Map();
 for(const [i,b] of book.entries()){
  const id='beld-'+(i+1),o={id,name:b.name,autoNumber:i+1,fuseDetails:[],rows:[],connections:[],reviewStatus:'BELD source transcription · draft',sourceSheets:b.pages};
  if(b.k==='S')d.stationCtrRacks.push(o);
  else{
   const name=endOf(i);
   if(!ends.has(name)){
    const end={id:'beld-end-'+(name===pending?'pending':name),autoNumber:ends.size+1,name,locations:[]};
    ends.set(name,end);d.connectedEnds.push(end)
   }
   const end=ends.get(name);o.autoNumber=end.locations.length+1;end.locations.push(o)
  }
  for(const [j,r] of b.rows.entries()){
   const rid=id+'-r'+j,ref=paperName(b)+' '+refs(b,r);
   const row={id:rid,label:r.l,terminals:[],sourceSheet:ref,reviewNote:r.note,sourcePages:[].concat(r.p),segments:r.wrap};o.rows.push(row);
   const term=n=>rid+'-t'+n;
   for(let n=1;n<=r.n;n++){
    const labels=covers(r,n).filter(g=>g[2]!=='~'),printed=visibleLabel(r,n);
    const side=s=>r[s].filter(g=>g[0]===n&&g[1]===n&&g[2]!=='~').map(g=>g[2]).join(' / ');
    const spare=labels.length>0 && labels.every(g=>/\bSP(?:ARE)?\b/i.test(g[2]));
    const status=spare?'SPARE':labels.length?'IN USE':'SPARE';
    const notes=['Review '+ref,printed!==n?'Printed '+printed+' / index '+n:'',n===1?r.note:'',r.memo?.[n],!labels.length?'Check blank.':''].filter(Boolean);
    row.terminals.push({id:term(n),number:String(n).padStart(2,'0'),status,conductorStyle:r.f.includes(n)?'FUSE':'STRAIGHT',particular:side('u'),lowerParticular:side('d'),locationBox:'',locationTerminal:'',remarks:notes.join(' · '),sourceNumber:printed,needsReview:true,
     sourceRemarks:notes.join(' · ')});
   }
   for(const side of ['u','d'])for(const [a,z,t] of r[side]){
    if(a===z)continue;
    const cable=t.match(/\b(?:\d+X)?\d+[CQ]\b/i),dest=t.match(/\b(?:TO|FROM)\s+(?:LOC|L)[- ]*(\d+[A-Z]?)\b/i);
    o.connections.push({id:id+'-c'+o.connections.length,position:side==='u'?'UPPER':'LOWER',type:cable||/\b(TO|FROM)\b/.test(t)?'CABLE':'BRIDGE',fromTerminalId:term(a),toTerminalId:term(z),particular:t==='~'?'':t,cableCore:cable?.[0]||'',connectedLocation:dest?'LOC-'+dest[1]:'',remarks:'Review source span · '+ref+(t==='~'?' · Unlabelled bracket':'')})
   }
  }
 }
 if(d.connectedEnds.length!==1||d.connectedEnds[0].locations.length!==28||objects(d).reduce((n,{obj})=>n+count(obj),0)!==6904)throw Error('Incomplete BELD source');
 return d
}


function ranges(n,wrap){
 // Retain intentional source breaks. Repair 32+1 strips from older drafts in memory.
 const valid=Array.isArray(wrap)&&wrap.every(x=>Number.isInteger(x)&&x>0&&x<=48)&&wrap.reduce((a,b)=>a+b,0)===n;
 const a=valid?wrap.slice():[];
 if(!valid){
  while(n>36){a.push(32);n-=32}
  if(n)a.push(n)
 }
 const i=a.length-1;
 if(i>0&&a[i]<8){
  const total=a[i-1]+a[i];
  if(total<=36)a.splice(i-1,2,total);
  else a.splice(i-1,2,Math.ceil(total/2),Math.floor(total/2))
 }
 return a
}
function label(c){
 return c.particular||[c.cableCore,c.connectedLocation].filter(Boolean).join(' TO ')||'~'
}
function mapRows(obj){
 const ids=new Map(),issues=[],rows=(obj.rows||[]).map((row,j)=>{
  const terms=row.terminals||[],n=terms.length;
  const r={l:String(row.label??'?'),n,u:[],d:[],f:[],memo:{},exception:{},printed:[],wrap:ranges(n,row.segments)};
  terms.forEach((t,i)=>{
   if(t.id){if(ids.has(t.id))issues.push('Repeated terminal ID in row '+r.l);ids.set(t.id,{j,n:i+1})}
   if(t.conductorStyle==='OPEN')(r.open??=[]).push(i+1);
   if(t.conductorStyle==='FUSE')r.f.push(i+1);
   const num=t.number??i+1;r.printed.push(num);
   if(t.needsReview&&t.sourceNumber!=null&&String(t.sourceNumber)!==String(Number(num)))r.exception[i+1]=true;
   if(t.particular)r[t.singleSide==='LOWER'?'d':'u'].push([i+1,i+1,t.particular,t.singleSide==='LOWER'?'lower':'part']);
   if(t.lowerParticular)r.d.push([i+1,i+1,t.lowerParticular,'lower']);
   const link=[t.locationBox,t.locationTerminal].filter(Boolean).join(' / ');
   if(link)r.d.push([i+1,i+1,link,'box']);
   if(t.remarks&&t.remarks!==t.sourceRemarks)r.memo[i+1]=t.remarks;
  });
  return r;
 });
 for(const [k,c] of (obj.connections||[]).entries()){
  const a=ids.get(c.fromTerminalId),b=ids.get(c.toTerminalId),side=c.position==='LOWER'?'d':'u';
  if(!a||!b){issues.push('Link '+(k+1)+' has a missing endpoint.');continue}
  if(a.j===b.j)rows[a.j][side].push([Math.min(a.n,b.n),Math.max(a.n,b.n),label(c),k]);
  else for(const [x,y] of [[a,b],[b,a]])rows[x.j][side].push([x.n,x.n,(label(c)==='~'?'':label(c))+' / '+rows[y.j].l+'-'+rows[y.j].printed[y.n-1],k]);
 }
 return {rows,issues,ids}
}
function chunks(entry,record=false,interactive=false){
 const obj=entry.obj,{rows,issues}=mapRows(obj),parts=[];
 for(const [i,row] of rows.entries()){
  for(const [a,z] of sections(row)){
   const drawing=draw(row,i,a,z,record,interactive&&!record);
   parts.push({...drawing,i,a,z,row,heading:'Row '+row.l+'    /    Positions '+a+'–'+z+(obj.rows[i].sourceSheet?'    /    '+obj.rows[i].sourceSheet:'')})
  }
 }
 return {parts,issues}
}

// The displayed list and PDF always visit station racks first. Unconfirmed
// boxes follow the saved end groups, without rewriting the stored draft.
function orderedEnds(d){
 const ends=d.connectedEnds||[];
 return ends.filter(e=>e.name!==pending).concat(ends.filter(e=>e.name===pending))
}
function groups(entries){
 const out=[];
 entries.forEach((e,i)=>{
  if(!i || e.end!==entries[i-1].end)out.push({end:e.end,title:e.end?e.end.name:'Station CTR',items:[]});
  out.at(-1).items.push({...e,index:i})
 });
 return out
}
function pageBlock(entry,print=false){
 const {obj}=entry,{parts,issues}=chunks(entry,true);
 if(issues.length)throw Error(obj.name+' · '+issues[0]);
 if(!parts.length||obj.rows.some(r=>!r.terminals.length))throw Error('Add terminals to '+obj.name+' before printing.');
 const ops=[],units=[];let h=0,body='';
 function collect(){
  if(!print)return;
  units.push({body,ops:ops.splice(0),h});
  h=0;body='';
 }
 function bar(title,main){
  const height=main?68:39,size=main?32:21,bg=main?'#173955':'#edf3f7',ink=main?'#ffffff':'#153552';
  const fitted=Math.min(size,2900/Math.max(1,title.length)),base=h+(main?45:26);
  ops.push(['rect',0,h,1950,height,bg],['text',18,base,title,fitted,ink,true,false]);
  body+='<rect y="'+h+'" width="1950" height="'+height+'" fill="'+bg+'"/><text x="18" y="'+base+'" font-family="Arial" font-size="'+fitted+'" font-weight="bold" fill="'+ink+'">'+esc(title)+'</text>';h+=height
 }
 function note(str,color,size){
  for(const line of String(str).split(/\n/).flatMap(x=>x.match(/.{1,124}/gu)||[''])){
   ops.push(['text',18,h+24,line,size,color,false,false]);
   body+='<text x="18" y="'+(h+24)+'" font-size="'+size+'" font-family="monospace" fill="'+color+'">'+esc(line)+'</text>';h+=33
  }
 }
 bar(String(obj.name||'Unnamed')+(obj.reviewStatus?'   /   Review draft':''),true);
 collect();
 for(const part of parts){
  bar(part.heading,false);
  body+='<g transform="translate(0 '+h+')">'+part.svg.replace(/^<svg[^>]+>/,'').replace(/<\/svg>$/,'')+'</g>';
  ops.push(['group',0,h,part.ops]);h+=part.H+6;
  const row=obj.rows[part.i];
  if(!print&&row.reviewNote&&!row.reviewed)note(row.reviewNote,'#805214',18);
  if(row.drawingNote&&part.z===row.terminals.length)note('Note · '+row.drawingNote,'#183149',18);
  collect()
 }
 for(const f of obj.fuseDetails||[]){
  bar('Fuse '+(f.label||''),false);note(f.details||'','#183149',21);collect()
 }
 return print?units:{body,h,ops,index:entry.index}
}
function pages(data){
 const sheets=[];
 function emit(section,items,number,total){
  const station=!section.end,keys=items.map(i=>i.index),width=1950;
  const title=(station?'Station CTR / '+items.length+' rack'+(items.length===1?'':'s'):
   section.title+' / '+items[0].obj.name+'    ('+number+' of '+total+')')+(items.some(x=>x.obj.reviewStatus)?'   /   Review draft':'');
  // A single column in both SVG and PDF. Never squeeze two racks onto the same line.
  const ops=[],offsets=[];
  let height=0,body='';
  for(const item of items){
   const b=pageBlock(item);
   if(height)height+=70;
   offsets.push({name:item.obj.name,top:height,height:b.h});
   body+='<g data-owner="'+b.index+'" transform="translate(0 '+height+')">'+b.body+'</g>';
   ops.push(['group',0,height,b.ops]);
   height+=b.h
  }
  const xml='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'">'+body+'</svg>';
  const svg=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;
  if(svg.localName!=='svg')throw Error('Could not format '+title);
  sheets.push({kind:station?'STATION':'LOCATION',keys,svg,title,ops,width,height,offsets,end:section.title})
 }
 for(const section of groups(objects(data))){
  if(section.end)section.items.forEach((e,i)=>emit(section,[e],i+1,section.items.length));
  else emit(section,section.items,1,1)
 }
 return sheets
}
// Keep the continuous editor intact. Print whole row segments on A3 landscape.
function printPages(data){
 const out=[],width=1950,limit=Math.floor(width*246/400);
 for(const section of groups(objects(data)))for(const item of section.items){
  const [heading,...units]=pageBlock(item,true);
  const capacity=limit-heading.h;
  // Minimise page count, then balance unused space across continuation sheets.
  const best=Array(units.length+1);
  best[units.length]={count:0,cost:0};
  for(let i=units.length-1;i>=0;i--){
   let height=0;
   for(let j=i;j<units.length;j++){
    height+=units[j].h;
    if(height>capacity)break;
    const tail=best[j+1],count=tail.count+1,cost=tail.cost+(capacity-height)**2;
    if(!best[i]||count<best[i].count||(count===best[i].count&&cost<best[i].cost))
     best[i]={count,cost,next:j+1}
   }
   if(!best[i])throw Error(item.obj.name+' / section '+(i+1)+' exceeds A3 height. Split the notes or connection labels before export.');
  }
  for(let i=0,num=1;i<units.length;num++){
   const next=best[i].next,ops=[];
   let height=0,body='';
   for(const unit of [heading,...units.slice(i,next)]){
    body+='<g transform="translate(0 '+height+')">'+unit.body+'</g>';
    ops.push(['group',0,height,unit.ops]);height+=unit.h
   }
   const xml='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'">'+body+'</svg>';
   const svg=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;
   if(svg.localName!=='svg')throw Error('Could not format '+item.obj.name);
   const title=section.title+' / '+item.obj.name+'    |    Sheet '+num+' of '+best[0].count+(item.obj.reviewStatus?'    /    Review draft':'');
   out.push({kind:item.end?'LOCATION':'STATION',keys:[item.index],end:section.title,title,width,height,ops,svg});
   i=next;
  }
 }
 return out
}
// The vector path shares all coordinates with the editable SVG.
function vector(pdf,page,x0,y0,w,h){
 const scale=Math.min(w/page.width,h/page.height);
 const x=x0+(w-page.width*scale)/2,y=y0;
 function supported(ops){
  return ops.every(o=>o[0]==='group'?supported(o[3]):o[0]!=='text'||!/[^ -~\u00a0-\u00ff\u2013\u2014]/.test(o[3]))
 }
 if(!page.ops||!supported(page.ops))return false;
 function render(ops,ox,oy,scale){
  const X=n=>ox+n*scale, Y=n=>oy+n*scale;
  for(const [type,a,b,c,d,e,f,g] of ops){
   if(type==='group'){render(c,X(a),Y(b),scale*(d||1));continue}
   if(type==='text'){
    pdf.setFont(g?'courier':'helvetica',f?'bold':'normal');
    pdf.setFontSize(d*scale*72/25.4);pdf.setTextColor(e);
    pdf.text(String(c),X(a),Y(b),{align:g?'center':'left'});continue
   }
   if(type==='rect'){
    pdf.setFillColor(e);pdf.rect(X(a),Y(b),c*scale,d*scale,'F');continue
   }
   if(type==='circle'){
    pdf.setFillColor(d);pdf.setDrawColor(e);pdf.setLineWidth(f*scale);
    pdf.circle(X(a),Y(b),c*scale,'FD');continue
   }
   if(type==='path'){
    const seq=a.match(/[A-Za-z]|-?\d*\.?\d+/g)||[];
    if(seq.shift()!=='M')throw Error('Invalid drawing path');
    let px=Number(seq.shift()),py=Number(seq.shift());const startX=X(px),startY=Y(py),lines=[];
    while(seq.length){
     const op=seq.shift(),v=Number(seq.shift());
     if(op==='H'){lines.push([(v-px)*scale,0]);px=v}
     else if(op==='V'){lines.push([0,(v-py)*scale]);py=v}
     else if(op==='v'){lines.push([0,v*scale]);py+=v}
     else if(op==='c'){
      const bez=[v,...seq.splice(0,5).map(Number)];
      if(bez.length!==6)throw Error('Invalid fuse symbol');
      lines.push(bez.map(n=>n*scale));px+=bez[4];py+=bez[5]
     }else throw Error('Unsupported drawing path '+op)
    }
    pdf.setDrawColor(b);pdf.setLineWidth(c*scale);
    pdf.lines(lines,startX,startY,[1,1],'S',false)
   }
  }
 }
 render(page.ops,x,y,scale);
 return true
}

function nextNumber(row){
 const used=new Set(row.terminals.map(t=>String(t.number).trim().replace(/^0+(?=\d)/,'')));
 let n=row.terminals.length+1;
 while(used.has(String(n)))n++;
 return n
}
function summaryText(obj){
 return obj.rows.length+(obj.rows.length===1?' row':' rows')+' · '+count(obj)+' terminals'
}
function view(entry,editable,local){
 const {obj,end}=entry,{parts,issues}=chunks(entry,false,editable);
 let html=issues.length?'<p class="cd-warn">'+esc(issues.join(' '))+'</p>':'';
 for(const [i,r] of obj.rows.entries()){
  const links=local&&Array.isArray(r.sourcePages)?r.sourcePages.map(n=>Number.isSafeInteger(n)&&n>0&&n<=32?'<a class="cd-link" target="_blank" rel="noopener" href="BELD/'+(end?'L':'S')+n+'.jpg">Source p. '+n+' ↗</a>':'').join(' '):'';
  const rowHot=editable?' data-hot="row" data-row="'+i+'"':'';
  const noteHot=editable?' data-hot="note" data-row="'+i+'" tabindex="0" role="button" aria-label="Edit note for row '+esc(r.label)+'"':'';
  const quick=(style,title)=>'<button type="button" data-do="quick" data-style="'+style+'" data-idx="'+i+'" aria-label="'+title+' · row '+esc(r.label)+'">'+title+'</button>';
  const next=editable?String(nextNumber(r)).padStart(2,'0'):'';
  const add=editable&&r.terminals.length<256?'<span class="cd-terminal-add">'+
   '<button type="button" data-do="one" data-idx="'+i+'" title="Add one straight terminal" aria-label="Add straight terminal '+next+' to row '+esc(r.label)+'">+ Terminal '+next+'</button>'+
   '<button type="button" data-do="append" data-idx="'+i+'" aria-label="Choose quantity or fuse for row '+esc(r.label)+'" title="Choose quantity or fuse">▾</button></span>':'';
  html+='<article data-line="'+i+'"><div class="cd-line"><b'+rowHot+'>Row '+esc(r.label)+'</b>'+links+'<span></span>'+(editable?quick('STRAIGHT','Straight')+quick('FUSE','Fuse')+'<button type="button" data-rowedit="'+i+'">Edit row</button>'+add+quick('REMOVE','− Remove'):'')+'</div>';
  html+=parts.filter(p=>p.i===i).map(p=>p.svg).join('');
  if(r.reviewNote&&!r.reviewed)html+='<details class="cd-review"><summary>Check source</summary><p class="cd-warn">'+esc(r.reviewNote)+'</p></details>';
  if(r.drawingNote)html+='<p class="cd-annotation"'+noteHot+'>'+esc(r.drawingNote)+'</p>';
  html+='</article>'
 }
 if(obj.fuseDetails?.length)html+='<article><b>Fuse details</b>'+obj.fuseDetails.map((f,i)=>'<p'+(editable?' data-hot="fuse" data-idx="'+i+'" role="button" tabindex="0"':'')+'>'+esc(f.label)+' · '+esc(f.details)+'</p>').join('')+'</article>';
 return html||'<p class="cd-empty">No rows to display.</p>'
}

// The three banner controls filter the display only. Grouping/PDF still uses all entries.
// A single end created in the second slot keeps that slot across saves.
function endSlots(d){
 const ends=orderedEnds(d).filter(e=>e.name!==pending);
 if(ends.length===1&&ends[0].drawingSlot===2)return [null,ends[0]];
 return [ends[0]||null,ends[1]||null]
}
function banner(d,selected,edit){
 const pencil='<svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linejoin="round" aria-hidden="true"><path d="m4 16-1 5 5-1L21 7l-4-4zM14 6l4 4"/></svg>';
 const card=(end,i)=>{
  const base=i?'End '+i:'Station',name=end?.name||base;
  const n=i?end?.locations.length||0:d.stationCtrRacks.length;
  const unit=i?(n===1?'box':'boxes'):(n===1?'rack':'racks');
  const title=(end?(base+' · '):'')+name;
  const on=i?!!end&&end===selected:selected===null;
  const rename=i&&edit?'<button type="button" data-do="slotName" data-idx="'+i+'" title="Edit '+esc(title)+'" aria-label="Edit '+esc(title)+'">'+pencil+'</button>':'';
  return '<div class="cd-tab'+(on?' cd-on':'')+'"><button type="button" data-do="scope" data-idx="'+i+'" aria-pressed="'+on+'" title="'+esc(title)+'"'+(i&&!end&&!edit?' disabled':'')+'>'+
   '<b>'+esc(name)+'</b><small>'+(i&&!end?(edit?'Set name':'—'):n+' '+unit)+'</small></button>'+rename+'</div>'
 };
 return '<nav class="cd-banner" aria-label="Station and connected ends">'+[null,...endSlots(d)].map(card).join('')+'</nav>'
}
function otherEnds(d,selected){
 const ends=orderedEnds(d),slots=endSlots(d);
 return ends.filter(end=>!slots.includes(end)&&(end.name!==pending||end.locations.length)).map(end=>
  '<button type="button" class="cd-other" data-do="otherEnd" data-idx="'+d.connectedEnds.indexOf(end)+'" aria-pressed="'+(selected===end)+'">'+
  esc(end.name===pending?'Unassigned':end.name)+' · '+end.locations.length+'</button>').join('')
}

// One scrollable register, with shortcuts to each section and individual drawing.
function book(entries,{edit=false,local=false,tools=()=>'',afterRacks='',title='Station CTR',scope=undefined}={}){
 const sections=groups(entries);
 let menu='',list='',paper='';
 for(const [n,section] of sections.entries()){
  if(scope!==undefined&&section.end!==scope)continue;
  const {end,items}=section,word=end?'box':'rack';
  const countLabel=items.length+' '+word+(items.length===1?'':end?'es':'s');
  const heading=end?section.title:title;
  menu+='<button type="button" data-section="'+n+'" aria-current="'+(n===0?'true':'false')+'">'+esc(section.title)+' <small>'+items.length+'</small></button>';
  list+='<optgroup label="'+esc(section.title)+'">';
  const headHot=edit?' data-hot="'+(!end?'organise':end.name===pending?'assign':'end')+'" data-section-index="'+n+'" role="button" tabindex="0"':'';
  paper+='<section class="cd-section" data-section-block="'+n+'"><div class="cd-section-head"><strong'+headHot+'>'+esc(heading)+'</strong><span>'+countLabel+'</span></div><div class="'+(end?'cd-boxes':'cd-stack')+'" style="display:block!important;width:100%;columns:1!important">';
  for(const [pos,item] of items.entries()){
   const {index,obj}=item;
   const place=(end?'Box ':'Rack ')+(pos+1)+' of '+items.length;
   list+='<option value="'+index+'">'+esc((end?section.title+' / ':'')+obj.name)+'</option>';
   paper+='<div class="cd-owner" data-owner="'+index+'" style="display:block!important;width:100%;float:none;clear:both"><div class="cd-owner-head cd-line">'+
    '<small class="cd-position">'+place+'</small><button type="button" '+(edit?'data-hot="name" data-kind="'+word+'"':'title="Go to the start of this drawing" data-jump="'+index+'"')+'>'+esc(obj.name)+'</button>'+
    '<small class="cd-totals" data-total>'+summaryText(obj)+'</small><span></span>'+tools(item)+'</div>'+
    '<div class="cd-rows">'+view(item,edit,local)+'</div></div>'
  }
  paper+='</div>'+(!end?afterRacks:'')+'</section>';list+='</optgroup>'
 }
 const step=(dir,text,title)=>'<button type="button" data-step="'+dir+'" title="'+title+'" aria-label="'+title+'"'+(dir===-1||entries.length<2?' disabled':'')+'>'+text+'</button>';
 return {menu:sections.length>1?'<nav class="cd-chapters" aria-label="Drawing sections">'+menu+'</nav>':'',
   pick:'<div class="cd-picker">'+step(-1,'‹','Previous rack or box')+'<select id="deskPick" aria-label="Jump to rack or location">'+list+'</select>'+step(1,'›','Next rack or box')+'</div>',
   paper:'<div id="deskCanvas" class="cd-paper cd-book" tabindex="0" aria-label="Station drawing. Scroll down for more racks and locations."><div id="deskWidth">'+paper+'</div></div>'}
}
// Use the top edge of the visible drawing, including on touch screens.
// Only read positions for the binary search, never the 6,904 terminals.
const watching=new WeakMap();
function navigation(host,go){
 watching.get(host)?.disconnect();
 watching.delete(host);
 const pane=host.querySelector('.cd-book'),picker=host.querySelector('select');
 if(!pane||!picker||!pane.querySelectorAll)return;
 const owners=Array.from(pane.querySelectorAll('[data-owner]'));
 if(!owners.length)return;
 function spaceForLast(){pane.style.setProperty('--cd-last',owners.length>1?pane.clientHeight+'px':'0px')}
 spaceForLast();
 if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(()=>{spaceForLast();track()});
  watching.set(host,observer);observer.observe(pane)
 }
 const buttons=Array.from(host.querySelectorAll('[data-section]'));
 const steps=Array.from(host.querySelectorAll('[data-step]'));
 let active=-1,frame=0;
 function track(){
  frame=0;
  const y=pane.getBoundingClientRect().top+Math.max(60,(owners[active]?.querySelector?.('.cd-owner-head')?.offsetHeight||0)+4);
  let a=0,b=owners.length;
  while(a+1<b){
   const m=Math.floor((a+b)/2);
   if(owners[m].getBoundingClientRect().top<=y)a=m;
   else b=m
  }
  const value=String(owners[a].dataset?.owner??a);
  if(active===a&&picker.value===value)return;
  active=a;picker.value=value;
  const section=owners[a].closest('[data-section-block]').dataset.sectionBlock;
  for(const button of buttons)button.setAttribute('aria-current',String(button.dataset.section===section));
  for(const step of steps)step.disabled=active+(+step.dataset.step)<0||active+(+step.dataset.step)>=owners.length;
 }
 function jump(i){if(owners[i]){go(Number(owners[i].dataset?.owner??i));track()}}
 picker.onchange=()=>jump(owners.findIndex((o,i)=>String(o.dataset?.owner??i)===picker.value));
 for(const step of steps)step.onclick=()=>{track();jump(active+Number(step.dataset.step))};
 pane.onscroll=()=>{if(!frame)frame=requestAnimationFrame(track)};
 const expand=host.querySelector('[data-expand]');
 if(expand)expand.onclick=()=>toggleFocus(host);
 track()
}
function toggleFocus(host){
 const on=host.classList.toggle('cd-focus');
 document.body.classList.toggle('cd-focused',on);
 const btn=host.querySelector('[data-expand]');
 if(btn){btn.textContent=on?'Exit full view':'Full view';btn.setAttribute('aria-pressed',String(on))}
}
function expandButton(host){
 const on=host.classList.contains?.('cd-focus')||false;
 return '<button type="button" data-expand aria-pressed="'+on+'">'+(on?'Exit full view':'Full view')+'</button>'
}
if(typeof document!=='undefined')document.addEventListener?.('keydown',e=>{
 if(e.key==='Escape'&&!document.querySelector('dialog[open]')){
  const host=document.querySelector('.cd-focus');if(host)toggleFocus(host)
 }
});
function zoomBook(host,zoom=1,owner=null,section=null){
 const pane=host.querySelector('.cd-book'),inner=host.querySelector('#deskWidth');
 if(!pane||!inner||!pane.clientWidth)return;
 const x=(pane.scrollLeft+pane.clientWidth/2)/(inner.offsetWidth||1), y=(pane.scrollTop+pane.clientHeight/2)/(inner.offsetHeight||1);
 inner.style.width=(zoom*100)+'%';
 const target=owner!=null?inner.querySelector('[data-owner="'+owner+'"]'):section!=null?inner.querySelector('[data-section-block="'+section+'"]'):null;
 if(target){
  const a=target.getBoundingClientRect(),b=pane.getBoundingClientRect();
  pane.scrollTop+=a.top-b.top-(target.previousElementSibling?1:target.matches('[data-owner]')?Math.min(55,target.closest('section').querySelector('.cd-section-head').offsetHeight+1):1);
  pane.scrollLeft=0
 }else{
  pane.scrollLeft=x*inner.offsetWidth-pane.clientWidth/2;
  pane.scrollTop=y*inner.offsetHeight-pane.clientHeight/2
 }
}
function focusScale(){return 1}
function readonly(host,d,caption="Approved record · Read only",stationName="",scope=null){
 const entries=objects(d);if(!host||!entries.length)return false;
 const b=book(entries,{scope,title:stationName?stationName+' · Station CTR':'Station CTR'});
 host.classList.add('cd');
 const has=entries.some(e=>e.end===scope);
 host.innerHTML=banner(d,scope,false)+'<div class="cd-line cd-toolbar">'+otherEnds(d,scope)+(has?b.pick:'')+'<span></span><small>'+esc(caption)+'</small><button type="button" data-zoom="-1" aria-label="Zoom out">−</button><button type="button" data-zoom="0">Fit</button><button type="button" data-zoom="1" aria-label="Zoom in">+</button>'+expandButton(host)+'</div>'+(has?b.paper:'<p class="cd-empty">No location boxes</p>');
 let zoom=1;
 function focus(i){zoom=focusScale(entries,i);zoomBook(host,zoom,i)}
 if(has)navigation(host,focus);
 else{const exit=host.querySelector('[data-expand]');if(exit)exit.onclick=()=>toggleFocus(host)}
 host.onclick=ev=>{
  const b=ev.target.closest('[data-do],[data-jump],[data-section],[data-zoom]');if(!b)return;
  const a=b.dataset;
  if(a.do==='scope'||a.do==='otherEnd'){
   const group=a.do==='otherEnd'?d.connectedEnds[+a.idx]:[null,...endSlots(d)][+a.idx];
   if(group||a.do==='scope'&&a.idx==='0')readonly(host,d,caption,stationName,group);
   return
  }
  if(a.jump!=null)focus(+a.jump);
  else if(a.section!=null){zoom=1;zoomBook(host,zoom,null,+a.section)}
  else{zoom=a.zoom==='0'?1:Math.max(1,Math.min(5,zoom+Number(a.zoom)*0.5));zoomBook(host,zoom)}
 };
 for(const owner of host.querySelectorAll('[data-owner]')){
  const item=entries[Number(owner.dataset.owner)];
  for(const term of owner.querySelectorAll('[data-pos]')){
   const t=item.obj.rows[+term.dataset.row].terminals[+term.dataset.pos-1];
   term.removeAttribute('role');term.removeAttribute('tabindex');term.style.cursor='help';
   const detail=[t.number,t.status,t.conductorStyle==='OPEN'?'No conductor':t.conductorStyle,t.particular,t.lowerParticular,t.locationBox,t.locationTerminal,t.remarks].filter(Boolean).join(' · ');
   term.setAttribute('aria-label',detail);term.querySelector('title').textContent=detail
  }
 }
 return true
}
window.CTRSHEETS=Object.freeze({banner,otherEnds,endSlots,ranges,nextNumber,summaryText,rackCode,navigation,expandButton,toggleFocus,printPages,orderedRacks,objects,mapRows,count,label,fromBeld,view,pages,chunks,readonly,esc,pending,orderedEnds,groups,book,zoomBook,focusScale,vector});
})();

