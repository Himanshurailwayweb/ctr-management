/* Station drawing import. It stages choices outside the live data model. */
(()=>{
'use strict';
// Corrections only operate on uncommitted, scanned drawings. IDs keep all bracket endpoints stable.
function adjustStrip(items,index,line,action,confirmChange=window.confirm.bind(window)){
 const item=items[index],obj=item?.obj;
 if(!obj||item.known||item.duplicate||!Number.isInteger(line)||line<1||line>=obj.rows.length)throw Error('Select a detected row below the first.');
 const a=obj.rows[line-1],b=obj.rows[line];
 if(action==='split'){
  if(items[index+1]?.merge)throw Error('Uncheck Continue previous drawing on the next sheet first.');
  const group=obj.rows.slice(line);
  const ids=new Set(group.flatMap(r=>r.terminals.map(t=>t.id)));
  const links=obj.connections||[];
  if(links.some(c=>ids.has(c.fromTerminalId)!==ids.has(c.toTerminalId)))throw Error('A connection crosses these rows. Keep them in the same drawing.');
  const part={...obj,id:crypto.randomUUID(),name:obj.name.slice(0,55)+' · '+(line+1),rows:group,
   connections:links.filter(c=>ids.has(c.fromTerminalId)),importKey:obj.importKey+'-split-'+line};
  let n=1;
  while(items.some(t=>t.obj.name===part.name))part.name=obj.name.slice(0,50)+' · '+(line+1)+' ('+(++n)+')';
  obj.rows.splice(line);obj.connections=links.filter(c=>!ids.has(c.fromTerminalId));
  items.splice(index+1,0,{...item,obj:part,merge:false,end:''});
  return index+1
 }
 if(action!=='join')throw Error('Select a row action.');
 const points=a.terminals.concat(b.terminals);
 if(points.length>256)throw Error('A row can have up to 256 terminals.');
 const seen=new Set(),duplicates=[];
 for(const t of points){
  const k=String(t.number).trim().toUpperCase().replace(/^0+(?=\d)/,'');
  if(seen.has(k))duplicates.push(t);
  seen.add(k)
 }
 const msg='Continue row '+a.label+' with '+b.label+' ('+points.length+' terminals)?'+(duplicates.length?'\nRepeated numbers found. Use provisional numbering for repeated positions and verify against the source.':'');
 if(!confirmChange(msg))return index;
 let number=a.terminals.length+1;
 for(const t of duplicates){
  while(seen.has(String(number)))number++;
  t.number=String(number).padStart(2,'0');t.unverifiedNumber=true;seen.add(String(number++))
 }
 a.segments=[...CTRSHEETS.ranges(a.terminals.length,a.segments),...CTRSHEETS.ranges(b.terminals.length,b.segments)];
 a.terminals=points;obj.rows.splice(line,1);
 return index
}

function begin({station,beld,existing,ends,apply,source='all'}){
 if(document.getElementById('ctrGenerator'))return;
 const sh=CTRSHEETS,E=sh.esc;
 const dialog=document.createElement('dialog');
 dialog.id='ctrGenerator';dialog.className='cd';dialog.setAttribute('aria-label','CTR Generator');
 document.body.append(dialog);
 let job=null,items=[],index=0,report;
 const formats={all:['All files','.pdf,.jpg,.jpeg,.png,.webp,.dxf'],pdf:['PDF','.pdf'],image:['Image','.jpg,.jpeg,.png,.webp'],cad:['CAD','.dxf']};
 if(!Object.hasOwn(formats,source))source='all';
 const find=s=>dialog.querySelector(s);
 const btn=(key,title,style='')=>'<button type="button" data-op="'+key+'" class="'+style+'">'+E(title)+'</button>';
 const header=()=>'<div class="cd-line gen-title"><h2>CTR Generator</h2><small>'+E(station)+'</small><span></span>'+btn('close','Close')+'</div>';
 function alertBox(msg){
  const b=find('.gen-error');if(b){b.textContent=msg;b.hidden=false;b.scrollIntoView({block:'nearest'})}
 }
 function reset(){
  job?.abort();job=null;items=[];index=0;
  dialog.classList.remove('gen-wide');
  dialog.innerHTML=header()+
   '<form id="genStart"><div class="gen-tabs">'+Object.entries(formats).map(([k,[name]])=>'<button type="button" data-type="'+k+'" aria-pressed="'+(source===k)+'">'+name+'</button>').join('')+'</div>'+
   '<label class="gen-drop">Choose or drop drawings here<input type="file" accept="'+formats[source][1]+'" multiple required><small>'+formats[source][1].replaceAll('.','').replaceAll(',', ' · ').toUpperCase()+'</small></label>'+
   '<small>'+(['cad','all'].includes(source)?'Use ASCII DXF for CAD. Export DWG to DXF or PDF. ':'')+'Files stay on this device.</small>'+
   '<details><summary>Scan settings</summary><div class="cd-fields">'+
   '<label '+(['image','cad'].includes(source)?'hidden':'')+'>PDF pages<input name="pages" placeholder="All pages or 1–3, 5"></label>'+
   '<label>Drawing<select name="kind"><option value="auto">Auto</option><option value="rack">Station racks</option><option value="box">Location boxes</option></select></label>'+
   '<label>Rotate<select name="turn"><option value="">Auto</option><option value="0">0°</option><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select></label>'+
   '<label>Scanned text<select name="ocr"><option value="yes">Read labels</option><option value="no">Symbols only</option></select></label></div></details>'+
   '<p class="gen-error cd-warn" hidden role="alert"></p><div class="cd-line"><span></span><button type="submit" class="cd-primary">Generate preview</button></div></form>';
  const drop=find('.gen-drop'),fileInput=find('input[type=file]');
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('gen-over')};
  drop.ondragleave=()=>drop.classList.remove('gen-over');
  drop.ondrop=e=>{
   e.preventDefault();drop.classList.remove('gen-over');
   if(e.dataTransfer?.files.length)fileInput.files=e.dataTransfer.files
  };
  find('form').onsubmit=async e=>{
   e.preventDefault();
   const f=e.currentTarget.elements,files=Array.from(find('input[type=file]').files);
   if(!files.length)return;
   if(!window.isSecureContext||!window.crypto?.subtle||!window.crypto?.randomUUID){
    alertBox('Open the site with HTTPS or localhost to read drawings.');return
   }
   if(files.length>8){alertBox('Select up to eight files at once.');return}
   const config={source,beld,kind:f.kind.value,angle:f.turn.value===''?null:+f.turn.value,ocr:f.ocr.value==='yes',range:f.pages.value.trim().replace(/[–—]/g,'-')};
   const run=job=new AbortController();
   dialog.innerHTML=header()+'<progress></progress><p role="status"></p>'+btn('back','Cancel');
   try{
    const result=await CTRRecognise.scanFiles(files,config,t=>{if(job===run)find('p').textContent=t},run.signal);
    if(job!==run)return;
    items=result.items;
    if(!items.length)throw Error('No rows found. Use a clear, straight drawing with at least four connected terminal pairs per strip or change rotation. Your draft is unchanged.');
    const names=new Set(existing.map(e=>e.obj.name.toUpperCase()));
    for(const item of items){
     item.duplicate=existing.some(e=>e.obj.id===item.obj.id||item.obj.importKey&&(e.obj.importKey===item.obj.importKey||e.obj.importKeys?.includes(item.obj.importKey)));
     item.include=!item.duplicate;item.end='';
     let base=item.obj.name,n=1;
     if(!item.known&&!item.duplicate)while(names.has(item.obj.name.toUpperCase()))item.obj.name=base+' ('+(++n)+')';
     names.add(item.obj.name.toUpperCase())
    }
    job=null;report={missed:result.missed,warnings:result.warnings};review(report)
   }catch(ex){
    if(job!==run)return;
    reset();alertBox(ex.name==='PasswordException'?'Unlock this PDF first.':ex.message||'Unable to read this drawing.')
   }
  }
 }
 function review({missed,warnings},selectedIndex=0){
  dialog.classList.add('gen-wide');
  const problems=missed.map(m=>'No rows · '+m).concat(warnings);
  const known=items.some(x=>x.known);
  dialog.innerHTML=header()+
   '<div class="gen-status"><strong>Review draft</strong> · '+(known?'Matched BELD files use the saved transcription. ':'')+'Verify counts, labels, fuses and links before use.</div>'+
   (problems.length?'<details class="cd-warn" open><summary>'+missed.length+' skipped pages · '+warnings.length+' warnings</summary><div class="gen-issues">'+problems.map(E).join('<br>')+'</div></details>':'')+
   '<div class="gen-grid"><div class="gen-list"></div><div class="gen-sample"></div></div>'+
   '<p class="gen-error cd-warn" hidden role="alert"></p><div class="cd-line gen-end">'+btn('back','Change files')+
   '<small id="genTotals"></small><span></span>'+btn('apply','Add to draft','cd-primary')+'</div>';
  find('.gen-list').innerHTML=items.map((item,i)=>'<div class="gen-choice"><input type="checkbox" data-index="'+i+'" aria-label="Include '+E(item.obj.name)+'" '+(item.duplicate?'disabled':item.include?'checked':'')+'><button type="button" data-show="'+i+'"><b>'+E(item.obj.name)+'</b><small>'+E(item.duplicate?'Already in station':item.src)+'</small></button></div>').join('');
  find('.gen-list').onchange=e=>{items[+e.target.dataset.index].include=e.target.checked;totals()};
  sample(selectedIndex)
 }
 function totals(){
  const selected=items.filter(x=>x.include),n=selected.filter(x=>x.kind==='rack'&&!x.merge).length;
  find('#genTotals').textContent=n+' racks · '+selected.filter(x=>x.kind==='box'&&!x.merge).length+' boxes · '+selected.reduce((v,x)=>v+sh.count(x.obj),0)+' terminals';
  find('[data-op=apply]').disabled=!selected.length
 }
 function sample(i){
  index=i;
  const item=items[index],obj=item.obj;
  dialog.querySelectorAll('[data-show]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.show===i)));
  const sample=find('.gen-sample');
  const points=obj.rows.flatMap(r=>r.terminals),unread=points.filter(t=>t.unverifiedNumber).length,estimated=points.filter(t=>t.inferred).length;
  const checks=[unread?unread+' provisional numbers':'',estimated?estimated+' inferred positions':'',obj.rows.some(r=>r.label.includes('?'))?'Confirm row names':''].filter(Boolean);
  const rowEditor=item.known||item.duplicate?'':'<details class="gen-labels" '+(obj.rows.some(r=>r.label.includes('?'))?'open':'')+'><summary>Edit rows &amp; split drawings</summary><div class="gen-strips">'+obj.rows.map((r,j)=>
   '<div><label>Row '+(j+1)+'<input maxlength="8" data-line-index="'+j+'" value="'+E(r.label)+'"></label><small>'+r.terminals.length+' terminals</small>'+
   (j?'<button type="button" data-fix="join" data-line="'+j+'" title="Append these terminals to the row above">Join above</button><button type="button" data-fix="split" data-line="'+j+'" title="Start another rack or box at this row">Split here</button>':'')+'</div>').join('')+'</div></details>';
  sample.innerHTML='<div class="gen-fields"><label>Name<input name="owner" value="'+E(obj.name)+'" maxlength="70" '+(item.known?'readonly':'')+'></label>'+
   '<label>Drawing<select name="kind" '+(item.known?'disabled':'')+'><option value="rack">Rack</option><option value="box">Location box</option></select></label>'+
   '<label class="gen-end-label">End<select name="end"><option value="">Unassigned</option>'+ends.map(e=>'<option value="'+E(e.id)+'">'+E(e.name)+'</option>').join('')+'</select></label></div>'+
   (i&&!item.known&&!items[i-1].known?'<label class="gen-join"><input type="checkbox" name="merge" '+(item.merge?'checked':'')+'> Continue previous drawing</label>':'')+
   '<p>'+E(sh.summaryText(obj))+' · '+obj.connections.length+' connections · '+obj.rows.flatMap(r=>r.terminals).filter(t=>t.conductorStyle==='FUSE').length+' fuses</p>'+
   (checks.length?'<div class="cd-warn">'+E(checks.join(' · '))+'</div>':'')+rowEditor+'<details class="gen-original"><summary>Source · '+E(item.src)+'</summary>'+item.images.map(src=>'<img alt="Source drawing" title="Click to zoom" src="'+E(src)+'">').join('')+'</details>'+
   '<div class="cd-paper gen-sheet">'+sh.view({obj,end:null},false,false)+'</div>';
  sample.scrollTop=0;
  for(const img of sample.querySelectorAll('.gen-original img'))img.onclick=()=>img.classList.toggle('gen-large');
  for(const el of sample.querySelectorAll('.gen-sheet .term')){el.removeAttribute('role');el.removeAttribute('tabindex')}
  const field=k=>sample.querySelector('[name="'+k+'"]'),join=field('merge');
  field('owner').oninput=e=>{obj.name=e.target.value;find('[data-show="'+index+'"] b').textContent=obj.name};
  field('kind').value=item.kind;field('end').value=item.end;
  field('kind').onchange=e=>{item.kind=e.target.value;sampleRefresh()};
  field('end').onchange=e=>{item.end=e.target.value};
  if(join)join.onchange=e=>{item.merge=e.target.checked;sampleRefresh()};
  function sampleRefresh(){
   sample.querySelector('.gen-fields').hidden=!!item.merge;
   sample.querySelector('.gen-end-label').hidden=item.kind!=='box';
   totals()
  }
  sample.querySelectorAll('[data-line-index]').forEach(input=>input.onchange=()=>{
   obj.rows[+input.dataset.lineIndex].label=input.value.trim().toUpperCase();
   sample.querySelector('.gen-sheet').innerHTML=sh.view({obj,end:null},false,false)
  });
  sampleRefresh()
 }
 function commit(){
  const batch=[];let last=null;
  for(const item of items){
   if(!item.include||item.duplicate){last=null;continue}
   const obj=structuredClone(item.obj);
   if(item.merge){
    if(!last||last.known)throw Error('Include the previous sheet before continuing it.');
    last.obj.rows.push(...obj.rows);last.obj.connections.push(...obj.connections);last.obj.importKeys.push(obj.importKey)
   }else{
    obj.name=obj.name.trim();
    if(!obj.name)throw Error('Enter the drawing name for '+item.src);
    if(!item.known)obj.importKeys=[obj.importKey];
    last={obj,kind:item.kind,end:item.end,known:item.known};batch.push(last)
   }
  }
  for(const {obj} of batch){
   const labels=new Set();
   for(const row of obj.rows){
    if(!row.label)throw Error('Enter missing row names in '+obj.name);
    if(labels.has(row.label)){
     let k=labels.size+1;
     while(labels.has('?'+k+'R'))k++;
     row.label='?'+k+'R'
    }
    labels.add(row.label)
   }
  }
  if(!batch.length)return;
  apply(batch);dialog.close()
 }
 dialog.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.fix){
   try{review(report,adjustStrip(items,index,+b.dataset.line,b.dataset.fix))}
   catch(err){alertBox(err.message)}
   return
  }
  if(b.dataset.type){if(source!==b.dataset.type){source=b.dataset.type;reset()}return}
  if(b.dataset.show!=null){sample(+b.dataset.show);return}
  switch(b.dataset.op){
   case 'back':reset();break;
   case 'close':dialog.close();break;
   case 'apply':try{commit()}catch(err){alertBox(err.message)}break
  }
 };
 dialog.onclose=()=>{job?.abort();items=[];dialog.remove()};
 reset();dialog.showModal()
}
window.CTRGenerator=Object.freeze({begin,adjustStrip});
})();

