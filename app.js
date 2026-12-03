{
const DAYK=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const DL=['Su','M','T','W','R','F','Sa'], DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const PAL=['#1240e0','#d6336c','#0f8a7e','#c77700','#7048e8','#2f9e44','#e8590c','#1c7ed6','#ae3ec9','#5c940d','#c92a2a','#0c8599'];
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pt=t=>{if(!t||!/^\d{3,4}$/.test(t))return null;t=t.padStart(4,'0');return +t.slice(0,2)*60+ +t.slice(2)};
const pd=s=>{const m=/^(\d+)\/(\d+)\/(\d{4})$/.exec(s||'');return m?Date.UTC(+m[3],m[1]-1,+m[2]):null};
const hm=m=>{let h=Math.floor(m/60),mi=m%60,ap=h>=12?'PM':'AM';h=h%12||12;return{t:h+':'+String(mi).padStart(2,'0'),ap}};
const range=(a,b)=>{const x=hm(a),y=hm(b);return x.ap===y.ap?`${x.t}–${y.t} ${y.ap}`:`${x.t} ${x.ap}–${y.t} ${y.ap}`};
const dstr=ds=>ds.map(d=>DL[d]).join('');
const LS={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const IDB={
 open(){return new Promise((ok,no)=>{try{const r=indexedDB.open('yusb',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}})},
 async get(k){const db=await this.open();return new Promise((ok,no)=>{const q=db.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})},
 async set(k,v){const db=await this.open();return new Promise((ok,no)=>{const t=db.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=ok;t.onerror=()=>no(t.error)})}};

let DS=null,SEC=[],BY=new Map(),preview=null,limit=150;
const F={q:'',fits:false,fitMode:'all',open:false,hidePlanned:false,sort:'code',group:'none',days:new Set([0,1,2,3,4,5,6]),from:null,to:null,f:{}};
const FACETS=[
 {id:'pot',name:'Part of term',vals:s=>[s.pot||'—'],tip:v=>DS.pots[v]},
 {id:'subj',name:'Subject',vals:s=>[s.subjLabel]},
 {id:'attr',name:'Category',vals:s=>s.attrs.length?s.attrs.map(a=>a.desc):['(no category)']},
 {id:'instr',name:'Instructor',vals:s=>s.instr.length?s.instr:['Staff / TBA']},
 {id:'campus',name:'Campus',vals:s=>[s.campus||'—']},
 {id:'method',name:'Instruction',vals:s=>[s.method||'—']},
 {id:'sched',name:'Type',vals:s=>[s.sched||'—']},
 {id:'credits',name:'Credits',vals:s=>[s.creditsText]},
];
FACETS.forEach(f=>F.f[f.id]=new Set());
const showAll={};let FQ='';

const TA=document.createElement('textarea');
const de=o=>{if(typeof o==='string'){if(!o.includes('&'))return o;TA.innerHTML=o;return TA.value}
 if(Array.isArray(o))return o.map(de);if(o&&typeof o==='object'){for(const k in o)o[k]=de(o[k]);return o}return o};
function norm(r){
 r=de(r);
 const mt=(r.meetingsFaculty||[]).map(m=>m.meetingTime||m).filter(Boolean);
 const meetings=mt.map(t=>({days:DAYK.map((k,i)=>t[k]?i:-1).filter(i=>i>=0),start:pt(t.beginTime),end:pt(t.endTime),
  bldg:t.buildingDescription||t.building||'',bcode:t.building||'',room:t.room||'',type:t.meetingTypeDescription||t.meetingType||'',sd:pd(t.startDate),ed:pd(t.endDate),sdT:t.startDate||'',edT:t.endDate||''}));
 const timed=meetings.filter(m=>m.start!=null&&m.end!=null&&m.days.length);
 const instr=[...new Set([...(r.faculty||[]),...(r.meetingsFaculty||[]).flatMap(m=>m.faculty||[])].map(f=>f.displayName).filter(Boolean))];
 const emails=[...new Set((r.faculty||[]).map(f=>f.emailAddress).filter(Boolean))];
 const lo=r.creditHourLow??r.creditHours,hi=r.creditHourHigh;
 const credits=+(r.creditHours??lo??0)||0;
 const subj=r.subject||'',num=r.courseNumber||'';
 const s={key:(r.term||'')+':'+r.courseReferenceNumber,crn:String(r.courseReferenceNumber||''),term:r.term,subj,num,seq:r.sequenceNumber||'',
  code:subj+' '+num,title:r.courseTitle||'',subjLabel:`${r.subjectDescription||subj} (${subj})`,credits,creditsText:hi&&lo!=null&&hi!==lo?`${lo}–${hi}`:String(credits),
  campus:r.campusDescription||'',sched:r.scheduleTypeDescription||'',method:r.instructionalMethodDescription||'',pot:r.partOfTerm||'',
  max:r.maximumEnrollment,enr:r.enrollment,avail:r.seatsAvailable,waitCap:r.waitCapacity,waitCount:r.waitCount,open:r.openSection??(r.seatsAvailable>0),
  instr,emails,attrs:(r.sectionAttributes||[]).map(a=>({code:a.code,desc:String(a.description||a.code||'').trim()})),
  meetings,timed,desc:r._description||'',raw:r,linked:r.isSectionLinked,xlist:r.crossList};
 s.first=timed.length?Math.min(...timed.map(m=>m.days[0]*1440+m.start)):1e9;
 s.dayset=[...new Set(timed.flatMap(m=>m.days))].sort();
 s.hay=[s.code,subj+num,s.title,s.subjLabel,s.crn,s.instr.join(' '),s.attrs.map(a=>a.desc+' '+a.code).join(' '),s.campus,s.method,s.desc].join(' ').toLowerCase();
 return s;
}
function ingest(obj,source){
 let arr=Array.isArray(obj)?obj:obj.sections||obj.data;
 if(!Array.isArray(arr)||!arr.length||!arr[0].courseReferenceNumber)throw new Error('That doesn’t look like Banner section data (no courseReferenceNumber found).');
 const first=arr[0];
 DS={term:obj.term||first.term||'',termDesc:obj.termDesc||first.termDesc||first.term||'',fetched:obj.fetched||'',sample:!!obj.sample,source,n:arr.length,pots:obj.partsOfTerm||{}};
 SEC=arr.map(norm);BY=new Map(SEC.map(s=>[s.key,s]));
 FACETS.forEach(f=>F.f[f.id].clear());
 const anyTime=SEC.flatMap(s=>s.timed);
 calRange=anyTime.length?[Math.max(6,Math.floor(Math.min(...anyTime.map(m=>m.start))/60)),Math.min(24,Math.ceil(Math.max(...anyTime.map(m=>m.end))/60))]:[8,22];
 hasSat=SEC.some(s=>s.dayset.includes(6));
 buildTimeSel();loadPlans();renderAll();loadFinals();
}
let calRange=[8,22],hasSat=false;

/* plans */
let P=null;
function loadPlans(){const all=LS.get('yusb.plans',{});P=all[DS.term]||{active:'a',list:[{id:'a',name:'Plan A',items:[]}]};
 P.list.forEach(p=>p.items=p.items.filter(i=>BY.has(i.key)));}
function savePlans(){const all=LS.get('yusb.plans',{});all[DS.term]=P;LS.set('yusb.plans',all)}
const plan=()=>P.list.find(p=>p.id===P.active)||P.list[0];
const inPlan=k=>plan().items.find(i=>i.key===k);
function toggle(k){const p=plan(),i=p.items.findIndex(x=>x.key===k);if(i>=0)p.items.splice(i,1);else p.items.push({key:k,req:false,c:nextColor(p)});savePlans();renderAll()}
function nextColor(p){const used=new Set(p.items.map(i=>i.c));for(let i=0;i<PAL.length;i++)if(!used.has(i))return i;return p.items.length%PAL.length}

/* logic */
function clash(a,b){for(const x of a.timed)for(const y of b.timed){if(!x.days.some(d=>y.days.includes(d)))continue;if(!(x.start<y.end&&y.start<x.end))continue;
 if(x.sd!=null&&y.sd!=null&&x.ed!=null&&y.ed!=null&&(x.ed<y.sd||y.ed<x.sd))continue;return true}return false}
function anchors(){return plan().items.filter(i=>F.fitMode==='all'||i.req).map(i=>BY.get(i.key))}
function conflictsOf(s,list){return list.filter(o=>o.key!==s.key&&clash(s,o))}
function baseOK(s,ctx){
 if(ctx.toks.length&&!ctx.toks.every(t=>s.hay.includes(t)))return false;
 if(F.open&&!(s.avail>0))return false;
 if(F.hidePlanned&&ctx.plannedCourses.has(s.code)&&!inPlan(s.key))return false;
 if(!s.dayset.every(d=>F.days.has(d)))return false;
 if(F.from!=null&&s.timed.some(m=>m.start<F.from))return false;
 if(F.to!=null&&s.timed.some(m=>m.end>F.to))return false;
 if(F.fits&&!inPlan(s.key)&&ctx.anch.some(o=>clash(s,o)))return false;
 return true}
const facetOK=(s,skip)=>FACETS.every(f=>f.id===skip||!F.f[f.id].size||f.vals(s).some(v=>F.f[f.id].has(v)));

function renderAll(){renderSrc();renderResults();renderPlan()}
function renderSrc(){
 if(!DS){$('#src').innerHTML='No data loaded yet.';return}
 const when=DS.fetched?new Date(DS.fetched).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}):'';
 const opts=TERMS.some(x=>x.term===DS.term)?TERMS:[{term:DS.term,termDesc:DS.termDesc},...TERMS];
 const name=TERMS.length>1?`<select id="termSel" aria-label="Semester">${opts.map(x=>`<option value="${esc(x.term)}" ${x.term===DS.term?'selected':''}>${esc(x.termDesc)}</option>`).join('')}</select>`:`<b>${esc(DS.termDesc)}</b>`;
 $('#src').innerHTML=DS.sample?`${name} · sample sections, not real YU data. Load your term file to replace them.`
  :`${name} · ${DS.n} sections${when?' · pulled '+esc(when):''}`;
}
/* semesters: data/terms.json lists the published terms (newest first), each in data/<term>.json */
let TERMS=[];
const getJSON=async u=>{try{const r=await fetch(u,{cache:'no-cache'});return r.ok?await r.json():null}catch(e){return null}};
async function switchTerm(t){LS.set('yusb.term',t);$('#src').textContent='Loading…';const d=await getJSON(`data/${t}.json`);
 try{if(!d)throw 0;ingest(d,'saved')}catch(e){renderSrc();$('#src').insertAdjacentText('beforeend',' · couldn’t load that semester')}}
function ctxNow(){const p=plan();return{toks:F.q.toLowerCase().split(/\s+/).filter(Boolean),anch:anchors(),plannedCourses:new Set(p.items.map(i=>BY.get(i.key).code))}}
function renderResults(){
 if(!DS){$('#results').innerHTML='<div class="empty">Load a term file to start.</div>';$('#count').textContent='';$('#fgrid').innerHTML='';return}
 const ctx=ctxNow(),base=SEC.filter(s=>baseOK(s,ctx));
 // facets with counts that respect every other active filter
 const fq=FQ.trim().toLowerCase();
 $('#fgrid').innerHTML=(fq?'':dayTimeHTML())+FACETS.map(f=>{
  const cnt=new Map();for(const s of base)if(facetOK(s,f.id))for(const v of new Set(f.vals(s)))cnt.set(v,(cnt.get(v)||0)+1);
  for(const v of F.f[f.id])if(!cnt.has(v))cnt.set(v,0);
  const vals=[...cnt].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  if(vals.length<2&&!F.f[f.id].size)return'';
  if(fq){const m=v=>(v+' '+(f.tip?.(v)||'')).toLowerCase().includes(fq),hit=vals.filter(([v])=>m(v)||F.f[f.id].has(v));if(!hit.some(([v])=>m(v)))return'';vals.splice(0,vals.length,...hit)}
  const cap=showAll[f.id]||fq?1e9:0,sel=F.f[f.id],shown=vals.filter(([v],i)=>i<cap||sel.has(v));
  return `<div class="fg"><h3>${f.name}${sel.size?`<small data-clear="${f.id}" role="button" tabindex="0">clear ${sel.size}</small>`:''}</h3><div class="chips">${
   shown.map(([v,n])=>`<button class="chip" data-f="${f.id}" data-v="${esc(v)}"${f.tip?.(v)?` title="${esc(f.tip(v))}"`:''} aria-pressed="${sel.has(v)}" ${!n&&!sel.has(v)?'disabled':''}>${esc(v)}<span>${n}</span></button>`).join('')}</div>${
   fq?'':showAll[f.id]?`<button class="more" data-more="${f.id}">Show fewer</button>`:vals.length>shown.length?`<button class="more" data-more="${f.id}">Show all ${vals.length}</button>`:''}</div>`}).join('')||(fq?'<div class="empty">No filters match.</div>':'');
 let res=base.filter(s=>facetOK(s));
 const nAct=FACETS.reduce((a,f)=>a+F.f[f.id].size,0)+(F.days.size<7?1:0)+(F.from!=null)+(F.to!=null);
 $('#ffold').textContent=nAct?`Filters (${nAct})`:'Filters';
 const cmp={code:(a,b)=>a.subj.localeCompare(b.subj)||a.num.localeCompare(b.num,undefined,{numeric:true})||a.seq.localeCompare(b.seq),
  time:(a,b)=>a.first-b.first,seats:(a,b)=>(b.avail??-1)-(a.avail??-1),credits:(a,b)=>b.credits-a.credits,instr:(a,b)=>(a.instr[0]||'~').localeCompare(b.instr[0]||'~'),title:(a,b)=>a.title.localeCompare(b.title)};
 res.sort((a,b)=>cmp[F.sort](a,b)||cmp.code(a,b));
 $('#count').textContent=`${res.length} of ${SEC.length} sections${nAct||F.q||F.fits||F.open||F.hidePlanned?' match':''}${F.fits?` · fitting around ${ctx.anch.length} class${ctx.anch.length===1?'':'es'}`:''}`;
 if(!res.length){$('#results').innerHTML='<div class="empty">Nothing matches. Loosen a filter or turn off “Fits around”.</div>';return}
 const all=plan().items.map(i=>BY.get(i.key));
 let html='',shown=0;
 if(F.group==='none'){res.slice(0,limit).forEach(s=>html+=rowHTML(s,all));shown=Math.min(limit,res.length)}
 else{const g=new Map(),gv={subj:s=>[s.subjLabel],attr:s=>s.attrs.length?s.attrs.map(a=>a.desc):['(no category)'],days:s=>[s.dayset.length?dstr(s.dayset):'No set time'],instr:s=>s.instr.length?s.instr:['Staff / TBA'],campus:s=>[s.campus||'—']}[F.group];
  for(const s of res)for(const v of gv(s)){if(!g.has(v))g.set(v,[]);g.get(v).push(s)}
  const keys=[...g.keys()].sort((a,b)=>F.group==='days'?(g.get(a)[0].first-g.get(b)[0].first):a.localeCompare(b));
  for(const k of keys){if(shown>=limit)break;const list=g.get(k);html+=`<div class="ghead">${esc(k)}<span>${list.length}</span></div>`;for(const s of list){if(shown>=limit)break;html+=rowHTML(s,all);shown++}}}
 if(shown<res.length)html+=`<button class="btn" id="moreRes" style="width:100%">Show more (${res.length-shown} left)</button>`;
 $('#results').innerHTML=html;
}
function whenHTML(s){if(!s.timed.length)return'<span class="when">No set time</span>';
 return s.timed.map(m=>`<span class="when">${dstr(m.days)} ${range(m.start,m.end)}${s.timed.length>1&&m.type?' · '+esc(m.type):''}</span>`).join('')}
function rowHTML(s,all){
 const ip=inPlan(s.key),cf=ip?[]:conflictsOf(s,all),same=!ip&&all.some(o=>o.code===s.code);
 const full=!(s.avail>0);
 return `<article class="row${ip?' inplan':''}${cf.length?' bad':''}" data-k="${esc(s.key)}">
 <div><div><span class="code">${esc(s.code)}</span><span class="sec">${s.seq?'Sec '+esc(s.seq)+' · ':''}CRN ${esc(s.crn)}</span></div>
 <div class="rt">${esc(s.title)}</div>
 <div class="meta">${whenHTML(s)}<span>${esc(s.instr.join(', ')||'Staff')}</span>${s.campus?`<span>${esc(s.campus)}</span>`:''}${s.method&&s.method!=='In Person'?`<span>${esc(s.method)}</span>`:''}</div>
 ${s.attrs.length?`<div>${s.attrs.map(a=>`<span class="tag">${esc(a.desc)}</span>`).join('')}</div>`:''}
 ${cf.length?`<div class="warnl">Conflicts with ${cf.map(o=>esc(o.code)).join(', ')}</div>`:''}${same?`<div class="warnl" style="color:var(--mute)">Another section of this course is in your plan</div>`:''}
 </div><div class="side"><span class="seats${full?' full':''}">${s.avail!=null?(full?'Full':`${s.avail}/${s.max} open`):''}${full&&s.waitCap?` · WL ${s.waitCount}/${s.waitCap}`:''}</span><span class="cr">${esc(s.creditsText)} cr</span>
 <button class="btn sm add" data-add="${esc(s.key)}">${ip?'Remove':'Add'}</button></div></article>`}

function dayTimeHTML(){
 const days=[0,1,2,3,4,5].concat(hasSat?[6]:[]);
 return `<div class="fg"><h3>Days I’m free to take classes</h3><div class="chips">${days.map(d=>`<button class="chip" data-day="${d}" aria-pressed="${F.days.has(d)}">${DN[d]}</button>`).join('')}</div></div>
 <div class="fg"><h3>Time window</h3><div class="timesel"><div><label for="tFrom">Start at or after</label>${tsel('tFrom',F.from)}</div><div><label for="tTo">End by</label>${tsel('tTo',F.to)}</div></div></div>`}
let TIMES=[];
function buildTimeSel(){TIMES=[];for(let m=calRange[0]*60;m<=calRange[1]*60;m+=30)TIMES.push(m)}
function tsel(id,v){return `<select id="${id}"><option value="">Any</option>${TIMES.map(m=>{const x=hm(m);return`<option value="${m}" ${v===m?'selected':''}>${x.t} ${x.ap}</option>`}).join('')}</select>`}

function clashSet(secs){const out=new Set();for(let a=0;a<secs.length;a++)for(let b=a+1;b<secs.length;b++)if(clash(secs[a].s,secs[b].s)){out.add(secs[a].s.key);out.add(secs[b].s.key)}return out}
// Sort one day's events and split overlapping ones into side-by-side lanes: sets e.L (lane) and e.n (lanes in its cluster).
function layoutDay(list){list.sort((a,b)=>a.m.start-b.m.start||b.m.end-a.m.end);
 let cl=[],end=-1;const flush=()=>{const lanes=[];for(const e of cl){let L=lanes.findIndex(x=>x<=e.m.start);if(L<0){L=lanes.length;lanes.push(0)}lanes[L]=e.m.end;e.L=L}for(const e of cl)e.n=lanes.length;cl=[]};
 for(const e of list){if(e.m.start>=end&&cl.length)flush();cl.push(e);end=Math.max(end,e.m.end)}flush();return list}
function renderPlan(){
 if(!DS){$('#planbar').innerHTML='';$('#sum').innerHTML='';$('#cal').innerHTML='';$('#items').innerHTML='';return}
 const p=plan(),secs=p.items.map(i=>({i,s:BY.get(i.key)}));
 $('#planbar').innerHTML=renaming?`<input id="rn" value="${esc(p.name)}" aria-label="Plan name"><button class="btn sm pri" data-pa="rnok">Save</button>`:
  `<select id="planSel" aria-label="Plan">${P.list.map(x=>`<option value="${x.id}" ${x.id===p.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select>
  <button class="btn sm" data-pa="new">New</button><button class="btn sm" data-pa="dup">Duplicate</button><button class="btn sm" data-pa="ren">Rename</button>
  ${P.list.length>1?`<button class="btn sm" data-pa="del">${delArm?'Really delete?':'Delete'}</button>`:''}<button class="btn sm" data-pa="crn" style="margin-left:auto">Copy CRNs</button><button class="btn sm" data-pa="img">Save image</button>${FIN?'<button class="btn sm" data-pa="fin">Finals</button>':''}`;
 const clashes=clashSet(secs);
 const cr=secs.reduce((t,x)=>t+x.s.credits,0),req=secs.filter(x=>x.i.req);
 $('#sum').innerHTML=`<div><b>${cr}</b> <span>credits</span></div><div><b>${secs.length}</b> <span>classes${req.length?` · ${req.length} required`:''}</span></div>${clashes.size?`<span class="bad">${clashes.size} classes overlap</span>`:''}<span id="copied"></span>`;
 // calendar
 const days=[0,1,2,3,4,5].concat(hasSat?[6]:[]),PX=42,[h0,h1]=calRange,top=h0*60,H=(h1-h0)*PX;
 const ev=days.map(()=>[]);
 const pv=preview&&!inPlan(preview)?BY.get(preview):null;
 for(const {i,s} of secs)for(const m of s.timed)for(const d of m.days){const k=days.indexOf(d);if(k>=0)ev[k].push({s,m,i,ghost:false})}
 const pvClash=pv&&secs.some(x=>clash(pv,x.s));
 if(pv)for(const m of pv.timed)for(const d of m.days){const k=days.indexOf(d);if(k>=0)ev[k].push({s:pv,m,ghost:true})}
 const col=ev.map(list=>layoutDay(list).map(e=>{const n=e.n,y=(e.m.start-top)/60*PX,h=Math.max(16,(e.m.end-e.m.start)/60*PX-2);
    const c=e.ghost?'':PAL[e.i.c%PAL.length],room=[e.m.bldg,e.m.room].filter(Boolean).join(' ');
    return `<div class="blk${e.ghost?' ghost':''}${e.ghost?(pvClash?' clash':''):(clashes.has(e.s.key)?' clash':'')}${e.i&&e.i.req?' req':''}" ${e.ghost?'':`data-open="${esc(e.s.key)}"`} style="--c:${c};top:${y}px;height:${h}px;left:calc(${e.L/n*100}% + 2px);width:calc(${100/n}% - 4px)" title="${esc(e.s.code+' '+e.s.title+' · '+range(e.m.start,e.m.end)+(room?' · '+room:''))}"><b>${esc(e.s.code)}</b>${h>36?`<i>${hm(e.m.start).t}–${hm(e.m.end).t}</i>`:''}${h>58&&room?`<br><i>${esc(room)}</i>`:''}</div>`}).join(''));
 let gut='';for(let h=h0+1;h<h1;h++){const x=hm(h*60);gut+=`<span style="top:${(h-h0)*PX}px">${x.t.replace(':00','')}${x.ap[0].toLowerCase()}</span>`}
 $('#cal').innerHTML=`<div class="cal" style="--nd:${days.length};--px:${PX}px"><div class="calh"><div></div>${days.map(d=>`<div>${DN[d]}</div>`).join('')}</div>
  <div class="calb" style="height:${H}px"><div class="gut">${gut}</div>${col.map(c=>`<div class="day">${c}</div>`).join('')}</div></div>`;
 $('#calnote').textContent=pv?`Previewing ${pv.code}${pv.timed.length?'':' (no set meeting time)'}${pvClash?' — it overlaps your plan':''}`:secs.length?'':'Hover a class in the list to preview it here; Add puts it on the grid.';
 const notime=secs.filter(x=>!x.s.timed.length);
 $('#items').innerHTML=secs.map(({i,s})=>`<div class="item" style="--c:${PAL[i.c%PAL.length]}"><span class="sw"></span>
  <div class="nm" data-open="${esc(s.key)}"><span class="code">${esc(s.code)}</span><span class="sec">${s.seq?'Sec '+esc(s.seq)+' · ':''}CRN ${esc(s.crn)} · ${esc(s.creditsText)} cr</span><div class="rt">${esc(s.title)}</div>
  <div class="meta">${whenHTML(s)}<span>${esc(s.instr.join(', ')||'Staff')}</span></div>${clashes.has(s.key)?'<div class="warnl">Overlaps another class</div>':''}</div>
  <div class="acts"><button class="btn sm pin" data-req="${esc(s.key)}" aria-pressed="${!!i.req}" title="Required classes stay fixed when you filter by “Fits around required only”">Required</button><button class="btn sm" data-add="${esc(s.key)}">Remove</button></div></div>`).join('')
  +(notime.length?`<div class="notime">Not on the grid (no set time): ${notime.map(x=>esc(x.s.code)).join(', ')}</div>`:'');
 $('#tP').textContent=`Schedule (${secs.length})`;
}
let renaming=false,delArm=false;

function openModal(k){const s=BY.get(k);if(!s)return;const ip=inPlan(k);
 const flat=[];(function walk(o,pre){for(const [key,v] of Object.entries(o)){if(key==='class')continue;const p=pre?pre+'.'+key:key;
  if(v&&typeof v==='object')walk(v,p);else if(v!==null&&v!==''&&v!==false)flat.push([p,v])}})(s.raw,'');
 $('#modal').innerHTML=`<div class="mhead"><div><span class="code">${esc(s.code)}</span><span class="sec">${s.seq?'Section '+esc(s.seq)+' · ':''}CRN ${esc(s.crn)}</span><h2>${esc(s.title)}</h2></div>
 <div style="display:flex;gap:8px"><button class="btn ${ip?'':'pri'}" data-add="${esc(k)}">${ip?'Remove':'Add to plan'}</button><button class="btn" data-close>Close</button></div></div>
 <div class="kv"><div><small>Credits</small>${esc(s.creditsText)}</div><div><small>Seats</small>${s.avail!=null?`${s.avail} open of ${s.max} (${s.enr} enrolled)`:'—'}</div>
 <div><small>Waitlist</small>${s.waitCap?`${s.waitCount} of ${s.waitCap}`:'None'}</div><div><small>Campus</small>${esc(s.campus||'—')}</div>
 <div><small>Instruction</small>${esc(s.method||'—')}</div><div><small>Type</small>${esc(s.sched||'—')}</div><div><small>Part of term</small><span title="${esc(DS.pots[s.pot]||'')}">${esc(s.pot||'—')}</span></div><div><small>Subject</small>${esc(s.subjLabel)}</div></div>
 <h3>Meetings</h3><table><thead><tr><th>Days</th><th>Time</th><th>Where</th><th>Type</th><th>Dates</th></tr></thead><tbody>${s.meetings.map(m=>`<tr><td>${m.days.length?dstr(m.days):'—'}</td><td>${m.start!=null?range(m.start,m.end):'TBA'}</td><td>${esc([m.bldg,m.room].filter(Boolean).join(' ')||'—')}</td><td>${esc(m.type||'—')}</td><td>${esc(m.sdT)}${m.edT?' – '+esc(m.edT):''}</td></tr>`).join('')||'<tr><td colspan="5">No meetings listed</td></tr>'}</tbody></table>
 <h3>Instructor${s.instr.length>1?'s':''}</h3><p>${s.instr.length?s.instr.map(esc).join(', '):'Staff / TBA'}${s.emails.length?` <span style="color:var(--mute)">· ${s.emails.map(esc).join(', ')}</span>`:''}</p>
 ${s.attrs.length?`<h3>Categories</h3><p>${s.attrs.map(a=>`<span class="tag">${esc(a.desc)} <span style="opacity:.6">${esc(a.code)}</span></span>`).join('')}</p>`:''}
 <h3>Description</h3><p>${s.desc?esc(s.desc):'<span style="color:var(--mute)">Not in this file. Pull with <code>-d</code> to include descriptions.</span>'}</p>
 <details><summary>All Banner fields (${flat.length})</summary><table class="raw">${flat.map(([a,b])=>`<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table></details>`;
 showOv()}
/* finals: finals/<term>.json holds rules hand-transcribed from YU's PDFs; per campus, the first matching rule wins */
let FIN=null;
async function loadFinals(){const t=DS.term;FIN=null;const f=await getJSON(`finals/${t}.json`);if(DS&&DS.term===t&&f){FIN=f;renderPlan()}}
function schoolOf(c){const v=LS.get('yusb.school',{})[c.name];return c.schools.includes(v)?v:c.schools[0]}
function finalFor(s){const c=FIN.campuses.find(c=>s.campus.startsWith(c.match));if(!c)return{st:'campus'};const sch=schoolOf(c);
 const r=c.rules.find(r=>(!r.school||r.school===sch)&&(!r.course||r.course.includes(s.code))&&(!r.subject||r.subject.includes(s.subj))
  &&(!r.type||r.type.includes(s.sched))&&(!r.section||new RegExp(r.section).test(s.seq)));
 if(!r)return{st:'unknown',c};if(r.status)return{st:r.status,c};
 const [h,m]=r.exam.start.split(':'),start=h*60+ +m;return{st:'exam',c,date:r.exam.date,start,end:start+(r.exam.dur??c.durations[sch])}}
// The plan's classes run through finalFor: exams sorted by date/time, with a clash test (same date and start).
function finResults(){const res=plan().items.map(i=>{const s=BY.get(i.key);return{i,s,f:finalFor(s)}});
 const ex=res.filter(x=>x.f.st==='exam').sort((a,b)=>a.f.date.localeCompare(b.f.date)||a.f.start-b.f.start);
 const slot=x=>x.f.date+' '+x.f.start,cnt=new Map();ex.forEach(x=>cnt.set(slot(x),(cnt.get(slot(x))||0)+1));
 return{res,ex,clash:x=>cnt.get(slot(x))>1,camps:[...new Set(res.map(x=>x.f.c).filter(Boolean))]}}
const FIN_GROUPS=[['none','No formal final'],['instructor','Scheduled by the instructor'],['unknown','Not in the finals schedule'],['campus','No finals schedule for this campus']];
const finDay=d=>new Date(d+'T12:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
function finModal(){const {res,ex,clash,camps}=finResults(),day=finDay;
 const grp=(st,label,tail='')=>{const g=res.filter(x=>x.f.st===st);return g.length?`<h3>${label}</h3><p>${g.map(x=>`${esc(x.s.code)}${st==='unknown'?` <span class="sec">sec ${esc(x.s.seq)}</span>`:''}`).join(', ')}${tail}</p>`:''};
 $('#modal').innerHTML=`<div class="mhead"><h2>Finals · ${esc(DS.termDesc)}</h2><div style="display:flex;gap:8px">${ex.length?'<button class="btn pri" id="finDl">Save image</button>':''}<button class="btn" data-close>Close</button></div></div>
 <p class="imgnote">${FIN.tentative?'Tentative. ':''}Transcribed from YU's published schedules${camps.length?' ('+camps.map(c=>`<a href="${esc(c.source.url)}" target="_blank" rel="noopener">${esc(c.source.label)}</a>`).join(', ')+')':''}. Confirm with your instructor.</p>
 ${camps.map(c=>`<div class="ctl"><label>${esc(c.name)} · my school <select data-school="${esc(c.name)}">${c.schools.map(x=>`<option ${x===schoolOf(c)?'selected':''}>${esc(x)}</option>`).join('')}</select></label></div>`).join('')}
 ${ex.length?`<table><thead><tr><th>Date</th><th>Time</th><th>Course</th></tr></thead><tbody>${ex.map(x=>`<tr><td>${day(x.f.date)}</td><td>${range(x.f.start,x.f.end)}</td>
  <td><span class="code">${esc(x.s.code)}</span><span class="sec">sec ${esc(x.s.seq)}</span><div>${esc(x.s.title)}</div>${clash(x)?'<div class="warnl">Same time as another exam</div>':''}</td></tr>`).join('')}</tbody></table>`:'<p>None of this plan’s classes are in the finals schedule.</p>'}
 ${FIN_GROUPS.map(([st,label])=>grp(st,label,st==='unknown'?' — check with your instructor.':'')).join('')}
 ${camps.flatMap(c=>c.notes.filter(n=>!n.school||n.school===schoolOf(c)).map(n=>`<p class="imgnote">${esc(c.name)}: ${esc(n.text)}</p>`)).join('')}`;
 showOv()}
// Finals as an image: one row per exam date, morning and afternoon columns, exams as blocks in the plan's colours.
async function drawFinals(cv){await document.fonts.ready;
 const C=IMG,font=imgFont,{res,ex,clash}=finResults(),ctx=cv.getContext('2d'),tw=(t,f)=>{ctx.font=f;return ctx.measureText(t).width};
 const dates=[...new Set(ex.map(x=>x.f.date))],cell=(d,pm)=>ex.filter(x=>x.f.date===d&&(x.f.start>=720)===pm);
 const sub2=x=>`sec ${x.s.seq} · ${range(x.f.start,x.f.end)}`;
 const PAD=24,HEAD=30,DC=124,BH=46,GAP=6,ttl=`${DS.termDesc} finals`,sub=`${ex.length} exams${FIN.tentative?' · tentative, confirm with your instructor':''}`;
 const need=Math.max(190,...ex.map(x=>Math.max(tw(x.s.code,font(600,14,1)),tw(sub2(x),font(400,12)))+2*GAP+20));
 const W=Math.ceil(Math.max(2*PAD+DC+2*need,2*PAD+tw(ttl,font(600,24,1)),2*PAD+tw(sub,font(400,14))));
 const gx=PAD,gy=PAD+64,gw=W-2*PAD,cw=(gw-DC)/2;
 // Rows: one per exam date, with a slim "No exams" band wherever the next exam date isn't the following day.
 const DAY=864e5,ms=d=>Date.parse(d+'T12:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),md=d=>new Date(d+'T12:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
 const rows=[];dates.forEach((d,k)=>{if(k){const a=ms(dates[k-1])+DAY,b=ms(d)-DAY;
  if(b>=a)rows.push({h:26,text:`No exams · ${b===a?finDay(iso(a)):`${md(iso(a))} – ${md(iso(b))}`}`})}
  rows.push({d,h:Math.max(1,cell(d,false).length,cell(d,true).length)*(BH+GAP)+GAP})});
 const gh=HEAD+rows.reduce((t,r)=>t+r.h,0);
 const notes=FIN_GROUPS.flatMap(([st,label])=>{const g=res.filter(x=>x.f.st===st);
  return g.length?wrapText(ctx,`${label}: ${g.map(x=>st==='unknown'?`${x.s.code} sec ${x.s.seq}`:x.s.code).join(', ')}${st==='unknown'?' (check with your instructor)':''}`,gw):[]});
 const H=gy+gh+(notes.length?14+notes.length*20:0)+PAD,S=4;
 cv.width=W*S;cv.height=H*S;ctx.setTransform(S,0,0,S,0,0);
 ctx.fillStyle=C.bg;ctx.fillRect(0,0,W,H);
 ctx.textAlign='left';ctx.textBaseline='alphabetic';
 ctx.fillStyle=C.ink;ctx.font=font(600,24,1);ctx.fillText(ttl,PAD,PAD+22);
 ctx.fillStyle=C.mute;ctx.font=font(400,14);ctx.fillText(sub,PAD,PAD+46);
 // frame, header, row and column lines
 ctx.save();ctx.beginPath();ctx.roundRect(gx,gy,gw,gh,10);ctx.clip();
 ctx.fillStyle=C.zone;ctx.fillRect(gx,gy,gw,HEAD);
 ctx.font=font(600,13,1);ctx.fillStyle=C.ink;ctx.textAlign='center';ctx.textBaseline='middle';
 ['Morning','Afternoon'].forEach((t,k)=>ctx.fillText(t,gx+DC+cw*(k+.5),gy+HEAD/2));
 ctx.lineWidth=1;ctx.strokeStyle=C.line2;ctx.beginPath();
 let y=gy+HEAD;for(const r of rows.slice(0,-1)){y+=r.h;ctx.moveTo(gx,Math.round(y)+.5);ctx.lineTo(gx+gw,Math.round(y)+.5)}
 ctx.moveTo(Math.round(gx+DC+cw)+.5,gy+HEAD);ctx.lineTo(Math.round(gx+DC+cw)+.5,gy+gh);ctx.stroke();
 ctx.strokeStyle=C.line;ctx.beginPath();ctx.moveTo(gx,gy+HEAD+.5);ctx.lineTo(gx+gw,gy+HEAD+.5);ctx.moveTo(gx+DC+.5,gy+HEAD);ctx.lineTo(gx+DC+.5,gy+gh);ctx.stroke();
 // dates and exam blocks
 y=gy+HEAD;rows.forEach(({d,h,text})=>{
  if(text){ctx.fillStyle='#f6f8fe';ctx.fillRect(gx,y+1,gw,h-1);ctx.fillStyle=C.mute;ctx.font=font(400,12);ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.fillText(text,gx+gw/2,y+h/2+.5);y+=h;return}
  ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle=C.ink;ctx.font=font(600,14,1);ctx.fillText(finDay(d),gx+12,y+GAP+8);
  [false,true].forEach((pm,k)=>cell(d,pm).forEach((x,n)=>{
   const c=PAL[x.i.c%PAL.length],bx=gx+DC+cw*k+GAP,by=y+GAP+n*(BH+GAP),w=cw-2*GAP;
   ctx.save();ctx.beginPath();ctx.roundRect(bx,by,w,BH,6);ctx.clip();
   ctx.fillStyle=tint(c,.18);ctx.fillRect(bx,by,w,BH);ctx.fillStyle=c;ctx.fillRect(bx,by,4,BH);
   if(clash(x)){ctx.strokeStyle=C.warn;ctx.lineWidth=2;ctx.strokeRect(bx+1,by+1,w-2,BH-2)}
   ctx.fillStyle=C.ink;ctx.font=font(600,14,1);ctx.fillText(x.s.code,bx+12,by+7);
   ctx.fillStyle=C.mute;ctx.font=font(400,12);ctx.fillText(sub2(x),bx+12,by+26);
   ctx.restore()}));
  y+=h});
 ctx.restore();
 ctx.strokeStyle=C.line;ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(gx+.5,gy+.5,gw-1,gh-1,10);ctx.stroke();
 ctx.font=font(400,14);ctx.fillStyle=C.mute;ctx.textAlign='left';ctx.textBaseline='top';
 notes.forEach((l,n)=>ctx.fillText(l,PAD,gy+gh+14+n*20))}
/* image export */
function imgModal(){const [a,b]=calRange;
 const opt=(id,v)=>`<select id="${id}">${Array.from({length:b-a+1},(_,k)=>a+k).map(h=>{const x=hm(h*60);return`<option value="${h}" ${h===v?'selected':''}>${x.t} ${x.ap}</option>`}).join('')}</select>`;
 $('#modal').innerHTML=`<div class="mhead"><h2>Save image</h2><button class="btn" data-close>Close</button></div>
 <div class="ctl"><label>From ${opt('imgFrom',a)}</label><label>To ${opt('imgTo',b)}</label><button class="btn pri" id="imgDl" style="margin-left:auto">Download PNG</button></div>
 <p class="imgnote">The image fits itself to your classes within these hours. Classes outside them are listed under the grid instead.</p><canvas id="imgCv" class="imgcv"></canvas>`;
 showOv();drawSchedule($('#imgCv'),a,b)}
// Short room label for the image: "B807", "SCW 1015" (bare room numbers get the building code), "Online", or the building name.
function shortLoc(m){if(m.bcode==='ON')return'Online';if(m.bcode==='OFF')return'Off site';
 if(m.room)return/^[A-Za-z]/.test(m.room)||!m.bcode?m.room:`${m.bcode} ${m.room}`;return m.bldg}
// Shared by the exported images: always-light palette, fonts, a colour tinted toward white, line wrapping, PNG download.
const IMG={bg:'#ffffff',ink:'#10131c',mute:'#5a6275',zone:'#eef2ff',line:'#d9dff0',line2:'#eceff8',warn:'#c4252c'};
const imgFont=(w,sz,g)=>`${w} ${sz}px ${g?'"Space Grotesk"':'Inter'},sans-serif`;
const tint=(hex,a)=>{const n=parseInt(hex.slice(1),16);return`rgb(${[16,8,0].map(s=>Math.round(((n>>s)&255)*a+255*(1-a))).join(',')})`};
function wrapText(ctx,t,maxW){ctx.font=imgFont(400,14);const ls=[];let cur='';for(const w of t.split(' ')){const n=cur?cur+' '+w:w;if(cur&&ctx.measureText(n).width>maxW){ls.push(cur);cur=w}else cur=n}if(cur)ls.push(cur);return ls}
function saveCanvas(cv,name){cv.toBlob(b=>{const u=URL.createObjectURL(b),l=document.createElement('a');l.href=u;l.download=name;l.click();setTimeout(()=>URL.revokeObjectURL(u),1000)},'image/png')}
// Draws the current plan in light colours. [lo,hi] is a limit: the grid trims to the hours (and Sun/Fri/Sat) that actually
// have classes inside it; meetings entirely outside the limit go in a note below.
async function drawSchedule(cv,lo,hi){await document.fonts.ready;
 const C=IMG,font=imgFont,mix=tint;
 const p=plan(),secs=p.items.map(i=>({i,s:BY.get(i.key)})),clashes=clashSet(secs);
 const inw=[],outside=[],notime=secs.filter(x=>!x.s.timed.length).map(x=>x.s.code);
 for(const {i,s} of secs)for(const m of s.timed){
  if(m.end<=lo*60||m.start>=hi*60)outside.push(`${dstr(m.days)} ${range(m.start,m.end)} · ${s.code}`);else inw.push({i,s,m})}
 // Trim to the classes inside the limit (a class straddling the limit is still cut off at it).
 const h0=inw.length?Math.max(lo,Math.floor(Math.min(...inw.map(x=>x.m.start))/60)):lo,
  h1=inw.length?Math.min(hi,Math.ceil(Math.max(...inw.map(x=>x.m.end))/60)):hi,top=h0*60;
 const used=new Set(inw.flatMap(x=>x.m.days)),days=[0,1,2,3,4,5,6].filter(d=>(d>=1&&d<=4)||used.has(d));
 const ev=days.map(()=>[]);
 for(const {i,s,m} of inw)for(const d of m.days){const k=days.indexOf(d);if(k>=0)ev[k].push({s,m,i,t:`${hm(m.start).t}–${hm(m.end).t}`,loc:shortLoc(m)})}
 ev.forEach(layoutDay);
 const ctx=cv.getContext('2d'),tw=(t,f)=>{ctx.font=f;return ctx.measureText(t).width};
 // Only as wide as needed: each column fits its widest block text (times its lane count), plus room for the title.
 const PAD=24,GUT=48,HEAD=30,PX=48,IP=14,ttl=DS.termDesc,sub=`${secs.reduce((t,x)=>t+x.s.credits,0)} credits · ${secs.length} classes`;
 const need=Math.max(96,...ev.flat().map(e=>e.n*(Math.min(150,Math.max(tw(e.s.code,font(600,13,1)),tw(e.t,font(400,12)),tw(e.loc,font(400,12))))+16)));
 const W=Math.ceil(Math.max(480,2*PAD+GUT+need*days.length,2*PAD+tw(ttl,font(600,24,1)),2*PAD+tw(sub,font(400,14))));
 const gx=PAD,gy=PAD+64,gw=W-2*PAD,cw=(gw-GUT)/days.length,bodyY=gy+HEAD,T0=bodyY+IP,HB=(h1-h0)*PX,bodyH=HB+2*IP;
 const wrap=t=>wrapText(ctx,t,gw);
 const notes=[...(outside.length?wrap('Also: '+outside.join(', ')):[]),...(notime.length?wrap('No set time: '+notime.join(', ')):[])];
 const H=bodyY+bodyH+(notes.length?14+notes.length*20:0)+PAD,S=4;
 cv.width=W*S;cv.height=H*S;ctx.setTransform(S,0,0,S,0,0);
 ctx.fillStyle=C.bg;ctx.fillRect(0,0,W,H);
 // title
 ctx.textAlign='left';ctx.textBaseline='alphabetic';
 ctx.fillStyle=C.ink;ctx.font=font(600,24,1);ctx.fillText(ttl,PAD,PAD+22);
 ctx.fillStyle=C.mute;ctx.font=font(400,14);ctx.fillText(sub,PAD,PAD+46);
 // grid
 ctx.save();ctx.beginPath();ctx.roundRect(gx,gy,gw,HEAD+bodyH,10);ctx.clip();
 ctx.fillStyle=C.zone;ctx.fillRect(gx,gy,gw,HEAD);
 ctx.font=font(600,13,1);ctx.fillStyle=C.ink;ctx.textAlign='center';ctx.textBaseline='middle';
 days.forEach((d,k)=>ctx.fillText(DN[d],gx+GUT+cw*(k+.5),gy+HEAD/2));
 ctx.lineWidth=1;ctx.strokeStyle=C.line2;ctx.beginPath();
 for(let h=h0;h<=h1;h++){const y=T0+(h-h0)*PX+.5;ctx.moveTo(gx+GUT,y);ctx.lineTo(gx+gw,y)}
 for(let k=1;k<days.length;k++){const x=Math.round(gx+GUT+cw*k)+.5;ctx.moveTo(x,bodyY);ctx.lineTo(x,bodyY+bodyH)}
 ctx.stroke();ctx.strokeStyle=C.line;ctx.beginPath();ctx.moveTo(gx,bodyY+.5);ctx.lineTo(gx+gw,bodyY+.5);ctx.moveTo(gx+GUT+.5,bodyY);ctx.lineTo(gx+GUT+.5,bodyY+bodyH);ctx.stroke();
 ctx.font=font(400,11);ctx.fillStyle=C.mute;ctx.textAlign='right';
 for(let h=h0;h<=h1;h++){const x=hm(h*60);ctx.fillText(x.t.replace(':00','')+x.ap[0].toLowerCase(),gx+GUT-6,T0+(h-h0)*PX)}
 // blocks, clipped to the chosen window
 ctx.save();ctx.beginPath();ctx.rect(gx+GUT,T0,gw-GUT,HB);ctx.clip();ctx.textAlign='left';ctx.textBaseline='top';
 ev.forEach((list,k)=>list.forEach(e=>{
  const c=PAL[e.i.c%PAL.length],bw=cw/e.n,x=gx+GUT+cw*k+e.L*bw+2,w=bw-4,y=T0+(e.m.start-top)/60*PX+1,h=Math.max(16,(e.m.end-e.m.start)/60*PX-2);
  const ty=Math.max(y,T0)+3,vis=Math.min(y+h,T0+HB)-Math.max(y,T0);
  ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,6);ctx.clip();
  ctx.fillStyle=mix(c,e.i.req?.32:.18);ctx.fillRect(x,y,w,h);ctx.fillStyle=c;ctx.fillRect(x,y,4,h);
  if(clashes.has(e.s.key)){ctx.strokeStyle=C.warn;ctx.lineWidth=2;ctx.strokeRect(x+1,y+1,w-2,h-2)}
  ctx.fillStyle=C.ink;ctx.font=font(600,13,1);ctx.fillText(e.s.code,x+8,ty);
  ctx.fillStyle=C.mute;ctx.font=font(400,12);
  // Location shares the time's line when it fits, else gets its own line if the block is tall enough.
  const both=e.loc&&ctx.measureText(`${e.t} · ${e.loc}`).width<=w-12;
  if(vis>36)ctx.fillText(both?`${e.t} · ${e.loc}`:e.t,x+8,ty+16);
  if(vis>=46&&e.loc&&!both)ctx.fillText(e.loc,x+8,ty+31);
  ctx.restore()}));
 ctx.restore();ctx.restore();
 ctx.strokeStyle=C.line;ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(gx+.5,gy+.5,gw-1,HEAD+bodyH-1,10);ctx.stroke();
 // notes
 ctx.font=font(400,14);ctx.fillStyle=C.mute;ctx.textAlign='left';ctx.textBaseline='top';
 notes.forEach((l,n)=>ctx.fillText(l,PAD,bodyY+bodyH+14+n*20))}
function showOv(){$('#ov').classList.add('on');setTimeout(()=>$('#modal').querySelector('button')?.focus(),0)}
function closeOv(){$('#ov').classList.remove('on')}
function helpModal(){$('#modal').innerHTML=`<div class="mhead"><h2>Get your term’s data</h2><button class="btn" data-close>Close</button></div>
 <p>This page can’t reach YU’s Banner directly (browsers block it), so a small script pulls the term on your machine and you load the file here.</p>
 <h3>1. Run the script</h3><p>Save <code>yu_banner_pull.py</code> (sent with this page), then:</p>
 <pre id="cmd">uv run yu_banner_pull.py        # pick a term from the list
uv run yu_banner_pull.py 202701 -d   # specific term, with course descriptions</pre><button class="btn sm" data-copy="cmd">Copy commands</button>
 <h3>2. Load the file</h3><p>Drag <code>yu-&lt;term&gt;.json</code> onto this page. It stays in this browser, and your plans are saved per term.</p>`;showOv()}

async function loadText(txt,source){try{const o=JSON.parse(txt);ingest(o,source);try{await IDB.set('ds',o)}catch(e){}closeOv();return null}catch(e){return e.message}}

/* events */
$('#q').addEventListener('input',e=>{clearTimeout(qT);qT=setTimeout(()=>{F.q=e.target.value;limit=150;renderResults()},120)});let qT;
let fT;$('#fq').addEventListener('input',e=>{clearTimeout(fT);fT=setTimeout(()=>{FQ=e.target.value;renderResults()},120)});
['fits','open','hidePlanned'].forEach(id=>$('#'+id).addEventListener('change',e=>{F[id]=e.target.checked;limit=150;renderResults()}));
['fitMode','sort','group'].forEach(id=>$('#'+id).addEventListener('change',e=>{F[id]=e.target.value;renderResults()}));
$('#ffold').addEventListener('click',()=>$('#facets').classList.toggle('show'));
$('#facets').addEventListener('click',e=>{const c=e.target.closest('[data-f]'),d=e.target.closest('[data-day]'),cl=e.target.closest('[data-clear]'),m=e.target.closest('[data-more]');
 if(c){const s=F.f[c.dataset.f];s.has(c.dataset.v)?s.delete(c.dataset.v):s.add(c.dataset.v)}
 else if(d){const n=+d.dataset.day;F.days.has(n)?F.days.delete(n):F.days.add(n)}
 else if(cl)F.f[cl.dataset.clear].clear();else if(m)showAll[m.dataset.more]=!showAll[m.dataset.more];else return;limit=150;renderResults()});
$('#facets').addEventListener('change',e=>{if(e.target.id==='tFrom')F.from=e.target.value?+e.target.value:null;else if(e.target.id==='tTo')F.to=e.target.value?+e.target.value:null;else return;renderResults()});
document.addEventListener('click',e=>{
 const a=e.target.closest('[data-add]');if(a){toggle(a.dataset.add);if(a.closest('#modal'))openModal(a.dataset.add);return}
 const r=e.target.closest('[data-req]');if(r){const i=inPlan(r.dataset.req);i.req=!i.req;savePlans();renderAll();return}
 if(e.target.closest('[data-close]')||e.target.id==='ov'){closeOv();return}
 const cp=e.target.closest('[data-copy]');if(cp){navigator.clipboard?.writeText($('#'+cp.dataset.copy).textContent).then(()=>cp.textContent='Copied',()=>{});return}
 if(e.target.id==='moreRes'){limit+=150;renderResults();return}
 if(e.target.id==='imgDl'){saveCanvas($('#imgCv'),`Schedule – ${DS.termDesc}.png`);return}
 if(e.target.id==='finDl'){const cv=document.createElement('canvas');drawFinals(cv).then(()=>saveCanvas(cv,`Finals – ${DS.termDesc}.png`));return}
 const pa=e.target.closest('[data-pa]');if(pa){planAct(pa.dataset.pa);return}
 const o=e.target.closest('[data-open]')||e.target.closest('.row');if(o){openModal(o.dataset.open||o.dataset.k)}});
function planAct(a){const p=plan(),id=Math.random().toString(36).slice(2,8);
 if(a!=='del')delArm=false;
 if(a==='new'){P.list.push({id,name:'Plan '+String.fromCharCode(65+P.list.length%26),items:[]});P.active=id}
 else if(a==='dup'){P.list.push({id,name:p.name+' copy',items:p.items.map(i=>({...i}))});P.active=id}
 else if(a==='ren'){renaming=true;renderPlan();$('#rn').focus();$('#rn').select();return}
 else if(a==='rnok'){p.name=$('#rn').value.trim()||p.name;renaming=false}
 else if(a==='del'){if(!delArm){delArm=true;renderPlan();return}delArm=false;P.list=P.list.filter(x=>x!==p);P.active=P.list[0].id}
 else if(a==='crn'){const t=p.items.map(i=>BY.get(i.key).crn).join(', ');const out=$('#copied');
  if(!t){out.textContent='Plan is empty';return}navigator.clipboard?.writeText(t).then(()=>out.textContent='Copied: '+t,()=>out.textContent='CRNs: '+t)??(out.textContent='CRNs: '+t);return}
 else if(a==='img'){if(!p.items.length){$('#copied').textContent='Plan is empty';return}imgModal();return}
 else if(a==='fin'){if(!p.items.length){$('#copied').textContent='Plan is empty';return}finModal();return}
 savePlans();renderAll()}
document.addEventListener('change',e=>{if(e.target.id==='planSel'){P.active=e.target.value;delArm=false;savePlans();renderAll()}
 if(e.target.id==='termSel')switchTerm(e.target.value);
 if(e.target.dataset?.school){const o=LS.get('yusb.school',{});o[e.target.dataset.school]=e.target.value;LS.set('yusb.school',o);finModal()}
 if(e.target.id==='imgFrom'||e.target.id==='imgTo'){let a=+$('#imgFrom').value,b=+$('#imgTo').value;
  if(b<=a){if(e.target.id==='imgFrom')b=Math.min(a+1,calRange[1]);a=Math.min(a,b-1);$('#imgFrom').value=a;$('#imgTo').value=b}drawSchedule($('#imgCv'),a,b)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeOv();if(e.key==='Enter'&&e.target.id==='rn')planAct('rnok');if(e.key==='Enter'&&e.target.dataset?.clear){F.f[e.target.dataset.clear].clear();renderResults()}});
$('#results').addEventListener('mouseover',e=>{const r=e.target.closest('.row');const k=r?r.dataset.k:null;if(k!==preview){preview=k;renderPlan()}});
$('#results').addEventListener('mouseleave',()=>{if(preview){preview=null;renderPlan()}});
$('#tB').addEventListener('click',()=>{document.body.classList.remove('vp');$('#tB').setAttribute('aria-selected','true');$('#tP').setAttribute('aria-selected','false')});
$('#tP').addEventListener('click',()=>{document.body.classList.add('vp');$('#tP').setAttribute('aria-selected','true');$('#tB').setAttribute('aria-selected','false')});
let dragN=0;
addEventListener('dragenter',e=>{if([...e.dataTransfer.types].includes('Files')){dragN++;$('#drop').classList.add('on')}});
addEventListener('dragleave',()=>{if(--dragN<=0){dragN=0;$('#drop').classList.remove('on')}});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',async e=>{e.preventDefault();dragN=0;$('#drop').classList.remove('on');const f=e.dataTransfer.files[0];if(f){const m=await loadText(await f.text(),f.name);if(m){helpModal();$('#modal').insertAdjacentHTML('afterbegin',`<div class="msg">${esc(m)}</div>`)}}});

(async()=>{let o=null,emb=null;try{o=await IDB.get('ds')}catch(e){}
 try{const t=document.getElementById('embedded')?.textContent.trim();if(t)emb=JSON.parse(t)}catch(e){}
 if(!emb){const idx=await getJSON('data/terms.json');
  if(Array.isArray(idx)&&idx.length){TERMS=idx;const want=LS.get('yusb.term',null);emb=await getJSON(`data/${(TERMS.find(x=>x.term===want)||TERMS[0]).term}.json`)}}
 for(const u of['data/current.json','sample.json']){if(emb)break;emb=await getJSON(u)}
 // A file the user dropped in earlier only wins if it's for the same term and newer than the published one.
 if(emb&&(!o||o.sample||o.term!==emb.term||String(o.fetched||'')<String(emb.fetched||'')))o=emb;
 if(o){try{ingest(o,'saved')}catch(e){renderAll()}}else renderAll()})();
}
