/* Station workspace. Shared model, saved with station.js, including alteration drafts. */
(()=>{
'use strict';
const sh=window.CTRSHEETS, {esc:E,objects,count,pending}=sh;
const by=id=>document.getElementById(id),host=by('ctrDesk'),modal=by('deskForm');
if(!host||!modal)return;
const data=()=>({stationCtrRacks,connectedEnds}), here=()=>objects(data());
const loopback=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
let station,active='',zoom=1,dirty=false,changes=[],empty=false,started=false,loading=false,stamp='';
const editable=()=>stationDrawingReady&&canEditCurrentStationDraft()&&!draftSaving&&!alterationSubmitBusy&&document.body.dataset.ctrLoad==='ready';
const isBeld=()=>station?.station_code?.trim().toUpperCase()==='BELD'&&station.id===currentStationId&&/jabalpur|^jbp$/i.test(station.division||'');
const pristine=()=>{
 const rack=stationCtrRacks[0],r=rack?.rows?.[0];
 return stationCtrRacks.length===1&&!connectedEnds.length&&rack?.name==='K1'&&!rack.connections?.length&&!rack.fuseDetails?.length&&rack.rows.length===1&&r.label==='A'&&r.terminals.length===12&&r.terminals.every((t,j)=>t.status==='SPARE'&&t.conductorStyle==='STRAIGHT'&&!t.particular&&!t.locationBox&&!t.locationTerminal&&!t.remarks&&Number(t.number)===j+1)
};
const eligible=()=>editable()&&empty&&pristine()&&!isAlterationMode&&currentStationWorkflowStatus==='INITIAL_SETUP'&&Number(station.current_version||0)===0;
const pendingEnds=()=>connectedEnds.some(e=>e.name===pending&&e.locations.length);
const hasReview=()=>pendingEnds()||here().some(e=>e.obj.reviewStatus);
// Link review work to the live model. Never mark drawings in bulk.
function needsCheck({obj,end}){
 return end?.name===pending || !!obj.reviewStatus;
}
function reviewButton(entries){
 const left=entries.filter(needsCheck).length;
 if(!left&&!entries.some(e=>e.obj.sourceCheckedAt))return '';
 return btn('reviewList',left?'Review · '+left+' left':'Review complete',left?'cd-review-open':'cd-review-done',
   'title="Open the drawing checklist"');
}
function reviewList(){
 const items=here(),left=items.filter(needsCheck),missing=items.filter(e=>e.end?.name===pending);
 const rows=items.map((entry,i)=>{
  const {obj,end}=entry;
  const issues=sh.mapRows(obj).issues;
  const unknown=obj.rows.filter(r=>String(r.label||'').includes('?')).length;
  const notes=obj.rows.filter(r=>r.reviewNote).length;
  const info=[end?.name===pending?'Choose end':end?.name||'Station',
   count(obj)+' terminals',issues.length?'Check connections':'',unknown?'Check row names':'',
   notes&&needsCheck(entry)?notes+' source note'+(notes===1?'':'s'):''].filter(Boolean).join(' · ');
  return '<button type="button" class="cd-review-item" data-do="pick" data-idx="'+i+'"><span><b>'+E(obj.name)+'</b><small>'+E(info)+'</small></span>'+
    (needsCheck(entry)?'<strong>Review →</strong>':obj.sourceCheckedAt?'<em>Checked</em>':'Open')+'</button>'
 });
 const countLeft=left.length;
 const next=items.findIndex(e=>needsCheck(e)&&e.end?.name!==pending);
 const action=next>=0?btn('pick','Next drawing →','cd-primary','data-idx="'+next+'"'):'';
 const assign=missing.length&&editable()?btn('assign','Assign boxes · '+missing.length):'';
 open('Drawing review','<div class="cd-line cd-review-head"><b>'+countLeft+' of '+items.length+' left</b><span></span>'+assign+action+'</div>'+
  (countLeft?'<p>Compare each imported drawing with its source before choosing Mark checked.</p>':'')+
  '<div class="cd-review-list">'+rows.join('')+'</div>')
}
// A source check covers only the particular drawing and end that were checked.
// Approved historical checks are not new review tasks in an alteration.
function checkedItems(){
 const records=new Map();
 if(!isAlterationMode)for(const {obj,end} of here()){
  if(obj.sourceCheckedAt&&!obj.reviewStatus)
   records.set(obj,JSON.stringify([end?.id,end?.name,obj]))
 }
 return records
}
function invalidateChanged(records){
 let changed=false;
 for(const {obj,end} of here()){
  if(!records.has(obj)||records.get(obj)===JSON.stringify([end?.id,end?.name,obj]))continue;
  delete obj.sourceCheckedAt;
  obj.reviewStatus='Edited after source check';
  for(const r of obj.rows)r.reviewed=false;
  changed=true
 }
 return changed
}

function checkSheet(){
 const {obj,end}=current();
 if(!obj.reviewStatus)return;
 if(end?.name===pending){assignBoxes();return}
 if(obj.rows.some(r=>r.label.includes('?')))throw Error('Verify unknown row labels against the original and use Edit row first.');
 if(sh.mapRows(obj).issues.length)throw Error('Repair missing connection endpoints first.');
 if(!confirm('Mark '+obj.name+' as checked? Confirm that you compared all rows, numbers, upper and lower labels, circuits, destinations, individual cable cores and statuses against the source. This does not approve the CTR.'))return;
 update(()=>{
   obj.reviewStatus=null;obj.sourceCheckedAt=new Date().toISOString();
   for(const row of obj.rows){row.reviewed=true;for(const t of row.terminals)t.needsReview=false}
 })
}
const ref=o=>o.id||o;
const current=()=>here().find(({obj})=>ref(obj)===active)||here()[0];
const btn=(key,text,cl='',attrs='')=>`<button type="button" class="${cl}" data-do="${key}" ${attrs}>${E(text)}</button>`;
const opt=(id,v,sel)=>`<option value="${E(id)}" ${sel===id?'selected':''}>${E(v)}</option>`;
const input=(name,label,value='',attrs='',cls='')=>`<label class="${cls}">${E(label)}<input name="${name}" value="${E(value)}" ${attrs}></label>`;
const select=(name,label,list,sel)=>`<label>${E(label)}<select name="${name}">${list.map(v=>Array.isArray(v)?opt(v[0],v[1],sel):opt(v,v,sel)).join('')}</select></label>`;
const intAttrs='type="number" min="1" max="256" required';
const key=s=>String(s||'').trim().toUpperCase();
function checkName(arr,name,attr='name',self=null){
 if(!name)throw Error('Enter a name.');
 if(arr.some(x=>x!==self&&key(x[attr])===key(name)))throw Error('This name is already used here.');
}
function uniqueRow(o){let i=0;while(o.rows.some(r=>key(r.label)===getRowLabel(i)))i++;return getRowLabel(i)}
function resetScroll(){zoom=1;const p=by('deskCanvas');if(p){p.scrollTop=0;p.scrollLeft=0}}
function sync(){
 if(!station||!stationDrawingReady||document.body.dataset.ctrLoad!=='ready')return;
 const next=[document.body.dataset.stationEditMode,canEditCurrentStationDraft(),isAlterationMode,currentStationWorkflowStatus].join('/');
 if(stamp===next)return;
 stamp=next;
 if(!started){empty=by('draftSaveStatus').textContent.trim()==='No saved draft yet';started=true}
 document.body.classList.add('cd-mode');
 if(!editable()&&modal.open)modal.close();
 render()
}
function nextRack(){
 return 1+stationCtrRacks.reduce((max,r)=>Math.max(max,sh.rackCode(r)?.number||0),0)
}
// Keep station-level navigation separate from the selected object and from
// the saved draft. All edit actions still receive global owner indices.
let scopeId=null;
const selectedEnd=()=>connectedEnds.find(e=>ref(e)===scopeId)||null;
function switchEnd(end){
 if(end&&!connectedEnds.includes(end))return;
 scopeId=end?ref(end):null;
 const entry=here().find(x=>x.end===end);
 active=entry?ref(entry.obj):'';
 resetScroll();render()
}
function addEnd(name,slot){
 if(!name||key(name)===key(pending))throw Error('Choose a connected end name.');
 checkName(connectedEnds,name);
 const end=createConnectedEnd();
 end.name=name;
 const slots=sh.endSlots(data());
 const target=slot||(!slots[0]?1:!slots[1]?2:0);
 if(target===1&&slots[1]&&!slots[0]){
  connectedEnds.splice(connectedEnds.indexOf(slots[1]),0,end)
 }else connectedEnds.push(end);
 if(target)end.drawingSlot=target;
 return end
}
function removeEmptyEnd(end){
 if(!end||end.name===pending||end.locations.length)return '';
 return btn('dropEnd','Remove empty end','cd-red','data-idx="'+connectedEnds.indexOf(end)+'"')
}
function slotAction(slot,editName){
 if(![0,1,2].includes(slot))return;
 if(!slot){switchEnd(null);return}
 const end=sh.endSlots(data())[slot-1];
 if(end&&!editName){switchEnd(end);return}
 if(!editable()||loading)return;
 const suggestions=isBeld()?'<datalist id="cdEndNames"><option>GPC</option><option>KKB</option></datalist>':'';
 open('End '+slot,input('name','End name',end?.name||'','required maxlength="65" list="cdEndNames" placeholder="Enter end name"')+suggestions+removeEmptyEnd(end),get=>{
  const name=get('name');
  if(sh.endSlots(data())[slot-1]!==end)throw Error('Reopen this end.');
  if(!name||key(name)===key(pending))throw Error('Choose a connected end name.');
  checkName(connectedEnds,name,'name',end);
  if(end&&name===end.name){modal.close();switchEnd(end);return}
  update(()=>{
   const chosen=end||addEnd(name,slot);
   chosen.name=name;scopeId=ref(chosen);active='';resetScroll()
  })
 },end?'Rename end':'Create end')
}


const mayImport=()=>!isAlterationMode&&Number(station?.current_version||0)===0;
function startGenerator(source='all'){
 if(!mayImport()||!editable()||loading)return;
 hideHint();
 const snapshot=stationDrawingKey(),stationId=station.id,initial=eligible();
 const existing=initial?[]:here(),ends=connectedEnds.filter(e=>e.name!==pending);
 CTRGenerator.begin({source,station:station.station_name,beld:isBeld(),existing,ends,apply:batch=>{
  if(!editable()||loading||stationId!==currentStationId||stationDrawingKey()!==snapshot||initial!==eligible())
   throw Error('The station changed. Close the generator and select the drawing again.');
  if(initial&&!batch.some(e=>e.kind==='rack'))throw Error('Include the station CTR drawing as well, or set up the first rack before adding boxes.');
  const all=new Set(existing.map(e=>e.obj.id)),names=new Set(existing.map(e=>(e.end?'box':'rack')+':'+key(e.obj.name)));
  for(const entry of batch){
   const {kind,obj}=entry,name=kind+':'+key(obj.name);
   if(all.has(obj.id)||names.has(name))throw Error('Duplicate drawing · '+obj.name+'. Deselect it or change the new name.');
   if(!obj.rows.length||obj.rows.some(r=>!r.terminals.length||r.terminals.length>256)||sh.mapRows(obj).issues.length)
    throw Error('Check rows and connection endpoints in '+obj.name);
   if(kind==='box'&&entry.end&&!ends.some(e=>e.id===entry.end))throw Error('Choose the connected end again.');
   all.add(obj.id);names.add(name)
  }
  update(()=>{
   if(initial)stationCtrRacks.length=0;
   for(const {kind,obj,end} of batch){
    if(kind==='rack'){
     obj.autoNumber=getNextRackNumber(stationCtrRacks);
     stationCtrRacks.push(obj)
    }else{
     let target=end?ends.find(e=>e.id===end):connectedEnds.find(e=>e.name===pending);
     if(!target){
      target=createConnectedEnd();target.name=pending;connectedEnds.push(target)
     }
     obj.autoNumber=getNextLocationNumber(target);target.locations.push(obj)
    }
   }
   const entries=here(),first=entries.find(e=>batch.some(b=>b.obj===e.obj));
   active=ref(first.obj);scopeId=first.end?ref(first.end):null;resetScroll()
  });
  pick(current())
 }})
}
// Row actions operate on the displayed row. A column is the same physical
// position in every row of this rack or box, even with custom terminal numbers.
function quickConductor(i,action){
 const obj=current().obj,row=obj.rows[i];
 if(!row)throw Error('Choose a row.');
 const remove=action==='REMOVE';
 const styles=[['STRAIGHT','Straight conductor'],['FUSE','Fuse'],['OPEN','Remove conductor']];
 const choice=remove?select('mode','Remove',[['OPEN','Conductor only'],['TERMINAL','Terminal and conductor'],['ROW','Whole row']],'OPEN'):select('mode','Type',styles,action);
 const columns=[['POINT','One terminal'],['RANGE','Range in this row'],['COLUMN','Same column in all rows'],['ALL','All of this row']];
 const field=(n,label,v)=>'<label>'+label+'<select name="'+n+'">'+terminalOptions(row,v)+'</select></label>';
 const title=obj.name+' / Row '+row.label;
 open((remove?'Remove':'Conductor')+' · '+title,
  '<div class="cd-fields">'+choice+select('where','Apply to',columns,'POINT')+
  field('from','Terminal',1)+field('until','Through',row.terminals.length)+'</div><div class="cd-tile" id="quickSummary"></div>',get=>{
   requireSameDrawing(obj);
   if(obj.rows[i]!==row)throw Error('Select this row again.');
   const mode=get('mode'),where=get('where'),first=+get('from')-1,last=+get('until')-1;
   if(mode==='ROW'){deleteDrawingItem(obj,{hot:'row',row:i});return}
   if(!['OPEN','FUSE','STRAIGHT','TERMINAL'].includes(mode)||!columns.some(c=>c[0]===where))throw Error('Choose an action.');
   if(!row.terminals[first]||where==='RANGE'&&(!row.terminals[last]||last<first))throw Error('Choose a valid terminal range.');
   const positions=where==='RANGE'?Array.from({length:last-first+1},(_,k)=>[i,k+first]):where==='ALL'?row.terminals.map((t,k)=>[i,k]):
    where==='COLUMN'?obj.rows.map((r,j)=>[j,first]):[[i,first]];
   if(positions.some(([j,k])=>!obj.rows[j].terminals[k]))throw Error('Not every row has this column. Choose a smaller column or a single row.');
   if(mode==='TERMINAL'){
    if(where==='ALL'){deleteDrawingItem(obj,{hot:'row',row:i});return}
    if(positions.length===1){deleteDrawingItem(obj,{hot:'terminal',row:i,pos:first+1});return}
    if(where==='RANGE'&&positions.length===row.terminals.length)throw Error('Use Whole row to remove all terminals.');
    const plans=positions.slice().reverse().map(([j,k])=>deletionPlan(obj,{hot:'terminal',row:j,pos:k+1}));
    const before=(obj.connections||[]).length;
    const affected=new Set();
    const ids=sh.mapRows(obj).ids;
    for(const c of obj.connections||[]){
     const f=ids.get(c.fromTerminalId),t=ids.get(c.toTerminalId);
     if(positions.some(([j,k])=>f?.j===j&&f.n===k+1||t?.j===j&&t.n===k+1||f?.j===j&&t?.j===j&&Math.min(f.n,t.n)<=k+1&&Math.max(f.n,t.n)>=k+1))affected.add(c)
    }
    if(!confirm('Delete '+positions.length+' terminals in '+title+' ('+(where==='COLUMN'?'column '+(first+1)+' across all rows':'positions '+(first+1)+'–'+(last+1))+') and '+affected.size+' linked connections? Other numbers stay unchanged.'))return;
    update(()=>{
     for(const plan of plans)plan.run();
     if(affected.size)obj.connections=obj.connections.filter(c=>!affected.has(c));
     if(before-(obj.connections||[]).length!==affected.size||sh.mapRows(obj).issues.length)throw Error('Connection mismatch. Change one terminal at a time.')
    },obj);return
   }
   if((mode==='OPEN'||positions.length>1)&&!confirm('Apply '+styles.find(a=>a[0]===mode)[1]+' to '+positions.length+' position(s) in '+title+'? Terminal numbers and connections stay in place.'))return;
   update(()=>{for(const [j,k] of positions)obj.rows[j].terminals[k].conductorStyle=mode},obj)
  },remove?'Continue':'Apply');
 const fieldBy=name=>modal.querySelector('[name='+name+']');
 function refresh(){
  const mode=fieldBy('mode').value,where=fieldBy('where').value,at=+fieldBy('from').value-1;
  const t=row.terminals[at]||row.terminals[0];
  fieldBy('where').closest('label').hidden=mode==='ROW';
  fieldBy('until').closest('label').hidden=mode==='ROW'||where!=='RANGE';
  fieldBy('from').closest('label').hidden=mode==='ROW'||where==='ALL';
  modal.querySelector('#quickSummary').textContent=mode==='ROW'?'Delete this row and its connections.':
   (where==='COLUMN'?'Column '+(at+1)+' · '+obj.rows.length+' rows':where==='ALL'?row.terminals.length+' terminals':row.label+' / '+t.number+' · '+t.conductorStyle)+
   (mode==='OPEN'?' · Keep terminal points, labels and links.':mode==='TERMINAL'?' · Linked connections will also be removed.':'')
 }
 for(const name of ['mode','where','from','until'])fieldBy(name).onchange=refresh;
 refresh()
}


function render(){
 hideHint();
 if(!started)return;
 const entries=here(),entry=current(),edit=editable(),init=eligible();
 const prev=by('deskCanvas'),top=prev?.scrollTop||0,left=prev?.scrollLeft||0;
 host.hidden=false;
 const beld=init&&isBeld(),ready=entry&&!init;
 const first=`<div class="cd-empty">
   <h2>${beld?'Belkheda · Start the station CTR':'Create the first rack'}</h2>
   <p>${beld?'4 racks · 28 unassigned boxes':'Choose the number of rows and terminals.'}</p>
   <div class="cd-line cd-file-options" role="group" aria-label="Generate CTR from a drawing">
    <strong>CTR Generator</strong>
    ${btn('generate','PDF','cd-generator-file','data-source="pdf" '+(loading?'disabled':''))}
    ${btn('generate','Image','cd-generator-file','data-source="image" '+(loading?'disabled':''))}
    ${btn('generate','CAD (DXF)','cd-generator-file','data-source="cad" '+(loading?'disabled':''))}
   </div>
   <div class="cd-line">${beld?btn('import',loading?'Loading…':'Load BELD drawing','cd-primary',loading?'disabled':''):''}
   ${btn('start',beld?'Start from scratch':'Set up first rack',beld?'':'cd-primary','data-source="manual" '+(loading?'disabled':''))}</div>
   <div id="deskImport" aria-live="polite"></div></div>`;
 const actions=edit&&ready?
  btn('undo','Undo','',(changes.length?'':'hidden ')+'title="Undo the last unsaved change"')+
  btn('save','Save Draft','cd-primary'):'';
 const scope=selectedEnd();scopeId=scope?ref(scope):null;
 const heading='<div class="cd-line cd-header"><div class="cd-heading"><h2>'+E(station.station_name)+' · CTR</h2><small class="cd-build">CTR Editor V7</small></div><span></span>'+
  (edit?'<small class="cd-dirty" role="status" '+(dirty?'':'hidden')+'>Unsaved</small>':'')+
  actions+'</div>';
 document.body.classList.toggle('cd-setup',!!init);
 if(init){if(host.classList.contains('cd-focus'))sh.toggleFocus(host);host.innerHTML=heading+first;return}
 const tabs=sh.banner(data(),scope,edit);
 const selected=entries.filter(e=>e.end===scope);
 const addHere=!edit?'':!scope?btn('rack','+ Add K'+nextRack()+' rack'):scope.name===pending?'':btn('box','+ Location box');
 const assign=edit&&pendingEnds()?btn('assign','Assign boxes'):'';
 const structure=edit?btn('organise','Racks & ends')+addHere:'';
 const review=reviewButton(entries)+sh.otherEnds(data(),scope)+assign;
 const generator=(edit&&mayImport()?btn('generate','CTR Generator','cd-generator',loading?'disabled':''):'');
 const banner=tabs+((structure||review||generator)?'<div class="cd-groups">'+
  (structure||generator?'<div class="cd-cluster" role="group" aria-label="Drawing setup">'+generator+structure+'</div>':'')+
  (review?'<div class="cd-cluster" role="group" aria-label="Review and assignments">'+review+'</div>':'')+'</div>':'');
 if(!selected.length){
  host.innerHTML=heading+banner+'<div class="cd-empty"><h3>'+E(scope?.name||'Station')+'</h3><p>'+(scope?'No location boxes':'No racks')+'</p><div class="cd-line">'+(host.classList.contains('cd-focus')?sh.expandButton(host):'')+'</div></div>';
  const exit=host.querySelector('[data-expand]');if(exit)exit.onclick=()=>sh.toggleFocus(host);
  return
 }
 active=ref((selected.find(e=>ref(e.obj)===active)||selected[0]).obj);
 const tools=item=>edit?
  (item.obj.reviewStatus?btn('check','Mark checked'):'')+
  '<div class="cd-actions" role="group" aria-label="Edit '+E(item.obj.name)+'">'+
  btn('editTerminal','Edit Terminal','cd-primary')+
  btn('append','+ Add Terminal')+'<i class="cd-sep" aria-hidden="true"></i>'+btn('row','+ Add Terminal Row')+
  btn('column','+ Add Terminal Column')+'<i class="cd-sep" aria-hidden="true"></i>'+btn('link','+ Add Connection')+
  '<span class="cd-live-action" aria-hidden="true"></span></div>':'<small>Read only</small>';
 const book=sh.book(entries,{edit,scope,local:isBeld()&&loopback,tools,title:station.station_name+' · Station CTR'});
 host.innerHTML=heading+banner+'<div class="cd-line cd-toolbar">'+book.pick+btn('find','Find terminal')+
  '<span></span><div class="cd-line cd-zoom">'+btn('minus','−','','aria-label="Zoom out"')+btn('fit','Fit')+btn('plus','+','','aria-label="Zoom in"')+sh.expandButton(host)+
  '</div></div>'+book.paper;
 const pane=by('deskCanvas');
 by('deskWidth').style.width=zoom*100+'%';pane.scrollTop=top;pane.scrollLeft=left;
 sh.navigation(host,i=>pick(entries[i]))
}
function resize(){if(by('deskWidth'))by('deskWidth').style.width=zoom*100+'%'}
function pick(entry){
 if(!entry)return;
 const entries=here(),index=entries.findIndex(x=>x.obj===entry.obj);
 if(index<0)return;
 active=ref(entry.obj);zoom=sh.focusScale(entries,index);
 if(selectedEnd()!==entry.end){scopeId=entry.end?ref(entry.end):null;render()}
 sh.zoomBook(host,zoom,index)
}

function terminalOptions(row,chosen=1){
 const items=row?.terminals||[],seen=new Set(),duplicates=new Set();
 items.forEach(t=>{const n=String(t.number);if(seen.has(n))duplicates.add(n);seen.add(n)});
 return items.map((t,k)=>opt(String(k+1),String(t.number)+(duplicates.has(String(t.number))?' · position '+(k+1):''),String(chosen))).join('')
}
function findTerminal(fixed=false){
 const entries=here(),idx=fixed?entries.findIndex(e=>e.obj===current()?.obj):Number(by('deskPick').value)||0;
 if(!entries[idx])throw Error('Select a rack or box first.');
 const list=entries.map(({obj,end},i)=>[String(i),(end?end.name+' / ':'')+obj.name]);
 const init=(fixed?'<input type="hidden" name="owner" value="'+idx+'">':select('owner','Rack or location box',list,String(idx)))+
 '<div class="cd-fields"><label>Row<select name="row"></select></label><label>Terminal number<select name="term"></select></label></div>';
 open(fixed?'Edit Terminal · '+entries[idx].obj.name:'Find a terminal',init,get=>{
  const i=fixed?idx:Number(get('owner')),r=Number(get('row')),n=Number(get('term'));
  if(!here()[i]||here()[i].obj!==entries[i].obj)throw Error('Drawing changed. Reopen the terminal.');
  if(!entries[i]?.obj?.rows[r]?.terminals[n-1])throw Error('Choose a row and terminal.');
  modal.close();pick(entries[i]);
  const point=host.querySelector('[data-owner="'+i+'"] [data-row="'+r+'"][data-pos="'+n+'"]');
  point?.scrollIntoView({block:'center',inline:'center'});point?.focus?.({preventScroll:true});
  terminal(r,n)
 },editable()?'Open editor':'View details');
 const field=name=>modal.querySelector('[name="'+name+'"]'),owner=field('owner'),row=field('row'),term=field('term');
 const rows=()=>entries[fixed?idx:Number(owner.value)]?.obj.rows||[];
 row.onchange=()=>{term.innerHTML=terminalOptions(rows()[Number(row.value)])};
 owner.onchange=()=>{row.innerHTML=rows().map((r,k)=>opt(String(k),r.label,'0')).join('');row.onchange()};
 owner.onchange()
}
function assignBoxes(){
 const origin=connectedEnds.find(e=>e.name===pending);
 if(!origin||!origin.locations.length)return;
 const names=connectedEnds.filter(e=>e!==origin).map(e=>e.name);
 if(isBeld())for(const n of ['GPC','KKB'])if(names.length<2&&!names.some(v=>key(v)===n))names.push(n);
 if(!names.length){
  open('Name the connected ends','<div class="cd-fields">'+input('first','End 1','','required maxlength="65"')+input('second','End 2 (optional)','','maxlength="65"')+'</div>',g=>{
   update(()=>{addEnd(g('first'),1);if(g('second'))addEnd(g('second'),2)});
   assignBoxes()
  },'Choose boxes');
  return
 }

 const choices=[['','Keep pending'],...names.map(n=>[n,n])];
 const boxes=origin.locations.slice();
 open('Assign location boxes','<p>Choose only confirmed ends. Other boxes stay in review.</p><div class="cd-fields">'+
  boxes.map((box,i)=>{
   const pages=[...new Set(box.rows.flatMap(r=>r.sourcePages||[]).filter(Number.isSafeInteger))];
   const pageInfo=pages.length?' · p. '+pages.join(', '):'';
   return select('box'+i,box.name+pageInfo,choices,'')
  }).join('')+'</div>',get=>{
   const moves=boxes.map((box,i)=>({box,name:get('box'+i)})).filter(x=>x.name);
   if(!moves.length){modal.close();return}
   for(const move of moves){
    if(!names.includes(move.name))throw Error('Check the selected end.');
    checkName(connectedEnds.find(e=>e.name===move.name)?.locations||[],move.box.name)
   }
   update(()=>{
    for(const name of names){
     const selected=moves.filter(m=>m.name===name);
     if(!selected.length)continue;
     let end=connectedEnds.find(e=>e.name===name);
     if(!end)end=addEnd(name);
     selected.forEach(({box})=>{
      checkName(end.locations,box.name);
      box.autoNumber=getNextLocationNumber(end);end.locations.push(box);
      origin.locations.splice(origin.locations.indexOf(box),1)
     })
    }
    if(!origin.locations.length)connectedEnds.splice(connectedEnds.indexOf(origin),1)
   });
   pick(here().find(e=>e.obj===moves[0].box))
  },'Apply assignments')
}
function earlier(i){
 const order=sh.orderedEnds(data()),end=connectedEnds[i],pos=order.indexOf(end);
 if(pos<=0||end.name===pending)return;
 update(()=>{
  [order[pos-1],order[pos]]=[order[pos],order[pos-1]];
  connectedEnds.splice(0,connectedEnds.length,...order);order.forEach((e,i)=>{if(e.name!==pending)e.drawingSlot=i+1})
 });
 organise()
}

// Editing a point or link can also change labels on another row of this rack.
// Replace only the affected drawing, preserving the rest of a large station.
function redrawRows(obj){
 if(!obj||!editable())return false;
 const entries=here(),i=entries.findIndex(e=>e.obj===obj);
 if(i<0)return false;
 const wrap=host.querySelector('[data-owner="'+i+'"] .cd-rows');
 if(!wrap?.isConnected)return false;
 const pane=by('deskCanvas'),offsets=Array.from(wrap.querySelectorAll('article'),a=>a.scrollLeft);
 const focused=wrap.querySelector(':focus[data-pos]');
 const selector=focused?'[data-row="'+focused.dataset.row+'"][data-pos="'+focused.dataset.pos+'"]':'';
 const before=focused?.getBoundingClientRect().top;
 const totals=host.querySelector('[data-owner="'+i+'"] [data-total]');
 if(totals)totals.textContent=sh.summaryText(obj);
 wrap.innerHTML=sh.view(entries[i],true,isBeld()&&loopback);
 wrap.querySelectorAll('article').forEach((row,j)=>row.scrollLeft=offsets[j]||0);
 if(selector){
  const after=wrap.querySelector(selector);
  if(after){after.focus({preventScroll:true});pane.scrollTop+=after.getBoundingClientRect().top-before}
 }
 const notice=host.querySelector('.cd-dirty'),undo=host.querySelector('[data-do="undo"]');
 if(!notice||!undo)return false;
 notice.textContent='Unsaved';notice.hidden=false;undo.hidden=false;return true
}
function changed(redraw){
 hideHint();dirty=true;empty=false;setDraftStatus('Unsaved changes');
 scheduleStationAccessApply();if(!redrawRows(redraw))render()
}
function update(fn,redraw=null){
 if(!editable())throw Error('This station is not editable right now.');
 const old={snapshot:structuredClone(data()),active,empty,scopeId};
 const checked=checkedItems();
 try{fn();if(checked.size&&invalidateChanged(checked))redraw=null;
  if(!validateCtrConductorAssignments(false))throw Error('That conductor already exists. Check the location box, terminal and particular.')}
 catch(e){applyDraftData(old.snapshot);active=old.active;empty=old.empty;scopeId=old.scopeId;modal.close();render();throw e}
 changes.push(old);if(changes.length>4)changes.shift();modal.close();changed(redraw)
}
function open(title,content,submit,ok='Apply'){
 hideHint();
 modal.innerHTML=`<form id="deskEntry"><div class="cd-line"><h3>${E(title)}</h3><span></span>${btn('close','Close')}</div>
 ${content}<p class="cd-warn" id="cdError" role="alert" hidden></p>
 ${submit?'<div class="cd-line cd-divider"><small>Changes stay in this tab until you save the draft.</small><span></span><button class="cd-primary" type="submit">'+E(ok)+'</button></div>':''}</form>`;
 by('deskEntry').onsubmit=e=>{
  e.preventDefault();if(!submit)return;
  const form=new FormData(e.currentTarget);
  try{submit(k=>String(form.get(k)??'').trim())}catch(err){error(err)}
 };
 if(!modal.open)modal.showModal();modal.scrollTop=0;
 const field=modal.querySelector('input:not([type=hidden]),select');if(field)field.focus()
}
function error(err){const box=by('cdError');if(modal.open&&box){box.hidden=false;box.textContent=err.message;box.scrollIntoView({block:'nearest'})}else alert(err.message)}
function setup(kind){
 const first=kind==='start',loc=kind==='box',end=kind==='end';
 const next=first?1:nextRack();
 let proposed=end?'':loc?'LOC-'+String(here().filter(x=>x.end).length+1).padStart(2,'0'):'K'+next;
 const choices=sh.orderedEnds(data()).filter(e=>e.name!==pending);
 const pickEnd=loc?select('end','Connected end',choices.map(e=>[e.id,e.name]).concat([['new','+ New end']]),selectedEnd()?.id||choices[0]?.id||'new')+input('new','New end name','','placeholder="e.g. KKB" maxlength="65"'):'';
 open(first?'Set up first rack':end?'Add connected end':loc?'Add location box':'Add CTR rack',
 `<div class="cd-fields">${pickEnd}${input('name',end?'Connected end name':loc?'Location box name':'Rack name',proposed,'required maxlength="70"','wide')}
 ${end?'':input('rows','Number of rows',loc?4:2,'type="number" min="1" max="100" required')+input('n','Terminals per row',32,intAttrs)+input('labels','Custom labels (optional)','','placeholder="AA, BB, A, B" maxlength="600"','wide')}</div>
 <p class="cd-tile">${end?'You can add boxes to this end next.':'Rows default to A, B, C… Each starts with straight, spare terminals. Edit any row or terminal later.'}</p>`,get=>{
  const name=get('name'),labels=get('labels')?get('labels').split(',').map(key):Array.from({length:+get('rows')},(_,i)=>getRowLabel(i));
  if(!end&&(labels.length!==+get('rows')||new Set(labels).size!==labels.length||labels.some(l=>!l||l.length>8)))throw Error('Supply one unique label per row, up to 8 characters.');
  const newEnd=end||loc&&get('end')==='new',endName=end?name:get('new');
  if(newEnd)checkName(connectedEnds,endName);
  if(!first&&!end&&!loc)checkName(stationCtrRacks,name);
  let target=connectedEnds.find(e=>e.id===get('end'));
  if(loc&&!newEnd){if(!target)throw Error('Choose a connected end.');checkName(target.locations,name)}
  update(()=>{
   if(newEnd)target=addEnd(endName);
   if(target?.name===pending)throw Error('Choose a named end.');
   if(end)return;
   scopeId=loc?ref(target):null;
   if(first&&!eligible())throw Error('The first rack is already in use.');
   const obj=loc?createLocation(target):createCtrRack(first?1:getNextRackNumber(stationCtrRacks));
   obj.name=name;obj.rows=labels.map(l=>createRow(l,+get('n')));obj.connections=[];
   if(first)stationCtrRacks.splice(0,1,obj);else if(loc)target.locations.push(obj);else stationCtrRacks.push(obj);
   active=obj.id;resetScroll()
  });
  if(end)switchEnd(target);else if(!first)pick(current());
 },end?'Add end':loc?'Create box':'Create rack');
 if(loc){
  const s=modal.querySelector('[name=end]'),f=modal.querySelector('[name=new]');
  s.onchange=()=>{f.required=s.value==='new';f.parentElement.hidden=!f.required};s.onchange()
 }
}
function organise(){
 let body='<div class="cd-line">'+btn('rack','+ Rack')+btn('end','+ End')+btn('box','+ Location box')+'</div>';
 const all=here();
 const ordered=sh.orderedEnds(data());
 for(const end of [null,...ordered]){
  body+='<div class="cd-tile"><div class="cd-line"><b>'+E(end?.name||'Station racks')+'</b><span></span>' +(end&&end.name!==pending&&ordered.indexOf(end)>0?btn('earlier','Move up','','data-idx="'+connectedEnds.indexOf(end)+'"'):'')+(end&&end.name!==pending?btn('nameEnd' ,'Rename end','','data-idx="'+connectedEnds.indexOf(end)+'"'):'')+'</div>';
  for(const [j,v] of all.entries())if(v.end===end){
   body+='<div class="cd-line">'+btn('pick',v.obj.name,'','data-idx="'+j+'"')+'<small>'+v.obj.rows.length+' rows</small><span></span>'+btn('name','Edit','','data-idx="'+j+'"')+'</div>'
  }
  body+='</div>'
 }
 open('Racks & connected ends',body)
}
function rename(i,onlyEnd){
 const {obj,end}=onlyEnd?{obj:connectedEnds[i],end:null}:here()[i];
 const choices=connectedEnds.map(e=>[e.id,e.name]);
 if(end&&isBeld()&&connectedEnds.filter(e=>e.name!==pending).length<2)for(const name of ['GPC','KKB'])if(choices.filter(x=>x[1]!==pending).length<2&&!connectedEnds.some(e=>key(e.name)===name))choices.push(['new-'+name,name+' (new end)']);
 open('Edit '+obj.name,'<div class="cd-fields">'+input('name','Name',obj.name,'required maxlength="70"','wide')+(end?select('end','Connected end',choices,end.id):'')+'</div>'+(onlyEnd?removeEmptyEnd(obj):deleteButton('name','', '',i)),get=>{
  let target=connectedEnds.find(e=>e.id===get('end'));
  const name=get('name');
  if(onlyEnd&&key(name)===key(pending))throw Error('Choose another end name.');
  checkName(onlyEnd?connectedEnds:end?(target?.locations||[]):stationCtrRacks,name,'name',obj);
  update(()=>{
   obj.name=name;
   if(end&&end!==target){
    if(!target){if(!['new-GPC','new-KKB'].includes(get('end')))throw Error('Unknown end');target=addEnd(get('end').slice(4))}
    end.locations.splice(end.locations.indexOf(obj),1);obj.autoNumber=getNextLocationNumber(target);target.locations.push(obj);
    if(!end.locations.length&&end.name===pending)connectedEnds.splice(connectedEnds.indexOf(end),1)
   }
   if(!onlyEnd){active=obj.id;scopeId=target?ref(target):null}
  });
  if(!onlyEnd)pick(here().find(x=>x.obj===obj))
 })
}


// New points go at the right edge of a row. Existing labels, links and IDs stay intact.
const numberKey=value=>key(value).replace(/^0+(?=\d)/,'');
function requireSameDrawing(obj){
 if(!editable()||!here().some(e=>e.obj===obj)||current()?.obj!==obj)
  throw Error('This drawing changed. Close the form and select the rack or location again.')
}
function appendToRow(row,n,style='STRAIGHT'){
 const original=row.terminals.length;
 if(!Number.isInteger(n)||n<1||original+n>256)throw Error('Row '+row.label+' can have at most 256 terminals.');
 const used=new Set(row.terminals.map(t=>numberKey(t.number)));
 let candidate=sh.nextNumber(row);
 for(let j=0;j<n;j++){
  while(used.has(String(candidate)))candidate++;
  const t=createTerminal(candidate++);t.conductorStyle=style==='FUSE'?'FUSE':'STRAIGHT';
  used.add(numberKey(t.number));row.terminals.push(t)
 }
 if(Array.isArray(row.segments)){
  const parts=sh.ranges(original,row.segments),last=parts.at(-1)||0;
  if(last)parts.pop();
  row.segments=parts.concat(sh.ranges(last+n))
 }
}
function showAdded(obj,r,pos){
 const owner=here().findIndex(e=>e.obj===obj);
 const target=host.querySelector('[data-owner="'+owner+'"] [data-row="'+r+'"][data-pos="'+pos+'"]');
 target?.scrollIntoView({block:'center',inline:'center'});
 target?.focus?.({preventScroll:true})
}
function addPositions(column,fromRow){
 const obj=current().obj;
 if(!obj.rows.length)throw Error('Use Add Terminal Row to create the first row.');
 const rowOptions=obj.rows.map((r,j)=>[String(j),'Row '+r.label+' · '+r.terminals.length+' terminals']);
 const preselected=Number.isInteger(fromRow)&&obj.rows[fromRow]?fromRow:0;
 const title=(column?'Add Terminal Column':'Add Terminal')+' · '+obj.name;
 const fields=(column?'':select('row','Choose row',rowOptions,String(preselected)))+
  input('amount',column?'Number of columns':'Terminals to add',1,intAttrs)+select('style','Conductor',[['STRAIGHT','Straight'],['FUSE','Fuse']],'STRAIGHT');
 const detail=column?'Each new column adds one terminal at the end of every row in this drawing.':'New terminals go at the end of the selected row.';
 open(title,'<div class="cd-fields">'+fields+'</div><p>'+detail+'</p><p class="cd-tile" id="cdAddition" aria-live="polite"></p>',g=>{
  requireSameDrawing(obj);
  const n=Number(g('amount')),index=column?0:Number(g('row'));
  if(!Number.isInteger(n)||n<1||n>256||!Number.isInteger(index)||!obj.rows[index])throw Error('Choose a row and a valid quantity.');
  const targets=column?obj.rows:[obj.rows[index]],next=obj.rows[index].terminals.length+1;
  // Validate the whole operation before changing any row, including uneven racks.
  const full=targets.find(row=>row.terminals.length+n>256);
  if(full)throw Error('Row '+full.label+' has '+full.terminals.length+' terminals. Use a smaller quantity or add a row. Maximum 256 per row.');
  update(()=>targets.forEach(row=>appendToRow(row,n,g('style'))),obj);
  showAdded(obj,index,next)
 },column?'Add column':'Add terminal');
 const quantity=modal.querySelector('[name=amount]'),which=modal.querySelector('[name=row]'),note=modal.querySelector('#cdAddition');
 function describe(){
  const n=Number(quantity.value),row=obj.rows[+which?.value||0];
  const size=column?obj.rows.length:1;
  const limit=256-(column?Math.max(...obj.rows.map(r=>r.terminals.length)):row.terminals.length);
  quantity.max=String(Math.max(1,limit));
  if(n<1||n>limit||!Number.isInteger(n)){
   note.textContent=limit?'Choose 1 to '+limit+'.':'A selected row already has 256 terminals.';return
  }
  note.textContent=(column?size+' rows · '+n*size+' new terminals':'Row '+row.label+' · '+row.terminals.length+' → '+(row.terminals.length+n)+' terminals')+' · Existing numbers stay the same.'
 }
 quantity.oninput=describe;if(which)which.onchange=describe;describe()
}


function rowEdit(index){
 const obj=current().obj,r=obj.rows[index],n=r?.terminals.length||obj.rows.at(-1)?.terminals.length||32;
 open((r?'Edit row':'Add Terminal Row')+' · '+obj.name,'<div class="cd-fields">'+input('label','Row label',r?.label||uniqueRow(obj),'required maxlength="8"')+input('n','Terminal count',n,intAttrs)+(r?'':select('style','Conductor',[['STRAIGHT','Straight'],['FUSE','Fuse']],'STRAIGHT'))+'<label class="wide">Drawing note (optional)<textarea name="drawingNote" maxlength="500" rows="2">'+E(r?.drawingNote||'')+'</textarea></label></div><p>Adding positions keeps existing terminals. A position with a connection or details cannot be removed here.</p>'+(r?.reviewNote?'<p class="cd-warn">'+E(r.reviewNote)+'</p>':'')+(r?deleteButton('row',index):'')+(r?.drawingNote?' '+deleteButton('note',index):''),g=>{
  const name=key(g('label')),limit=+g('n');checkName(obj.rows,name,'label',r);
  requireSameDrawing(obj);
  if(!Number.isInteger(limit)||limit<1||limit>256)throw Error('Choose 1 to 256 terminals.');
  if(r&&limit<r.terminals.length){
   const removed=r.terminals.slice(limit);
   if(removed.some(t=>t.status!=='SPARE'||t.conductorStyle==='FUSE'||t.particular||t.lowerParticular||t.remarks||t.locationTerminal||t.locationBox||obj.connections?.some(c=>[c.fromTerminalId,c.toTerminalId].includes(t.id))))throw Error('The removed positions contain drawing data. Check them first.')
  }
  update(()=>{
   if(!r){
    const added=createRow(name,limit);
    if(g('style')==='FUSE')for(const t of added.terminals)t.conductorStyle='FUSE';
    obj.rows.push(added)
   }
   else{
    r.label=name;
    if(limit>r.terminals.length)appendToRow(r,limit-r.terminals.length);
    if(limit<r.terminals.length){
     r.terminals.length=limit;
     if(r.segments)r.segments=sh.ranges(limit)
    }
   }
   const saved=r||obj.rows.at(-1);
   if(g('drawingNote'))saved.drawingNote=g('drawingNote');
   else delete saved.drawingNote
  },obj);
  if(!r)showAdded(obj,obj.rows.length-1,1)
 },r?'Apply changes':'Add row')
}
function terminal(i,n,field=''){
 const obj=current().obj,row=obj.rows[i],t=row.terminals[n-1],r=sh.mapRows(obj).rows[i],edit=editable();
 const linked=[...r.u,...r.d].filter(([a,z])=>a<=n&&n<=z);
 const context=linked.map(([a,z,l])=>'<div>'+a+(a===z?'':'–'+z)+' &nbsp; '+E(l==='~'?'Unlabelled span':l)+'</div>').join('');
 const title=(edit?'Edit Terminal · ':'Terminal · ')+obj.name+' / '+row.label+' · '+t.number;
 let form=(context?'<div class="cd-tile">'+context+'</div>':'')+(t.needsReview?'<p class="cd-warn">Review source · number '+E(t.sourceNumber)+'. Verify symbol, status and destination.</p>':'');
 form+='<div class="cd-fields">'+select('style','Conductor',['STRAIGHT','FUSE',['OPEN','No conductor']],t.conductorStyle)+select('state','Status',['SPARE','IN USE'],t.status)+input('number','Terminal number',t.number,'required maxlength="5"')+input('part','Upper label / circuit',t.singleSide==='LOWER'?'':t.particular,'maxlength="110"')+input('lower','Lower label',t.singleSide==='LOWER'?t.particular:t.lowerParticular,'maxlength="110"','wide')+input('box','Connected location',t.locationBox,'list="cdNames" maxlength="80"')+input('terminal','Connected terminal',t.locationTerminal,'maxlength="50"')+
 '<datalist id="cdNames">'+here().map(o=>'<option value="'+E(o.obj.name)+'"></option>').join('')+'</datalist><label class="wide">Remarks<textarea name="note" rows="2">'+E(t.remarks)+'</textarea></label></div>';
 if(edit)form+=field?deleteButton('label',i,n,'',field):deleteButton('terminal',i,n);
 open(title,form,edit?g=>{
  const standard=numberKey;requireSameDrawing(obj);
  if(!g('number')||row.terminals.some(x=>x!==t&&standard(x.number)===standard(g('number'))))throw Error('Choose a unique terminal number in this row.');
  const v={number:g('number'),lowerParticular:g('lower'),singleSide:'UPPER',conductorStyle:g('style'),status:g('state'),particular:g('part'),locationBox:g('box'),locationTerminal:g('terminal'),remarks:g('note')};
  if(Boolean(v.locationBox)!==Boolean(v.locationTerminal))throw Error('Enter both destination fields, or leave both blank for review.');
  const a=getConductorKeyFromValues(v.status,v.particular,v.locationBox,v.locationTerminal);
  if(a&&here().some(({obj})=>obj.rows.some(row=>row.terminals.some(q=>q!==t&&getTerminalConductorKey(q)===a))))throw Error('This conductor is already assigned. Check the existing terminal.');
  update(()=>Object.assign(t,v),obj)
 }:null,'Apply changes');
 if(!edit)modal.querySelectorAll('input,textarea,select').forEach(f=>f.disabled=true)
}
function linkForm(idx=-1){
 const obj=current().obj,links=obj.connections||[],c=links[idx];
 if(!obj.rows.length)throw Error('Add a row first.');
 const loc=sh.mapRows(obj).ids;
 const from=loc.get(c?.fromTerminalId),to=loc.get(c?.toTerminalId);
 const rows=obj.rows.map((r,i)=>[String(i),r.label+' · '+r.terminals.length]);
 const list=links.length?select('which','Connection',[['-1','+ New connection'],...links.map((l,i)=>{
  const desc=id=>{const v=loc.get(id);return v?obj.rows[v.j].label+'-'+obj.rows[v.j].terminals[v.n-1].number:'?'};
  return [String(i),desc(l.fromTerminalId)+' → '+desc(l.toTerminalId)+' · '+l.position+' · '+sh.label(l)]
 })],String(idx)):'';
 const firstTarget=obj.rows[0].terminals.length>=2?0:Math.min(1,obj.rows.length-1);
 const endpoint=(i,title,row,n)=>select('r'+i,title+' row',rows,String(row))+
  '<label>'+title+' terminal<select required name="n'+i+'">'+terminalOptions(obj.rows[row],n)+'</select></label>';
 const form=list+'<div class="cd-fields">'+select('side','Position',['UPPER','LOWER'],c?.position||'UPPER')+select('kind','Type',['BRIDGE','CABLE'],c?.type||'BRIDGE')+
 endpoint(1,'From',from?.j??0,from?.n??1)+
 endpoint(2,'To',to?.j??firstTarget,to?.n??(firstTarget===0?2:1))+
 input('label','Drawing label',c?.particular,'maxlength="100" placeholder="e.g. 1X12C TO LOC-01"','wide')+
 input('core','Cable cores',c?.cableCore,'maxlength="45"')+input('dest','Destination',c?.connectedLocation,'maxlength="60"')+input('remarks','Remarks',c?.remarks,'','wide')+'</div><small>Choose two terminals in this drawing. For a connection to another box, use Edit Terminal and enter the connected location and terminal.</small>'+(c?deleteButton('connection','', '',idx):'');
 open((c?'Edit Connection':'Add Connection')+' · '+obj.name,form,g=>{
  requireSameDrawing(obj);
  const a=obj.rows[+g('r1')]?.terminals[+g('n1')-1],b=obj.rows[+g('r2')]?.terminals[+g('n2')-1];
  if(!a||!b||a===b)throw Error('Select two different positions within the chosen rows.');
  const item={...c,id:c?.id||createId(),fromTerminalId:a.id,toTerminalId:b.id,position:g('side'),type:g('kind'),particular:g('label'),cableCore:g('core'),connectedLocation:g('dest'),remarks:g('remarks')};
  if(links.some(h=>h!==c&&h.position===item.position&&[h.fromTerminalId,h.toTerminalId].includes(a.id)&&[h.fromTerminalId,h.toTerminalId].includes(b.id)&&sh.label(h)===sh.label(item)))throw Error('This connection already exists.');
  update(()=>{if(c)links[idx]=item;else(obj.connections??=[]).push(item)},obj)
 });
 for(const i of [1,2]){
  const row=modal.querySelector('[name=r'+i+']'),number=modal.querySelector('[name=n'+i+']');
  row.onchange=()=>{number.innerHTML=terminalOptions(obj.rows[Number(row.value)])}
 }
 const which=modal.querySelector('[name=which]');if(which)which.onchange=()=>linkForm(Number(which.value))
}
async function loadBeld(file){
 if(!isBeld()||!eligible()||loading)return;
 loading=true;render();
 try{
  let text;
  if(file)text=await file.text();
  else{
   if(!loopback)throw Error('Choose the private drawing.json file.');
   const resp=await fetch('BELD/drawing.json',{cache:'no-store'});if(!resp.ok)throw Error('Choose drawing.json from the BELD folder.');
   text=await resp.text()
  }
  if(text.length>200000||!text.trim().startsWith('['))throw Error('Use the supplied BELD drawing.json.');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  if(Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')!=='b7d0de7672ab1432773f99320d0d8f98397861eaee29cbef1645ec0ceba47b40')throw Error('Select the original BELD / drawing.json from this release.');
  const source=JSON.parse(text),draft=sh.fromBeld(source);
  const [record,stored]=await Promise.all([
   supabaseClient.from('stations').select('id,station_code,ctr_status,is_active,current_version').eq('id',currentStationId).maybeSingle(),
   supabaseClient.from('ctr_drafts').select('station_id').eq('station_id',currentStationId).maybeSingle()
  ]);
  const s=record.data;
  if(record.error||stored.error||stored.data||!s?.is_active||s.id!==station.id||key(s.station_code)!=='BELD'||s.ctr_status!=='INITIAL_SETUP'||Number(s.current_version||0)!==0||!eligible())throw Error('Could not confirm a blank BELD station. Refresh the station to check the current record.');
  loading=false;
  update(()=>{applyDraftData(draft);active=ref(here()[0].obj);resetScroll()})
 }catch(e){
  loading=false;render();const div=by('deskImport');
  if(div){
   div.innerHTML='<p class="cd-warn">'+E(e.message)+'</p><label>Select BELD / drawing.json <input type="file" id="cdBeldFile" accept=".json"></label>';
   by('cdBeldFile').onchange=e=>{const f=e.target.files[0];if(f)loadBeld(f)}
  }else error(e)
 }finally{loading=false}
}
// One deletion path for the keyboard, the contextual menu and the edit form.
// Deleting never touches the original file or persists a station implicitly.
function deletionPlan(obj,d){
 const r=+d.row,row=obj.rows?.[r],links=obj.connections||[];
 const pos=Number(d.pos??d.first)-1,t=row?.terminals?.[pos];
 const place=obj.name+(row?' / Row '+row.label:'');
 const plan=(item,run,detail='',full=false)=>({item,run,detail,full});
 if(d.hot==='connection'){
  const c=links[+d.idx];if(!c)return;
  const map=sh.mapRows(obj).ids;
  const endpoint=id=>{const pt=map.get(id);return pt?obj.rows[pt.j].label+'-'+obj.rows[pt.j].terminals[pt.n-1].number:'?'};
  return plan('connection '+endpoint(c.fromTerminalId)+' → '+endpoint(c.toTerminalId)+' · '+c.position,()=>links.splice(+d.idx,1),obj.name+' · '+(sh.label(c)==='~'?'Unlabelled':sh.label(c)))
 }
 if(d.hot==='label'&&t){
  const dest=d.field==='box';
  const value=dest?[t.locationBox,t.locationTerminal].filter(Boolean).join(' / '):d.field==='part'||t.singleSide==='LOWER'?t.particular:t.lowerParticular;
  if(!value)return;
  return plan(dest?'destination':d.field==='part'?'upper label':'lower label',()=>{
   if(dest){t.locationBox='';t.locationTerminal=''}
   else if(d.field==='part'||t.singleSide==='LOWER')t.particular='';
   else t.lowerParticular=''
  },place+' / '+t.number+' · '+value)
 }
 if(d.hot==='fuse'&&obj.fuseDetails?.[+d.idx]){
  const f=obj.fuseDetails[+d.idx];return plan('fuse detail '+f.label,()=>obj.fuseDetails.splice(+d.idx,1),obj.name)
 }
 if(d.hot==='note'&&row?.drawingNote)return plan('drawing note',()=>{delete row.drawingNote},place+' · '+row.drawingNote);
 if(d.hot==='name'){
  const entry=here().find(e=>e.obj===obj),list=entry?.end?.locations||stationCtrRacks;
  if(!entry||!list.includes(obj))return;
  if(!entry.end&&list.length===1)throw Error('Keep at least one station rack.');
  const referenced=here().some(e=>e.obj!==obj&&(e.obj.rows.some(r=>r.terminals.some(t=>key(t.locationBox)===key(obj.name)))||
   e.obj.connections?.some(c=>key(c.connectedLocation)===key(obj.name))));
  if(referenced)throw Error('Other drawings refer to '+obj.name+'. Check those destinations first.');
  return plan((entry.end?'location box ':'rack ')+obj.name,()=>{
   list.splice(list.indexOf(obj),1);
   if(entry.end?.name===pending&&!list.length)connectedEnds.splice(connectedEnds.indexOf(entry.end),1)
  },'Includes '+sh.summaryText(obj)+' and '+links.length+' connections. Check all references in other drawings.',true)
 }
 if(!row||!['terminal','row'].includes(d.hot))return;
 const whole=d.hot==='row';
 if(!whole&&!t)return;
 if(whole&&obj.rows.length===1)throw Error('Keep at least one row in this drawing.');
 if(!whole&&row.terminals.length===1)throw Error('Keep one terminal or delete the row.');
 const ids=new Set((whole?row.terminals:[t]).map(v=>v.id));
 const loc=sh.mapRows(obj).ids;
 const removed=links.filter(c=>{
  if(ids.has(c.fromTerminalId)||ids.has(c.toTerminalId))return true;
  // Removing a point in a printed span also changes the meaning of that span.
  const a=loc.get(c.fromTerminalId),b=loc.get(c.toTerminalId);
  return !whole&&a?.j===r&&b?.j===r&&Math.min(a.n,b.n)<=pos+1&&pos+1<=Math.max(a.n,b.n)
 });
 const info=whole?obj.name+' · '+row.terminals.length+' terminals':place+' · Other terminal numbers stay the same.';
 const note=removed.length?'\nAlso delete '+removed.length+' linked connection'+(removed.length===1?'':'s')+' including spanning brackets?\n'+removed.slice(0,4).map(c=>c.position+' · '+(sh.label(c)==='~'?'Unlabelled':sh.label(c))).join('\n')+(removed.length>4?'\n…':''):'';
 return plan(whole?'row '+row.label:'terminal '+t.number,()=>{
  if(removed.length){const drop=new Set(removed);obj.connections=obj.connections.filter(c=>!drop.has(c))}
  if(whole)obj.rows.splice(r,1);
  else{
   const segments=sh.ranges(row.terminals.length,row.segments);
   let i=0,k=pos;while(k>=segments[i])k-=segments[i++];
   segments[i]--;row.terminals.splice(pos,1);
   if(row.segments)row.segments=sh.ranges(row.terminals.length,segments.filter(Boolean))
  }
 },info+note+'\nCheck any references written in other drawings.')
}
function deleteDrawingItem(obj,d){
 if(!editable()||loading||!obj||!canDelete(d))return;
 try{
  if(!here().some(e=>e.obj===obj))return;
  const plan=deletionPlan(obj,d);
  if(!plan||!confirm('Delete '+plan.item+'?\n'+plan.detail+'\n\nUndo is available until Save Draft.'))return;
  active=ref(obj);requireSameDrawing(obj);
  update(plan.run,plan.full?null:obj)
 }catch(e){error(e)}
}
function canDelete(d){
 return ['terminal','connection','label','row','note','fuse','name'].includes(d.hot)
}
function deleteButton(hot,row='',pos='',idx='',field=''){
 return btn('erase','Delete '+({name:'drawing',label:field==='box'?'destination':'label'}[hot]||hot),'cd-red',
  'data-kind="'+hot+'" data-row="'+row+'" data-pos-at="'+pos+'" data-idx="'+idx+'" data-field="'+field+'"')
}


// Keep the hover feedback in the rack toolbar so it cannot cover engineering
// labels. The right-click menu opens only on request and pins one exact target.
function bindHover(){
 const menu=document.createElement('div');
 menu.id='cdPointerEdit';menu.hidden=true;menu.setAttribute('role','group');
 menu.innerHTML='<span></span><button type="button" data-choice="edit">Edit</button><button type="button" data-choice="delete">Delete</button>';
 document.body.append(menu);
 let hit=null,live=null,over=null,focused=null;
 const typing=el=>el?.isContentEditable||['INPUT','SELECT','TEXTAREA'].includes(el?.tagName)||el?.closest?.('[contenteditable="true"],[role="textbox"]')?.tagName;
 function target(el){
  if(!el?.closest||!started||!editable()||loading||modal.open||typing(el)||!el.closest('#deskCanvas'))return null;
  return el.closest('[data-hot]')
 }
 function clear(){
  if(hit)hit.classList.remove('cd-pointed');
  if(live)live.textContent='';
  live=null;hit=null;over=null;focused=null;menu.hidden=true
 }
 function describe(el){
  const d=el.dataset;
  if(d.hot==='terminal')return 'Terminal '+d.number;
  if(d.hot==='label'||d.hot==='connection')return (el.getAttribute('aria-label')||'').replace(/^Edit /i,'');
  return ({row:'Row',note:'Note',name:d.kind==='box'?'Location box':'Rack',fuse:'Fuse',end:'Connected end',assign:'Assign boxes',organise:'Racks & ends'})[d.hot]||'Item'
 }
 function show(el){
  if(el===hit||!el?.isConnected||!menu.hidden)return;
  clear();hit=el;el.classList.add('cd-pointed');
  const title=describe(el);
  live=el.closest('[data-owner]')?.querySelector?.('.cd-live-action');
  if(live)live.textContent=title+(canDelete(el.dataset)?' · Edit / Delete':' · Edit');
  menu.querySelector('span').textContent=title;
  menu.querySelector('[data-choice="delete"]').hidden=!canDelete(el.dataset)
 }
 function enter(e){
  if(e.pointerType==='touch'||!menu.hidden)return;
  const el=target(e.target);
  if(!el){clear();return}
  show(el);
  if(e.type==='focusin')focused=el;else over=el
 }
 function exit(e){
  if(!menu.hidden||!hit||target(e.relatedTarget)===hit)return;
  if(e.type==='focusout')focused=null;else over=null;
  if(!over&&!focused)clear()
 }
 function act(remove){
  const el=hit;
  clear();
  if(!el?.isConnected||target(el)!==el)return;
  if(remove){
   const i=el.closest('[data-owner]')?.dataset.owner;
   if(i!=null&&canDelete(el.dataset))deleteDrawingItem(here()[Number(i)]?.obj,el.dataset)
  }else handle({target:el})
 }
 host.addEventListener('contextmenu',e=>{
  const el=target(e.target);if(!el||!canDelete(el.dataset))return;
  e.preventDefault();clear();show(el);menu.hidden=false;
  const box=el.getBoundingClientRect(),x=e.clientX||box.left,y=e.clientY||box.bottom;
  menu.style.left=Math.max(6,Math.min(innerWidth-menu.offsetWidth-6,x))+'px';
  menu.style.top=Math.max(6,Math.min(innerHeight-menu.offsetHeight-6,y+4))+'px';
  menu.querySelector('[data-choice="edit"]').focus({preventScroll:true})
 });
 menu.addEventListener('mousedown',e=>e.preventDefault());
 menu.addEventListener('click',e=>{
  const action=e.target?.closest?.('[data-choice]')?.dataset.choice;
  if(action)act(action==='delete')
 });
 menu.addEventListener('focusout',e=>{if(!menu.contains(e.relatedTarget))clear()});
 document.addEventListener('pointerover',enter);
 document.addEventListener('pointerout',exit);
 document.addEventListener('focusin',enter);
 document.addEventListener('focusout',exit);
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))clear()},true);
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){clear();return}
  if(e.key!=='Delete'||e.defaultPrevented||e.repeat||e.isComposing||e.altKey||e.shiftKey||e.ctrlKey||e.metaKey||
     modal.open||loading||!editable()||typing(e.target)||typing(document.activeElement))return;
  if(document.querySelectorAll('dialog[open],[aria-modal="true"]:not([hidden])').length)return;
  if(menu.hidden&&!over){
   const el=target(e.target);
   if(!el||(el!==focused&&el!==document.activeElement))return;
   show(el)
  }
  if(!hit?.isConnected||!canDelete(hit.dataset))return;
  e.preventDefault();act(true)
 });
 document.addEventListener('scroll',clear,true);
 window.addEventListener('blur',clear);window.addEventListener('resize',clear);
 return clear
}
const hideHint=bindHover();


function fuseForm(i){
 const obj=current().obj,fuse=obj.fuseDetails?.[i];
 if(!fuse)throw Error('Select a fuse on this drawing.');
 open('Edit fuse · '+obj.name,'<div class="cd-fields">'+input('label','Fuse label',fuse.label,'required maxlength="60"','wide')+
   '<label class="wide">Fuse details<textarea name="details" rows="4">'+E(fuse.details)+'</textarea></label></div>'+deleteButton('fuse','','',i),g=>{
  requireSameDrawing(obj);
  if(obj.fuseDetails[i]!==fuse)throw Error('Select the fuse again.');
  checkName(obj.fuseDetails,g('label'),'label',fuse);
  update(()=>Object.assign(fuse,{label:g('label'),details:g('details')}),obj)
 },'Apply changes')
}
function editDrawingPart(a,index){
 if(!editable()||loading)return;
 if(a.hot==='organise'){organise();return}
 if(a.hot==='assign'){isBeld()?assignBoxes():organise();return}
 if(a.hot==='end'){
  const end=sh.groups(here())[Number(a.sectionIndex)]?.end,source=connectedEnds.indexOf(end);
  if(source>=0&&end.name!==pending)rename(source,true);
  return
 }
 const entry=here()[Number(index)];
 if(!entry||entry.obj!==current()?.obj)return;
 if(a.hot==='name'){rename(Number(index),false);return}
 if(a.hot==='fuse'){fuseForm(+a.idx);return}
 const row=entry.obj.rows[+a.row];if(!row)return;
 if(a.hot==='row'||a.hot==='note'){
  rowEdit(+a.row);
  if(a.hot==='note')modal.querySelector('[name=drawingNote]')?.focus();
  return
 }
 if(a.hot==='connection'){
  if(!entry.obj.connections?.[+a.idx])throw Error('Connection changed. Reopen this drawing.');
  linkForm(+a.idx);modal.querySelector('[name=label]')?.focus();return
 }
 if(a.hot==='label'&&row.terminals[+a.first-1]){
  terminal(+a.row,+a.first,a.field);
  if(['part','lower','box'].includes(a.field))modal.querySelector('[name='+a.field+']')?.focus()
 }
}


function handle(event){
 if(event.target.closest?.('a[href],input,textarea,select')?.tagName)return;
 const b=event.target.closest('[data-do],[data-rowedit],[data-pos],[data-jump],[data-section],[data-hot]');if(!b||b.disabled)return;
 const a=b.dataset,action=a.do,j=Number(a.idx);
 try{
  if(action==='close'){modal.close();return}
  const index=b.closest?.('[data-owner]')?.dataset.owner;
  if(index!=null){
   const owner=here()[Number(index)];if(!owner)return;
   active=ref(owner.obj)
  }
  if(a.jump!=null){pick(here()[Number(a.jump)]);return}
  if(a.section!=null){zoom=1;sh.zoomBook(host,zoom,null,Number(a.section));return}
  if(action==='reviewList'){reviewList();return}
  if(action==='find'){findTerminal();return}
  if(a.pos){terminal(+a.row,+a.pos);return}
  if(a.hot){editDrawingPart(a,index);return}
  if(action==='scope'){slotAction(j,false);return}
  if(action==='otherEnd'){if(connectedEnds[j])switchEnd(connectedEnds[j]);return}
  if(action==='pick'){modal.close();pick(here()[j]);return}
  if(['plus','minus','fit'].includes(action)){zoom=action==='fit'?1:Math.min(5,Math.max(1,zoom+(action==='plus'?0.5:-0.5)));sh.zoomBook(host,zoom);return}
  if(!editable()||loading)return;
  if(a.rowedit!=null){rowEdit(+a.rowedit);return}
  switch(action){
   case 'save':by('saveCtrDraft').click();break;
   case 'check':checkSheet();break;
   case 'assign':assignBoxes();break;
   case 'earlier':earlier(j);break;
   case 'generate':startGenerator(a.source||'all');break;
   case 'one':{
    const obj=current().obj,r=obj.rows[j];
    if(!r)throw Error('Select a row first.');
    update(()=>appendToRow(r,1),obj);
    showAdded(obj,j,r.terminals.length);
    const status=host.querySelector('.cd-dirty');
    if(status)status.textContent='Row '+r.label+' · '+r.terminals.at(-1).number+' added · Unsaved';
    break
   }
   case 'dropEnd':{
    const end=connectedEnds[j];
    if(!end||end.name===pending||end.locations.length)throw Error('Move the boxes first.');
    if(confirm('Remove empty end '+end.name+'?'))update(()=>{
     connectedEnds.splice(j,1);if(scopeId===ref(end)){scopeId=null;active=''}
    });
    break
   }
   case 'quick':quickConductor(j,a.style);break;
   case 'import':loadBeld();break;
   case 'add':open('Add to drawing','<div class="cd-list">'+btn('rack','New rack')+btn('end','Connected end')+btn('box','Location box')+'</div>');break;
   case 'start':case 'rack':case 'end':case 'box':setup(action);break;
   case 'organise':organise();break;
   case 'name':case 'nameEnd':rename(j,action==='nameEnd');break;
   case 'row':rowEdit(-1);break;
   case 'column':addPositions(true);break;
   case 'append':addPositions(false,j);break;
   case 'editTerminal':findTerminal(true);break;
   case 'link':linkForm();break;
   case 'slotName':slotAction(j,true);break;
   case 'erase':{
    const obj=a.kind==='name'?here()[j]?.obj:current()?.obj;
    deleteDrawingItem(obj,{hot:a.kind,row:a.row||undefined,pos:a.posAt,idx:a.idx,field:a.field});break
   }
   case 'undo':{
    const last=changes.pop();if(!last)return;
    applyDraftData(last.snapshot);active=last.active;scopeId=last.scopeId;changed();empty=last.empty;if(empty)render();break
   }
  }
 }catch(e){error(e)}
}
host.addEventListener('click',handle);modal.addEventListener('click',handle);
host.addEventListener('keydown',e=>{if((e.target.dataset.pos||e.target.dataset.hot)&&e.target.tagName!=='BUTTON'&&['Enter',' '].includes(e.key)){e.preventDefault();handle(e)}});
window.addEventListener('resize',resize);
window.addEventListener('beforeunload',e=>{if(dirty&&!alterationSubmitBusy){e.preventDefault();e.returnValue=''}});
for(const event of ['ctr-access-ready','pageshow'])window.addEventListener(event,sync);
new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-station-edit-mode','data-ctr-load']});
new MutationObserver(()=>{
 const status=by('draftSaveStatus').textContent;
 const save=host.querySelector('[data-do="save"]');
 if(save){
  save.disabled=draftSaving;
  save.textContent=draftSaving?'Saving…':'Save Draft'
 }
 if(status.startsWith('Cleared locally')){dirty=true;changes=[];empty=false;active='';render()}
 if(/^(Saved:|Alteration saved:)/.test(status)){
  dirty=false;changes=[];empty=false;render()
 }
}).observe(by('draftSaveStatus'),{childList:true,characterData:true,subtree:true});
document.addEventListener('click',e=>{
 const id=e.target.closest('button')?.id;
 if(['submitForApproval','submitAlterationForApproval'].includes(id)&&hasReview()){
  e.preventDefault();e.stopImmediatePropagation();reviewList()
 }
},true);
window.CTR_PENDING_REVIEW=hasReview;
window.CTR_STATION_PAGE.ready.then(s=>{station=s;sync()});
})();
