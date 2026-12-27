/* QULORA: local sales analysis, independent of forecast and planning. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.QULORA_ANALYSIS=api;})(typeof globalThis==='undefined'?this:globalThis,function(){
'use strict';
const periods=typeof module==='object'&&module.exports?require('./meal-periods.js'):globalThis.QULORA_PERIODS;
const BREAKFAST=['Früh · Schwabach','Früh · Roth'];
const clean=x=>String(x??'').trim().replace(/\s+/g,' ');
const norm=x=>clean(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss');
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
const qty=x=>((typeof x==='number'||typeof x==='string'&&/^\d+$/.test(x.trim()))&&Number.isSafeInteger(Number(x))&&Number(x)>=0)?Number(x):null;
const average=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
const format=x=>x===null?'—':Math.round(x).toLocaleString('de-DE');
const compare=(a,b)=>(b.avg===null?-Infinity:b.avg)-(a.avg===null?-Infinity:a.avg)||b.n-a.n||a.name.localeCompare(b.name,'de')||a.line.localeCompare(b.line,'de');
const tuple=(...a)=>JSON.stringify(a);
const morning=x=>/^(morning|breakfast|fruh|fruhstuck)$/.test(norm(x.mealPeriod))||/fruhstuck|fruehstueck|zwischenverpflegung|\bzv\b|^roth$|^schwabach$/.test(norm(x.line));
function location(x,canonical){if(morning(x)||x.site==='roth'||x.site==='schwabach'){
 const loc=norm(x.site||x.businessArea||x.line);return loc.includes('roth')?'Früh · Roth':loc.includes('schwabach')||norm(x.line)==='zv'?'Früh · Schwabach':'Früh · Standort offen';
 }return clean(canonical(x.line||''));}
const ingredientText=x=>Array.isArray(x.ingredients)?x.ingredients.map(v=>typeof v==='string'?v:v?.name||'').join(' '):typeof x.ingredients==='string'?x.ingredients:'';
function menuItems(state,isBroken=()=>false){
 const out=[];for(const u of [...(state.analysisMenuArchive||[]),...(state.menuUploads||[])]){
 if(u?.type==='pdf'&&u.parserMode!=='pdf-table-v3')continue;
 for(const x of u?.items||[]){if(!clean(x?.name)||!clean(x.line)||isBroken(x.name)||u.type==='pdf'&&x.quality&&x.quality!=='strict-table')continue;out.push(x);}
 }return out;
}
function archiveUploads(old,evicted,active,isBroken=()=>false){
 const byId=new Map((old||[]).map(u=>[u.id,u]));
 for(const u of evicted||[]){const items=menuItems({menuUploads:[u]},isBroken).map(x=>({name:x.name,line:x.line,date:x.date||'',mealPeriod:x.mealPeriod||'',businessArea:x.businessArea||'',site:x.site||'',ingredients:x.ingredients||''}));if(items.length)byId.set(u.id,{id:u.id,name:u.name,type:'archive',items});}
 for(const u of active||[])byId.delete(u.id);
 return [...byId.values()];
}
function buildCatalog(state,options={}){
 const canonical=options.canonicalLine||periods.canonicalLunchLine,broken=options.isBroken||(()=>false),maps=new Map(),planned=new Map(),history=state.demo?[]:state.history||[],morningRows=(state.morningSpecials||[]).filter(x=>validDate(x?.date)&&['roth','schwabach'].includes(x.site)&&qty(x.sold)!==null&&clean(x.name));
 const storedBreakfast=new Set(morningRows.map(x=>tuple(x.date,x.site)));
 function group(x){if(!clean(x?.name)||broken(x.name))return null;const line=location(x,canonical);if(!line)return null;const key=tuple(norm(x.name),norm(line));if(!maps.has(key))maps.set(key,{key,name:clean(x.name),line,keywords:new Set(),dates:new Set(),sales:new Map()});const g=maps.get(key);g.keywords.add(ingredientText(x));if(validDate(x.date))g.dates.add(x.date);return g;}
 function actual(x,source){const g=group(x),v=qty(x.sold);if(!g||!validDate(x.date)||v===null)return;
  const previous=g.sales.get(x.date);if(!previous||source==='direct')g.sales.set(x.date,{date:x.date,sold:v,source});
 }
 for(const x of menuItems(state,broken)){
 const g=group(x);if(!g||!validDate(x.date)||morning(x)||g.line.startsWith('Früh ·'))continue;
 const k=tuple(x.date,norm(g.line));if(!planned.has(k))planned.set(k,new Map());planned.get(k).set(g.key,{...x,line:g.line});
 }
 const actualLines=new Map();
 for(const h of history){if(!validDate(h?.date))continue;
 for(const d of h.dishes||[]){
  if(!clean(d?.name)||broken(d.name)||['menu-month-match','derived-menu-month'].includes(d.source))continue;
  const x={...d,date:h.date},label=location(x,canonical);if(!label)continue;
  if(label==='Früh · Schwabach'&&storedBreakfast.has(tuple(h.date,'schwabach'))||label==='Früh · Roth'&&storedBreakfast.has(tuple(h.date,'roth')))continue;
  group(x);actual(x,'direct');
  if(qty(d.sold)!==null&&!label.startsWith('Früh ·')){const k=tuple(h.date,norm(label));if(!actualLines.has(k))actualLines.set(k,new Set());actualLines.get(k).add(norm(d.name));}
 }
 }
 for(const x of morningRows)actual({...x,mealPeriod:'morning',line:x.site},'direct');
 // Only assign a line's real daily total if the plan identifies exactly one dish.
 for(const h of history){if(!validDate(h?.date))continue;for(const [line,count] of Object.entries(h.productLines||{})){
  const v=qty(count),label=clean(canonical(line)),k=tuple(h.date,norm(label)),candidates=planned.get(k);
  if(v===null||!label||morning({line})||(!periods.isTrackedExtra(label)&&/dessert|kaffee|snack|salat|^gast\b/i.test(label))||candidates?.size!==1)continue;
  const x=[...candidates.values()][0],direct=actualLines.get(k);
  if(direct?.size)continue;actual({...x,date:h.date,sold:v},'matched');
 }}
 return [...maps.values()].map(g=>{const rows=[...g.sales.values()].sort((a,b)=>b.date.localeCompare(a.date));return {key:g.key,name:g.name,line:g.line,keywords:[...g.keywords].join(' '),dates:[...g.dates].sort().reverse(),rows,n:rows.length,avg:average(rows.map(x=>x.sold))};}).sort(compare);
}
function search(catalog,q){const words=norm(q).split(/\s+/).filter(Boolean);return catalog.filter(x=>words.every(w=>norm(x.name+' '+x.keywords+' '+x.line).includes(w))).sort(compare);}
function rankings(catalog,line){const a=catalog.filter(x=>x.line===line&&x.n>=3).sort(compare);
 if(a.length<2)return{top:a.slice(0,5),low:[]};
 const mid=average(a.map(x=>x.avg)),top=a.filter(x=>x.avg>=mid).slice(0,5),low=a.filter(x=>x.avg<mid).sort((a,b)=>a.avg-b.avg||b.n-a.n).slice(0,5);
 return {top,low};}
function weekdayMatrix(state,lines,canonical=periods.canonicalLunchLine){
 const result=[],history=state.demo?[]:state.history||[];
 function summarize(line,rows,breakfast=false){const byDate=new Map();for(const x of rows)if(validDate(x.date)&&qty(x.sold)!==null)byDate.set(x.date,qty(x.sold));
 const days=Array.from({length:5},(_,i)=>{if(!breakfast&&!periods.lunchDays(state).includes(i+1))return {avg:null,n:0,closed:true};const a=[...byDate].filter(([d])=>new Date(d+'T12:00:00Z').getUTCDay()===i+1).map(([,v])=>v);return{avg:average(a),n:a.length};});return{line,days,breakfast};}
 for(const line of lines){const a=[];for(const h of history){const matches=Object.entries(h.productLines||{}).filter(([l,v])=>norm(canonical(l))===norm(line)&&qty(v)!==null);if(matches.length)a.push({date:h.date,sold:(matches.find(([l])=>norm(l)===norm(line))||matches[0])[1]});}result.push(summarize(line,a));}
 for(const [site,label] of [['schwabach','Früh · Schwabach'],['roth','Früh · Roth']]){const rows=(state.morningSpecials||[]).filter(x=>x.site===site);result.push(summarize(label,rows,true));}return result;
}
function weekdayTotals(matrix){return Array.from({length:5},(_,i)=>{const all=matrix.map(r=>r.days[i]),open=all.filter(d=>!d.closed),known=open.filter(d=>d.avg!==null);return {total:known.length?known.reduce((sum,d)=>sum+Math.round(d.avg),0):null,partial:known.length>0&&known.length<open.length,...(all.length&&!open.length?{closed:true}:{})};});}
function serviceWeekTotals(matrix){return {lunch:weekdayTotals(matrix.filter(r=>!r.breakfast)),breakfast:weekdayTotals(matrix.filter(r=>r.breakfast))};}
let adapter=null,catalog=[],selected='',selectedPeriod='lunch',lastLunch='',lastBreakfast=BREAKFAST[0],limit=30,showAll=false;
const el=id=>document.getElementById(id);
function node(tag,txt,cls){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;}
function detail(row){el('qaDetailTitle').textContent=row.name;el('qaDetailLine').textContent=row.line;const body=el('qaDetailBody');body.replaceChildren();
 const stat=node('div',undefined,'qa-detail-stat');stat.append(node('b',format(row.avg)),node('span','Ø verkauft · '+row.n+(row.n===1?' Einsatz':' Einsätze')));body.append(stat);
 if(!row.n)body.append(node('p','Keine dokumentierten Verkäufe.','qa-muted'));
 else{const list=node('div',undefined,'qa-history');for(const r of row.rows){const item=node('div');item.append(node('span',adapter.formatDate(r.date)),node('b',format(r.sold)+' Portionen'));list.append(item);}body.append(node('h3','Verkaufsverlauf'),list);}
 if(row.dates.some(d=>!row.rows.some(r=>r.date===d))){const dates=row.dates.filter(d=>!row.rows.some(r=>r.date===d));body.append(node('h3','Weitere Speiseplaneinträge'),node('p',dates.map(d=>adapter.formatDate(d)).join(' · '),'qa-muted'));}
 el('qaDishDialog').showModal();}
function dishRow(row,barMax=0){const b=node('button',undefined,'qa-dish');b.type='button';b.onclick=()=>detail(row);const left=node('div',undefined,'qa-dish-name');left.append(node('strong',row.name));const meta=node('div',undefined,'qa-meta');meta.append(node('span',row.line,'qa-tag'),node('span',row.n?row.n+(row.n===1?' Einsatz':' Einsätze'):'Keine Verkaufszahlen'));left.append(meta);
 if(barMax&&row.avg!==null){const track=node('div',undefined,'qa-track'),fill=node('div');fill.style.width=Math.max(0,Math.min(100,row.avg/barMax*100))+'%';track.append(fill);left.append(track);}
 const right=node('div',undefined,'qa-value');right.append(node('b',format(row.avg)),node('small','Ø verkauft'));b.append(left,right,node('span','›','qa-arrow'));return b;}
function fillRank(id,rows,empty,max){const host=el(id);host.replaceChildren();if(!rows.length)host.append(node('p',empty,'qa-muted qa-empty'));else for(const r of rows)host.append(dishRow(r,max));}
function renderRanks(){const rank=rankings(catalog,selected),max=Math.max(1,...rank.top.map(x=>x.avg));fillRank('qaTop',rank.top,'Noch keine Gerichte mit mindestens 3 dokumentierten Einsätzen.',max);fillRank('qaLow',rank.low,'Noch keine Gerichte mit unterdurchschnittlicher Nachfrage.',max);}
function renderResults(){const q=el('qaSearch').value,active=!!q.trim()||showAll;el('qaOverview').hidden=active;el('qaSearchPanel').hidden=!active;el('qaClear').hidden=!active;if(!active)return;
 const results=search(catalog,q);el('qaResultsTitle').textContent=results.length+' '+(results.length===1?'Ergebnis':'Ergebnisse');const host=el('qaResults');host.replaceChildren();if(!results.length)host.append(node('p','Keine passenden Gerichte in deinen gespeicherten Daten.','qa-muted qa-empty'));else for(const r of results.slice(0,limit))host.append(dishRow(r));el('qaMore').hidden=results.length<=limit;}
function renderWeek(lines){
 const host=el('qaWeek');host.replaceChildren();
 const table=node('table',undefined,'qa-week-table'),thead=node('thead'),head=node('tr');
 for(const v of ['Produktlinie / Standort','Mo','Di','Mi','Do','Fr'])head.append(node('th',v));thead.append(head);table.append(thead);
 const matrix=weekdayMatrix(adapter.state(),lines,adapter.canonicalLine),totals=serviceWeekTotals(matrix);
 function appendGroup(rows,key,label){
  if(!rows.length)return;
  const body=node('tbody',undefined,'qa-week-group qa-week-group-'+key);
  for(const r of rows){
   const tr=node('tr');if(r.breakfast)tr.className='qa-breakfast-row';
   const th=node('th',r.line);th.scope='row';tr.append(th);
   const max=Math.max(1,...r.days.map(d=>d.avg??0));
   for(const day of r.days){
    const td=node('td',format(day.avg));td.title=day.closed?'Kein Mittagsbetrieb':day.n?day.n+' erfasste Tage':'Keine Daten';
    if(day.closed){td.className='qa-week-closed';td.setAttribute('aria-label','Kein Mittagsbetrieb');}
    else if(day.avg!==null){td.className='qa-week-value';td.style.setProperty('--qa-intensity',String(.08+.27*day.avg/max));}
    tr.append(td);
   }body.append(tr);
  }
  const tr=node('tr',undefined,'qa-week-subtotal qa-week-subtotal-'+key),th=node('th',label);th.scope='row';tr.append(th);
  for(const d of totals[key]){
   const cell=node('td',format(d.total)+(d.partial?'*':''));
   if(d.closed){cell.className='qa-week-closed qa-subtotal-closed';cell.title='Kein Mittagsbetrieb';cell.setAttribute('aria-label','Kein Mittagsbetrieb');}
   else if(d.partial){cell.title='Teilwert · nicht alle geöffneten Bereiche haben Daten';}
   else if(d.total===null){cell.title='Keine Daten';}
   tr.append(cell);
  }body.append(tr);table.append(body);
 }
 appendGroup(matrix.filter(r=>!r.breakfast),'lunch','Ø Mittag gesamt');
 appendGroup(matrix.filter(r=>r.breakfast),'breakfast','Ø Frühstück gesamt');
 host.append(table);
 const note=node('p','Summe der angezeigten Ø-Portionen je Service (Mittag inkl. Dessert; keine Gästezahl).'+(periods.lunchDays(adapter.state()).includes(5)?'':' Freitag: nur Frühstück.')+([...totals.lunch,...totals.breakfast].some(d=>d.partial)?' * Teilwert: Nicht alle geöffneten Bereiche haben Daten.':''),'qa-week-note');host.append(note);
}
function renderChoices(lines){const choices=selectedPeriod==='morning'?BREAKFAST:lines;selected=selectedPeriod==='morning'?lastBreakfast:lastLunch;if(!choices.includes(selected))selected=choices[0]||'';const select=el('qaLine');select.replaceChildren(...choices.map(x=>{const o=node('option',selectedPeriod==='morning'?x.replace('Früh · ',''):x);o.value=x;return o;}));select.value=selected;el('qaLineLabel').textContent=selectedPeriod==='morning'?'Standort':'Produktlinie';select.setAttribute('aria-label',el('qaLineLabel').textContent);for(const key of ['lunch','morning']){const b=el('qaPeriod'+key);b.classList.toggle('selected',key===selectedPeriod);b.setAttribute('aria-pressed',String(key===selectedPeriod));}renderRanks();}
function refresh(){if(!adapter||!el('analysisPage')?.classList.contains('active'))return;catalog=buildCatalog(adapter.state(),adapter);const lines=adapter.lineNames();renderChoices(lines);renderWeek(lines);renderResults();}
function mount(a){adapter=a;el('qaSearch').addEventListener('input',()=>{limit=30;showAll=false;renderResults();});el('qaClear').onclick=()=>{el('qaSearch').value='';showAll=false;limit=30;renderResults();};el('qaAll').onclick=()=>{showAll=true;limit=30;renderResults();};el('qaMore').onclick=()=>{limit+=30;renderResults();};el('qaLine').onchange=e=>{selected=e.target.value;if(selectedPeriod==='morning')lastBreakfast=selected;else lastLunch=selected;renderRanks();};for(const key of ['lunch','morning'])el('qaPeriod'+key).onclick=()=>{selectedPeriod=key;renderChoices(adapter.lineNames());};el('qaCloseDetail').onclick=()=>el('qaDishDialog').close();refresh();}
return {buildCatalog,search,rankings,weekdayMatrix,weekdayTotals,serviceWeekTotals,archiveUploads,mount,refresh};
});
