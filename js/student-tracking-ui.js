/* RN-TECH approved V2 tracking UI. UI only: no Firebase, external API, or persistent student data. */
(() => {
'use strict';
const $=id=>document.getElementById('rst-'+id), by=id=>document.getElementById(id);
if (!by('rnTrackingView')) return;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={all:'All students',active:'Ongoing',expiring:'Expiring soon',completed:'Completed',missing:'Date missing'};
const colors={active:'#38d39f',expiring:'#f8bc5b',completed:'#fb919b',missing:'#8599b8'};
let institutes=[],students=[],courses=[],filter='all',page=1,adapter=null,connected=false,complete=false,selected=null,epoch=0,modalSeq=0;
const dayMs=86400000;
function dateKey(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;const t=new Date(value+'T00:00:00Z');return Number.isFinite(t.valueOf())&&t.toISOString().slice(0,10)===value?value:null}
function todayKey(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function addMonths(v,n){v=dateKey(v);if(!v||!Number.isInteger(n)||n<1||n>120)return null;const [y,m,day]=v.split('-').map(Number),t=new Date(Date.UTC(y,m-1+n,1)),limit=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate();t.setUTCDate(Math.min(day,limit));return t.toISOString().slice(0,10)}
function duration(s){const c=courses.find(c=>c.instituteId===s.instituteId&&c.id===s.courseId);return Number.isInteger(c?.durationMonths)&&c.durationMonths>0&&c.durationMonths<=120?c.durationMonths:null}
function endDate(s){return addMonths(s.registrationDate,duration(s))}
function days(s){const end=endDate(s);return end?Math.round((Date.parse(end)-Date.parse(todayKey()))/dayMs):null}
function status(s){const n=days(s);return n===null?'missing':n<=0?'completed':n<=30?'expiring':'active'}
function progress(s){const end=endDate(s);if(!end)return null;return Math.max(0,Math.min(100,Math.round(100*(Date.parse(todayKey())-Date.parse(s.registrationDate))/(Date.parse(end)-Date.parse(s.registrationDate)))))}
function fmt(d){return dateKey(d)?new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}):'Not recorded'}
function instituteName(s){return institutes.find(i=>i.id===s.instituteId)?.name||'Not recorded'}
function courseName(s){return courses.find(c=>c.instituteId===s.instituteId&&c.id===s.courseId)?.name||s.courseName||'Not recorded'}
function scope(){return students.filter(s=>($('institute').value==='all'||s.instituteId===$('institute').value)&&($('course').value==='all'||s.courseId===$('course').value))}
function filtered(){const q=$('search').value.trim().toLowerCase(),priority={completed:0,expiring:1,active:2,missing:3};return scope().filter(s=>(filter==='all'||status(s)===filter)&&[s.name,s.email,s.uid,s.phone,courseName(s),s.batch,instituteName(s)].some(v=>String(v??'').toLowerCase().includes(q))).sort((a,b)=>priority[status(a)]-priority[status(b)]||(days(a)??999)-(days(b)??999))}
function notice(msg){$('toast').textContent=String(msg);$('toast').hidden=false;clearTimeout(notice.timer);notice.timer=setTimeout(()=>$('toast').hidden=true,3500)}
function switchView(v){const active=v==='students',rec=v==='recycle';by('rnTrackingView').hidden=!active;by('rnTrackingOverview').hidden=active||rec;if(by('rnRecycleView'))by('rnRecycleView').hidden=!rec;for(const [id,on] of [['overviewTab',!active&&!rec],['studentTab',active],['recycleTab',rec]]){if($(id)){$(id).classList.toggle('active',on);$(id).setAttribute('aria-pressed',String(on))}}if(active){render();adapter?.onOpen?.()}else if(rec){loadRecycleBin()}}
function renderChart(pool){let at=0;const parts=Object.keys(colors).map(k=>{const count=pool.filter(s=>status(s)===k).length,next=at+(pool.length?100*count/pool.length:0),segment=colors[k]+' '+at+'% '+next+'%';at=next;return{k,count,segment}});const segments=pool.length?parts.map(p=>p.segment).join(','):'#27374e 0% 100%';const today=new Date(todayKey()+'T00:00:00Z'),months=Array.from({length:6},(_,i)=>{const t=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()+i,1)),key=t.toISOString().slice(0,7);return{count:pool.filter(s=>days(s)>0&&endDate(s)?.startsWith(key)).length,label:t.toLocaleDateString('en-GB',{month:'short',year:'2-digit',timeZone:'UTC'})}});const max=Math.max(1,...months.map(x=>x.count));$('charts').innerHTML='<div class="panel chartpanel"><div class="charthead"><h3>Course status overview</h3><small>Selected institute</small></div><div class="donutbox"><div class="donut" style="background:conic-gradient('+segments+')"><div class="middle"><b>'+(connected?pool.length:'—')+'</b><small>Students</small></div></div><div class="legend">'+parts.map(p=>'<button type="button" data-rst-filter="'+p.k+'"><i style="background:'+colors[p.k]+'"></i>'+labels[p.k]+'<b>'+(connected?p.count:'—')+'</b></button>').join('')+'</div></div></div><div class="panel chartpanel"><div class="charthead"><h3>Upcoming course completions</h3><small>Next 6 months</small></div><div class="barchart">'+months.map(x=>'<div class="barcol"><b>'+(connected?x.count:'—')+'</b><i style="height:'+Math.round(x.count/max*100)+'px"></i><small>'+esc(x.label)+'</small></div>').join('')+'</div></div>'}
function render(){const pool=scope(),list=filtered(),size=Number($('size').value)||10,max=Math.max(1,Math.ceil(list.length/size));page=Math.min(Math.max(1,page),max);const slice=list.slice((page-1)*size,page*size);renderChart(pool);
$('metrics').innerHTML=[['all','Total students','c','Current selection'],['active','Ongoing','g','More than 30 days'],['expiring','Expiring soon','y','Within 30 days'],['completed','Completed','r','Review for cleanup'],['missing','Date missing','','Needs verification']].map(([k,t,c,sub])=>'<button type="button" class="metric '+(filter===k?'selected':'')+'" data-rst-filter="'+k+'"><div class="label">'+t+'</div><strong class="num '+c+'">'+(connected?pool.filter(s=>k==='all'||status(s)===k).length:'—')+'</strong><small>'+sub+'</small></button>').join('');
$('filters').innerHTML=Object.entries(labels).map(([k,t])=>'<button type="button" class="filter '+(filter===k?'active':'')+'" data-rst-filter="'+k+'">'+t+' ('+(connected?pool.filter(s=>k==='all'||status(s)===k).length:'—')+')</button>').join('');
$('rows').innerHTML=slice.map(s=>{const k=status(s),n=days(s),p=progress(s),sub=n===null?'Registration date or duration unavailable':n<=0?Math.abs(n)+' days since completion':n+' days remaining';return '<tr><td><div class="studentname">'+esc(s.name||'Unnamed student')+'</div><div class="studentemail">'+esc(s.email||'Not provided')+'</div><small>'+esc(instituteName(s))+'</small></td><td data-label="Course"><b>'+esc(courseName(s))+'</b><small>Batch '+esc(s.batch||'Not recorded')+'</small></td><td data-label="Course dates"><small>Registered: '+fmt(s.registrationDate)+'</small><b>Ends: '+fmt(endDate(s))+'</b><small>'+(duration(s)?duration(s)+' months':'Duration not set')+'</small></td><td data-label="Course status"><span class="badge '+k+'">'+labels[k]+'</span><small>'+sub+'</small>'+(p===null?'':'<div class="courseprogress"><div class="progressrail" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p+'"><div class="progressfill '+k+'" style="width:'+p+'%"></div></div><div class="progressline"><span>Course progress</span><b>'+p+'%</b></div></div>')+'</td><td><div class="actions"><button type="button" class="btn" data-rst-view="'+esc(s.uid)+'">View Details</button>'+(k==='completed'?'<button type="button" class="btn danger" data-rst-clean="'+esc(s.uid)+'">Review Cleanup</button>':'')+'</div></td></tr>'}).join('');
$('empty').hidden=!!list.length;$('empty').textContent=connected?(complete?'No matching students.':'No records loaded for this selection yet.'):'Waiting for Firebase wiring. No sample records are displayed.';$('range').textContent=list.length?((page-1)*size+1)+'–'+Math.min(page*size,list.length)+' of '+list.length:connected?'0 of 0':'—';$('prev').disabled=page<=1;$('next').disabled=page>=max;$('manageCourses').disabled=!connected||!adapter?.saveDurations;by('rnTrackingLegacy').hidden=connected&&complete;by('rnTrackingConnection').hidden=connected&&complete;by('rnTrackingConnection').textContent=connected?'Student data may be incomplete. Existing roster remains available below.':'Tracking data wiring pending. Existing roster remains available below.'}
function chooseOptions(el,opts,allLabel){const old=el.value;el.replaceChildren();const all=new Option(allLabel,'all');el.add(all);for(const o of opts){el.add(new Option(o.name,o.id))}el.value=[...el.options].some(o=>o.value===old)?old:'all'}
function updateCourses(){const selected=$('institute').value,seen=new Set(),opts=[];for(const c of courses){if((selected==='all'||c.instituteId===selected)&&!seen.has(c.id)){seen.add(c.id);opts.push({id:c.id,name:c.name})}}chooseOptions($('course'),opts,'All courses')}
function openModal(title,subtitle,body){$('modalTitle').textContent=title;$('modalSub').textContent=subtitle;$('modalBody').innerHTML=body;$('modalBack').hidden=false;$('close').focus()}
function closeModal(){++modalSeq;$('modalBack').hidden=true;$('modalBody').replaceChildren();selected=null}
function view(s){selected=s;const entries=[['Student UID',s.uid],['Registered email',s.email||'Not provided'],['Mobile number',s.phone||'Not provided'],['Institute',instituteName(s)],['Course / Batch',courseName(s)+' / '+(s.batch||'Not recorded')],['Registration date (Auth)',fmt(s.registrationDate)],['Course duration',duration(s)?duration(s)+' months':'Not set'],['Course progress',progress(s)===null?'Not available':progress(s)+'%'],['Completion date',fmt(endDate(s))],['Course status',labels[status(s)]],['Authentication','Manual check required']];openModal(s.name||'Student Details','Student record', '<div class="details">'+entries.map(([a,b])=>'<div class="detail"><small>'+esc(a)+'</small><b>'+esc(b)+'</b></div>').join('')+'</div><div class="modalfoot"><button type="button" class="btn" data-rst-action="copyUid">Copy UID</button><button type="button" class="btn" data-rst-action="copyEmail">Copy Email</button>'+(status(s)==='completed'?'<button type="button" class="btn danger" data-rst-action="review">Review Cleanup</button>':'<button type="button" class="btn danger" data-rst-action="reviewWithdrawn">Review Withdrawn Student Cleanup</button>')+'<button type="button" class="btn" data-rst-action="close">Close</button></div>')}
async function review(s,isWithdrawn=false){if(!isWithdrawn&&status(s)!=='completed')return;selected=s;const seq=++modalSeq,ver=epoch;openModal(isWithdrawn?'Review Withdrawn Student Cleanup':'Review Student Cleanup',(s.name||'Student')+' · '+instituteName(s),'<div class="warn">Permanent deletion requires verified admin access, exact UID/institute and a fresh record inventory. Authentication deletion is manual. Backup is optional.</div><div class="detail"><small>Student UID</small><b>'+esc(s.uid)+'</b></div><div id="rst-reviewInventory" class="counts">Waiting for verified record inventory...</div><button type="button" class="btn" id="rst-backup" disabled>↓ Download backup (optional)</button>'+(isWithdrawn?'<div class="field"><label for="rst-withdrawReason">Withdrawal reason (required)</label><input id="rst-withdrawReason" placeholder="e.g. Student left before course completion" maxlength="200" autocomplete="off"></div>':'')+'<label class="confirm"><input type="checkbox" id="rst-ack"> I have reviewed this '+(isWithdrawn?'withdrawn ':'')+'student and understand that confirmed cleanup permanently deletes the identified records.</label><div class="field"><label for="rst-typed">Type student UID to confirm</label><input id="rst-typed" placeholder="Student UID" autocomplete="off"></div><div class="modalfoot"><button type="button" class="btn" data-rst-action="close">Cancel</button><button type="button" class="btn danger" id="rst-execute" disabled>Confirm Cleanup</button></div>');
const snapshot=()=>seq===modalSeq&&ver===epoch&&!$('modalBack').hidden&&selected?.uid===s.uid;let inventory=null,busy=false;const validate=()=>{const reasonOk=!isWithdrawn||($('withdrawReason')?.value.trim().length>=5);$('execute').disabled=!(snapshot()&&inventory?.verified===true&&inventory.uid===s.uid&&inventory.instituteId===s.instituteId&&adapter?.confirmCleanup&&reasonOk&&$('ack').checked&&$('typed').value.trim()===s.uid&&!busy)};$('ack').onchange=validate;$('typed').oninput=validate;if(isWithdrawn&&$('withdrawReason'))$('withdrawReason').oninput=validate;
if(!adapter?.loadCleanupPreview){$('reviewInventory').textContent='Cleanup wiring pending. No data can be deleted.';return}
try{inventory=await adapter.loadCleanupPreview({uid:s.uid,instituteId:s.instituteId});if(!snapshot())return;if(inventory?.verified!==true||inventory.uid!==s.uid||inventory.instituteId!==s.instituteId)throw new Error('Could not verify cleanup scope');if(!Array.isArray(inventory.records))throw new Error('Inventory unavailable');$('reviewInventory').innerHTML=inventory.records.map(r=>'<div class="countrow"><span>'+esc(r.label)+'</span><b>'+esc(r.count)+'</b></div>').join('');$('backup').disabled=!adapter.downloadBackup;validate()}catch(err){if(snapshot())$('reviewInventory').textContent=String(err.message||err)}
if(!snapshot())return;$('backup').onclick=async()=>{if(!snapshot()||!inventory?.verified)return;try{await adapter.downloadBackup({uid:s.uid,instituteId:s.instituteId,inventory});if(snapshot())notice('Backup downloaded')}catch(err){if(snapshot())notice(err.message||'Backup failed')}};
$('execute').onclick=async()=>{validate();if($('execute').disabled)return;busy=true;validate();try{const res=await adapter.confirmCleanup({uid:s.uid,instituteId:s.instituteId,inventory,typedUid:$('typed').value.trim(),confirmed:true,withdrawn:isWithdrawn,reason:isWithdrawn?($('withdrawReason')?.value.trim()||''):''});if(!snapshot())return;if(res?.success!==true)throw new Error('Cleanup incomplete. Check report before retrying.');closeModal();notice('Cleanup confirmed');adapter?.onRefresh?.()}catch(err){if(snapshot())notice(err.message||'Cleanup failed; verify records')}finally{busy=false;if(snapshot())validate()}}}
function manage(){if(!connected||!adapter?.saveDurations)return;const chosen=$('institute').value==='all'?institutes[0]?.id:$('institute').value;openModal('Manage Institute Courses','Course duration in calendar months','<div class="duration-grid"><div class="field"><label for="rst-courseInst">Institute</label><select id="rst-courseInst"></select></div><div class="notice">Registration date + duration determines course completion. Verify changes before saving.</div><div class="notice" id="rst-durationMsg" hidden></div><div id="rst-durationRows"></div></div><div class="modalfoot"><button type="button" class="btn" data-rst-action="close">Cancel</button><button type="button" class="btn primary" id="rst-durationSave">Save Duration</button></div>');for(const i of institutes)$('courseInst').add(new Option(i.name,i.id));$('courseInst').value=chosen||'';let shown=[];function showDurMsg(m){const el=$('durationMsg');if(el){el.textContent=m;el.hidden=!m;}notice(m);}function fields(){shown=courses.filter(c=>c.instituteId===$('courseInst').value&&!c.isComposite);showDurMsg('');$('durationRows').innerHTML=shown.map((c,i)=>'<div class="durationrow"><div><b>'+esc(c.name)+'</b><small>Duration (months)</small></div><input type="number" min="1" max="120" step="1" aria-label="Course duration" id="rst-dur'+i+'" value="'+esc(c.durationMonths??'')+'"></div>').join('')||'No assigned courses.'}$('courseInst').onchange=fields;fields();$('durationSave').onclick=async()=>{const instituteId=$('courseInst').value,updates=[];for(const [i,c] of shown.entries()){const raw=$('dur'+i).value.trim();if(!raw)continue;const n=Number(raw);if(!Number.isInteger(n)||n<1||n>120){showDurMsg('Enter 1–120 whole months for each course');return}if(n!==Number(c.durationMonths||0))updates.push({courseId:c.id,durationMonths:n})}if(!updates.length){showDurMsg('No duration changes to save');return}const seq=modalSeq,ver=epoch;$('durationSave').disabled=true;showDurMsg('');try{const result=await adapter.saveDurations({instituteId,updates});if(epoch!==ver||modalSeq!==seq)return;if(result?.success!==true)throw new Error('Duration save not confirmed');closeModal();notice('Course duration saved');adapter?.onRefresh?.()}catch(err){if(epoch===ver&&modalSeq===seq){$('durationSave').disabled=false;showDurMsg(err.message||'Save failed')}}}}
async function copy(text){
 const showCopyMsg=(m)=>{let el=$('copyMsg');if(!el&&$('modalBody')){el=document.createElement('div');el.id='rst-copyMsg';el.className='notice';$('modalBody').prepend(el);}if(el){el.textContent=m;el.hidden=false;}notice(m);};
 try{
  if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);}
  else{const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();const ok=document.execCommand('copy');ta.remove();if(!ok)throw new Error('Copy failed');}
  showCopyMsg('Copied');
 }catch{
  try{const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();const ok=document.execCommand('copy');ta.remove();if(ok){showCopyMsg('Copied');return;}}catch{}
  showCopyMsg('Clipboard unavailable. Select and copy the value manually.');
 }
}
by('rnTrackingView').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.rstFilter){filter=b.dataset.rstFilter;page=1;render()}if(b.dataset.rstView){const s=students.find(s=>s.uid===b.dataset.rstView);if(s)view(s)}if(b.dataset.rstClean){const s=students.find(s=>s.uid===b.dataset.rstClean);if(s)review(s)}});
$('modalBack').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.rstAction==='close')closeModal();if(b.dataset.rstAction==='review'&&selected)review(selected);if(b.dataset.rstAction==='reviewWithdrawn'&&selected)review(selected,true);if(b.dataset.rstAction==='copyUid'&&selected)copy(selected.uid);if(b.dataset.rstAction==='copyEmail'&&selected)copy(selected.email||'')});
let recycleRows=[];
let recycleSelected=new Set();
const isPurgeEligible=r=>r&&(r.status==='archived'||r.status==='restored');
function syncRecycleDropdown(sel){
 const wrap=sel?.nextElementSibling;if(!wrap?.classList.contains('rb-select-wrap'))return;
 const btn=wrap.querySelector('.rb-select-btn span'),menu=wrap.querySelector('.rb-select-menu');
 if(btn)btn.textContent=sel.selectedOptions[0]?.textContent||'Select';
 if(menu){
  menu.innerHTML=Array.from(sel.options).map((o,idx)=>'<button type="button" class="rb-select-opt'+(o.selected?' active':'')+'" data-rb-opt="'+idx+'">'+esc(o.textContent)+'</button>').join('');
 }
}
function installRecycleDropdown(sel){
 if(!sel)return;
 if(sel.nextElementSibling?.classList.contains('rb-select-wrap')){syncRecycleDropdown(sel);return;}
 sel.classList.add('rb-select-native');
 const wrap=document.createElement('div');wrap.className='rb-select-wrap';
 wrap.innerHTML='<button type="button" class="rb-select-btn" aria-haspopup="listbox" aria-expanded="false"><span></span><span aria-hidden="true">⌄</span></button><div class="rb-select-menu" role="listbox" hidden></div>';
 sel.after(wrap);
 const btn=wrap.querySelector('.rb-select-btn'),menu=wrap.querySelector('.rb-select-menu');
 const close=()=>{menu.hidden=true;btn.setAttribute('aria-expanded','false');};
 btn.onclick=e=>{e.stopPropagation();const open=menu.hidden;document.querySelectorAll('#rnRecycleView .rb-select-menu').forEach(m=>m.hidden=true);menu.hidden=!open;btn.setAttribute('aria-expanded',String(open));};
 menu.onclick=e=>{const opt=e.target.closest('[data-rb-opt]');if(!opt)return;const idx=Number(opt.dataset.rbOpt);if(sel.options[idx]){sel.selectedIndex=idx;syncRecycleDropdown(sel);close();sel.dispatchEvent(new Event('change',{bubbles:true}));}};
 document.addEventListener('click',e=>{if(!wrap.contains(e.target))close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden)close();});
 sel.addEventListener('change',()=>syncRecycleDropdown(sel));
 syncRecycleDropdown(sel);
}
async function loadRecycleBin(){
 if(!$('recycleRows'))return;
 const instSel=$('recycleInst');
 if(!institutes.length&&adapter?.onOpen){try{await adapter.onOpen();}catch(_){}}
 if(instSel){const prev=instSel.value||'all';instSel.innerHTML='<option value="all">All institutes</option>';institutes.forEach(i=>instSel.add(new Option(i.name,i.id)));if([...instSel.options].some(o=>o.value===prev))instSel.value=prev;}
 installRecycleDropdown($('recycleInst'));
 installRecycleDropdown($('recycleStatus'));
 recycleSelected.clear();
 $('recycleRows').innerHTML='';$('recycleEmpty').hidden=false;$('recycleEmpty').textContent='Loading Recycle Bin...';
 if(!adapter?.listRecycleBin){$('recycleEmpty').textContent='Recycle Bin adapter not wired.';return;}
 try{
  recycleRows=await adapter.listRecycleBin(instSel?instSel.value:'all');
  renderRecycleBin();
 }catch(e){$('recycleEmpty').textContent=e.message||'Failed to load Recycle Bin.';}
}
function getFilteredRecycleRows(){
 const q=($('recycleSearch')?.value||'').toLowerCase().trim();
 const stFilter=$('recycleStatus')?.value||'active';
 return recycleRows.filter(r=>{
  if(stFilter==='active'&&r.status==='restored')return false;
  if(stFilter==='restored'&&r.status!=='restored')return false;
  return !q||(r.name||'').toLowerCase().includes(q)||(r.uid||'').toLowerCase().includes(q);
 });
}
function updateRecycleSelControls(visibleList){
 const eligible=visibleList.filter(isPurgeEligible);
 const checkedCount=eligible.filter(r=>recycleSelected.has(r.id)).length;
 if($('recycleSelectAll')){
  $('recycleSelectAll').disabled=!eligible.length;
  $('recycleSelectAll').checked=eligible.length>0&&checkedCount===eligible.length;
 }
 if($('recycleDeleteSel')){
  $('recycleDeleteSel').disabled=recycleSelected.size===0;
  $('recycleDeleteSel').textContent='Delete Selected ('+recycleSelected.size+')';
 }
}
function renderRecycleBin(){
 if(!$('recycleRows'))return;
 const list=getFilteredRecycleRows();
 $('recycleRows').innerHTML=list.map(r=>{
  const inst=institutes.find(i=>i.id===r.institute_id)?.name||r.institute_id;
  const dt=r.archived_at?String(r.archived_at).slice(0,10):'—';
  const canRestore=r.status!=='restored'&&r.status!=='pending_cleanup';
  const canPurge=isPurgeEligible(r);
  const chk=canPurge?'<input type="checkbox" data-rb-chk="'+esc(r.id)+'"'+(recycleSelected.has(r.id)?' checked':'')+' aria-label="Select archive">':'';
  return '<tr><td>'+chk+'</td><td><b>'+esc(r.name||'Student')+'</b><br><small class="muted">'+esc(r.uid)+'</small></td><td>'+esc(inst)+'</td><td>'+esc(dt)+'</td><td><span class="pill">'+esc(r.status)+'</span></td><td style="text-align:right"><button type="button" class="btn small" data-rb-view="'+esc(r.id)+'">View</button> <button type="button" class="btn small" data-rb-dl="'+esc(r.id)+'">Download</button>'+(canRestore?' <button type="button" class="btn small primary" data-rb-restore="'+esc(r.id)+'">Restore</button>':'')+(canPurge?' <button type="button" class="btn small danger" data-rb-purge="'+esc(r.id)+'">Delete</button>':'')+'</td></tr>';
 }).join('');
 $('recycleEmpty').hidden=!!list.length;
 if(!list.length)$('recycleEmpty').textContent='No archived student records.';
 updateRecycleSelControls(list);
}
function openPurgeModal(ids){
 const targets=recycleRows.filter(r=>ids.includes(r.id)&&isPurgeEligible(r));
 if(!targets.length)return;
 const phrase='DELETE '+targets.length;
 openModal('Delete Permanently',targets.length+' archive'+(targets.length===1?'':'s')+' selected','<div class="warn">Permanent purge removes the Supabase archive metadata and backup payload. Restore will no longer be possible from Recycle Bin. Active Firebase profiles, attendance, and Firebase Auth accounts are NOT touched.</div><div class="field"><label for="rst-purgeConfirm">Type <b>'+esc(phrase)+'</b> to confirm</label><input id="rst-purgeConfirm" placeholder="'+esc(phrase)+'" autocomplete="off"></div><div class="notice" id="rst-purgeMsg" hidden></div><div class="modalfoot"><button type="button" class="btn" id="rst-purgeCancel">Cancel</button><button type="button" class="btn danger" id="rst-purgeExec" disabled>Delete Permanently</button></div>');
 $('purgeCancel').onclick=closeModal;
 $('purgeConfirm').oninput=()=>{$('purgeExec').disabled=$('purgeConfirm').value.trim()!==phrase;};
 $('purgeExec').onclick=async()=>{
  $('purgeExec').disabled=true;
  try{
   if(!adapter?.purgeRecycleArchives)throw new Error('Purge adapter not wired.');
   const res=await adapter.purgeRecycleArchives(targets.map(t=>t.id));
   if(res?.success!==true)throw new Error(res?.error||'Permanent delete failed');
   closeModal();notice('Deleted '+targets.length+' archive'+(targets.length===1?'':'s')+' permanently');
   await loadRecycleBin();
  }catch(err){$('purgeMsg').textContent=err.message||'Delete failed';$('purgeMsg').hidden=false;$('purgeExec').disabled=false;}
 };
}
if($('recycleTab'))$('recycleTab').onclick=()=>switchView('recycle');
if($('recycleBack'))$('recycleBack').onclick=()=>switchView('overview');
if($('recycleInst'))$('recycleInst').onchange=loadRecycleBin;
if($('recycleStatus'))$('recycleStatus').onchange=()=>{recycleSelected.clear();renderRecycleBin();};
if($('recycleSearch'))$('recycleSearch').oninput=renderRecycleBin;
if($('recycleSelectAll'))$('recycleSelectAll').onchange=e=>{
 const eligible=getFilteredRecycleRows().filter(isPurgeEligible);
 if(e.target.checked)eligible.forEach(r=>recycleSelected.add(r.id));
 else eligible.forEach(r=>recycleSelected.delete(r.id));
 renderRecycleBin();
};
if($('recycleDeleteSel'))$('recycleDeleteSel').onclick=()=>openPurgeModal([...recycleSelected]);
if(by('rnRecycleView'))by('rnRecycleView').addEventListener('change',e=>{
 const chk=e.target.closest('[data-rb-chk]');if(!chk)return;
 if(chk.checked)recycleSelected.add(chk.dataset.rbChk);else recycleSelected.delete(chk.dataset.rbChk);
 updateRecycleSelControls(getFilteredRecycleRows());
});
if(by('rnRecycleView'))by('rnRecycleView').addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 const id=b.dataset.rbView||b.dataset.rbDl||b.dataset.rbRestore||b.dataset.rbPurge;if(!id)return;
 const row=recycleRows.find(x=>x.id===id);if(!row)return;
 if(b.dataset.rbPurge){openPurgeModal([id]);return;}
 const instName=institutes.find(i=>i.id===row.institute_id)?.name||row.institute_id;
 const countsArr=Array.isArray(row.record_counts)?row.record_counts:[];
 const countsHtml=countsArr.length?countsArr.map(c=>'<div class="countrow"><span>'+esc(c.label)+'</span><b>'+esc(c.count)+'</b></div>').join(''):'<div class="muted">No record counts recorded.</div>';
 if(b.dataset.rbView){
  try{const p=await adapter.getRecyclePayload(id);const prof=p?.payload?.docs?.profile?.data||{};openModal('Archived Backup',(row.name||'Student')+' · '+row.uid,'<div class="details"><div class="detail"><small>Student UID</small><b>'+esc(row.uid)+'</b></div><div class="detail"><small>Institute</small><b>'+esc(instName)+'</b></div><div class="detail"><small>Email</small><b>'+esc(row.email||prof.email||'Not provided')+'</b></div><div class="detail"><small>Reason</small><b>'+esc(row.reason||'—')+'</b></div></div><div class="counts">'+countsHtml+'</div><details style="margin-top:8px"><summary class="muted" style="cursor:pointer">Raw backup JSON</summary><pre style="max-height:40vh;overflow:auto;font-size:12px;background:#09111e;padding:10px;border-radius:8px;margin-top:6px">'+esc(JSON.stringify(p.payload,null,2))+'</pre></details><div class="modalfoot"><button type="button" class="btn" data-rst-action="close">Close</button></div>');$('modalBody').querySelector('[data-rst-action="close"]').onclick=closeModal;}catch(err){notice(err.message||'Failed to load payload')}
 }else if(b.dataset.rbDl){
  try{const p=await adapter.getRecyclePayload(id);const url=URL.createObjectURL(new Blob([JSON.stringify(p.payload,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='recycle_backup_'+row.uid+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}catch(err){notice(err.message||'Download failed')}
 }else if(b.dataset.rbRestore){
  openModal('Restore Student',(row.name||'Student')+' · '+row.uid,'<div class="warn">Restores archived profile and child records to the same UID. Existing records will not be overwritten.</div><div class="details"><div class="detail"><small>Target UID</small><b>'+esc(row.uid)+'</b></div><div class="detail"><small>Target Institute</small><b>'+esc(instName)+'</b></div></div><div class="counts">'+countsHtml+'</div><div class="field"><label for="rst-restoreUid">Type student UID to confirm</label><input id="rst-restoreUid" placeholder="'+esc(row.uid)+'" autocomplete="off"></div><div class="notice" id="rst-restoreMsg" hidden></div><div class="modalfoot"><button type="button" class="btn" id="rst-restoreCancel">Cancel</button><button type="button" class="btn primary" id="rst-restoreExec" disabled>Confirm Restore</button></div>');
  $('restoreCancel').onclick=closeModal;
  $('restoreUid').oninput=()=>{$('restoreExec').disabled=$('restoreUid').value.trim()!==row.uid;};
  $('restoreExec').onclick=async()=>{
   $('restoreExec').disabled=true;
   try{const res=await adapter.restoreStudent({recycleId:row.id,uid:row.uid,instituteId:row.institute_id,typedUid:$('restoreUid').value.trim()});if(res?.success!==true)throw new Error(res?.error||'Restore failed');closeModal();notice('Student restored');loadRecycleBin();}catch(err){$('restoreMsg').textContent=err.message||'Restore failed';$('restoreMsg').hidden=false;$('restoreExec').disabled=false;}
  };
 }
});
$('overviewTab').onclick=$('back').onclick=()=>switchView('overview');$('studentTab').onclick=()=>switchView('students');$('manageCourses').onclick=manage;$('institute').onchange=()=>{page=1;updateCourses();render();adapter?.onInstituteChange?.($('institute').value)};$('course').onchange=$('size').onchange=$('search').oninput=()=>{page=1;render()};$('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};$('close').onclick=closeModal;$('modalBack').onclick=e=>{if(e.target===$('modalBack'))closeModal()};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modalBack').hidden)closeModal()});
function clear(){epoch++;connected=false;complete=false;adapter=null;students=[];institutes=[];courses=[];filter='all';page=1;closeModal();$('search').value='';chooseOptions($('institute'),[],'All institutes');updateCourses();switchView('overview');render()}
new MutationObserver(()=>{if(getComputedStyle(by('attendanceDashboardSection')).display==='none')clear()}).observe(by('attendanceDashboardSection'),{attributes:true,attributeFilter:['style','hidden']});
window.RNStudentTrackingUI=Object.freeze({
 setData(data){if(!data||data.verifiedAdmin!==true||getComputedStyle(by('attendanceDashboardSection')).display==='none')return false;if(!$('modalBack').hidden)closeModal();epoch++;connected=true;complete=data.complete===true;institutes=Array.isArray(data.institutes)?data.institutes.slice():[];students=Array.isArray(data.students)?data.students.filter(s=>typeof s.uid==='string'&&s.uid&&typeof s.instituteId==='string'):[];courses=Array.isArray(data.courses)?data.courses.slice():[];chooseOptions($('institute'),institutes,'All institutes');updateCourses();render();return true},
 setAdapter(callbacks){adapter=callbacks||null;render()},clear,refresh:render,addMonths
});
render();
})();
