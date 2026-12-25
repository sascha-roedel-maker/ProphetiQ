/* QULORA: breakfast specials recorded separately by location.
   The existing lunch store and forecast remain independent. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 else root.QULORA_PERIODS=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
 'use strict';
 const SITES=Object.freeze([{id:'schwabach',name:'Schwabach'},{id:'roth',name:'Roth'}]);
 const DAYS=['Mo','Di','Mi','Do','Fr'];
 const clean=x=>String(x??'').trim().replace(/\s+/g,' ');
 const norm=x=>clean(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss');
 const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
 function isMorning(x){
  const period=norm(typeof x==='object'?x?.mealPeriod:'');
  const line=norm(typeof x==='object'?x?.line:x);
  return ['morning','breakfast','fruh','fruhstuck'].includes(period)||/fruhstuck|fruehstueck|zwischenverpflegung|\bzv\b|\bmorgens?\b|\bbreakfast\b/.test(line);
 }
 function isSupplement(x){return isMorning(x)||/dessert|kaffee|snack|^kl\.? salat$|^gast(?:\s|$)/.test(norm(x))}
 function rows(raw){
  const unique=new Map();
  for(const x of Array.isArray(raw)?raw:[]){
   if(!x||!validDate(x.date)||!SITES.some(s=>s.id===x.site)||!clean(x.name)||typeof x.sold!=='number'||!Number.isSafeInteger(x.sold)||x.sold<0)continue;
   unique.set(x.date+'|'+x.site,{date:x.date,site:x.site,name:clean(x.name),sold:x.sold});
  }
  return [...unique.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.site.localeCompare(b.site));
 }
 function saveDay(raw,date,inputs){
  if(!validDate(date))throw Error('Bitte gültiges Datum wählen.');
  const updates=[];for(const site of SITES){
   const v=inputs[site.id]||{},name=clean(v.name),value=clean(v.sold);
   if(!name&&!value)continue; // empty is not zero, and does not erase existing data
   if(!name||!/^[0-9]+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)>100000)
    throw Error(site.name+': Bitte Speise und gültige verkaufte Portionen eingeben (auch 0 ist möglich).');
   if(name.length>180)throw Error(site.name+': Speisenbezeichnung bitte kürzen.');
   updates.push({site:site.id,date,name,sold:Number(value)});
  }
  if(!updates.length)throw Error('Bitte mindestens einen Standort erfassen.');
  return rows([...rows(raw).filter(x=>!updates.some(y=>x.date===y.date&&x.site===y.site)),...updates]);
 }
 const avg=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
 function week(raw){
  return Array.from({length:5},(_,i)=>{
   const items=raw.filter(x=>validDate(x.date)&&new Date(x.date+'T12:00:00Z').getUTCDay()===i+1);
   return{label:DAYS[i],n:items.length,avg:avg(items.map(x=>x.sold))};
  });
 }
 function dishes(raw,query=''){
  const map=new Map(),q=norm(query);
  for(const x of raw){
   if(!clean(x.name)||!Number.isSafeInteger(x.sold)||x.sold<0||!norm(x.name).includes(q))continue;
   const key=norm(x.name);if(!map.has(key))map.set(key,{name:x.name,rows:[]});map.get(key).rows.push(x);
  }
  return [...map.values()].map(g=>{const r=g.rows.sort((a,b)=>a.date.localeCompare(b.date));return{name:g.name,n:r.length,avg:avg(r.map(x=>x.sold)),min:Math.min(...r.map(x=>x.sold)),max:Math.max(...r.map(x=>x.sold)),last:r[r.length-1].sold}}).sort((a,b)=>b.avg-a.avg||a.name.localeCompare(b.name));
 }
 function lunchWeek(history){
  // Only actual, recorded lunch main-line quantities. Unclassified totals
  // are not quietly labelled lunch. Do not modify the legacy forecast.
  return week((Array.isArray(history)?history:[]).flatMap(h=>{
   const lines=Object.entries(h.productLines||{}).filter(([k,v])=>/^(fastfood(?: 1)?|grunwerk(?: 2)?|crossover(?: 3)?)$/.test(norm(k))&&typeof v==='number'&&Number.isSafeInteger(v)&&v>=0);
   return lines.length?[{date:h.date,sold:lines.reduce((s,[,v])=>s+v,0)}]:[];
  }));
 }
 let mounted=false,adapter=null,period='lunch';
 const el=id=>document.getElementById(id);
 function node(tag,txt,cls){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n}
 // Round only display quantities, never the statistical inputs or averages.
 const fmt=x=>x===null?'—':Math.round(Number(x)).toLocaleString('de-DE');
 function section(title){const n=node('section',undefined,'card qp-card');n.append(node('h3',title));return n}
 function weekView(items,sharedMax=0){
  const box=node('div',undefined,'qp-week'),max=Math.max(1,sharedMax,...items.map(x=>x.avg??0));
  for(const r of items){
   const d=node('div',undefined,'qp-day'),track=node('div',undefined,'qp-bar-track'),bar=node('div',undefined,'qp-bar'+(r.avg===null?' empty':''));
   bar.style.setProperty('--bar-height',r.avg===null?'0%':Math.max(3,r.avg/max*100)+'%');
   track.setAttribute('aria-hidden','true');track.append(bar);
   d.append(node('b',fmt(r.avg)),track,node('span',r.label),node('small',r.n===1?'1 Tag':r.n?r.n+' Tage':'Keine Daten'));box.append(d);
  }return box;
 }
 function metricView(items,unit='Portionen'){
  const n=items.reduce((a,x)=>a+x.n,0),mean=n?items.reduce((a,x)=>a+(x.avg??0)*x.n,0)/n:null;
  const wrap=node('div',undefined,'qp-metric'),value=node('div',undefined,'qp-metric-value'),detail=node('div',undefined,'qp-metric-detail');
  value.append(node('b',fmt(mean)),node('span',unit));detail.append(node('span','Ø pro erfasstem Tag'),node('small',n===1?'1 erfasster Tag':n?n+' erfasste Tage':'Noch keine Daten'));
  wrap.append(value,detail);return wrap;
 }
 function dishView(items,limit=Infinity){
  const box=node('div',undefined,'qp-dishes');if(!items.length){box.append(node('p','Keine erfassten Verkäufe für dieses Gericht.','qp-muted'));return box}
  for(const s of items.slice(0,limit)){const r=node('div',undefined,'qp-dish'),left=node('div');left.append(node('b',s.name),node('small',s.n+(s.n===1?' Einsatz':' Einsätze')+' · zuletzt '+s.last+(s.min!==s.max?' · '+s.min+'–'+s.max:'')));const right=node('div',undefined,'qp-number');right.append(node('b',fmt(s.avg)),node('small','Ø verkauft'));r.append(left,right);box.append(r)}return box
 }
 function showPeriod(p){
  period=p==='morning'?'morning':'lunch';
  for(const key of ['Forecast','Menu']){
   el('qpLunch'+key).hidden=period==='morning';el('qpMorning'+key).hidden=period==='lunch';
   for(const action of ['morning','lunch']){
    const b=el('qp'+key+action);b.setAttribute('aria-pressed',String(period===action));b.classList.toggle('selected',period===action);
   }
  }
  refresh();
 }
 function currentRows(){return rows(adapter.state().morningSpecials)}
 function renderBreakfast(){
  const data=currentRows(),query=el('qpMorningQuery').value,sharedMax=Math.max(1,...SITES.flatMap(site=>week(data.filter(x=>x.site===site.id)).map(x=>x.avg??0)));
  for(const site of SITES){
   const list=data.filter(x=>x.site===site.id),host=el('qpSite'+site.id),latest=list[list.length-1];
   const card=section(site.name),stats=week(list);card.classList.add('qp-hero-card');card.append(metricView(stats),node('h4','Ø Verkäufe je Wochentag'),weekView(stats,sharedMax),node('h4','Ø Verkäufe je Gericht'),dishView(dishes(list,query)));
   if(latest)card.append(node('small','Letzte Erfassung: '+adapter.formatDate(latest.date)+' · '+latest.name+' · '+latest.sold+' Portionen','qp-muted'));
   host.replaceChildren(card);
  }
 }
 function renderLunch(){
  const state=adapter.state(),host=el('qpLunchWeek'),listHost=el('qpLunchDishList');
  const card=section('Essenszahlen');card.classList.add('qp-hero-card');
  const historical=state.demo?week((state.history||[]).filter(h=>Number.isSafeInteger(h.total)&&h.total>=0).map(h=>({date:h.date,sold:h.total}))):lunchWeek(state.history);
  card.append(metricView(historical,'Essen'),node('h4','Ø Essenszahl je Wochentag'),weekView(historical));
  const note=node('details',undefined,'qp-data-note'),summary=node('summary',state.demo?'Beispieldaten · keine echten Betriebszahlen':'Datenbasis');note.append(summary,node('p',state.demo?'Die Werte dienen zur Illustration der Funktionen.':'Hier zählen nur Fastfood, Grünwerk und Crossover. Unzugeordnete Gesamtzahlen bleiben außen vor; die bisherige Prognose nutzt weiterhin ihre ursprüngliche Datenbasis.'));card.append(note);
  host.replaceChildren(card);
  const result=adapter.lunchObservations().filter(x=>!isMorning(x)&&!isSupplement(x.line)&&x.mealPeriod!=='dessert'&&x.sold!==null&&x.sold!==undefined&&x.sold!=='').map(x=>({...x,sold:Number(x.sold)}));
  listHost.replaceChildren(dishView(dishes(result,el('qpLunchQuery').value)));
 }
 function populateDate(){
  if(!mounted)return;const d=el('qpDate').value;const data=currentRows();
  for(const site of SITES){const hit=data.find(r=>r.date===d&&r.site===site.id);el('qpName'+site.id).value=hit?.name||'';el('qpSold'+site.id).value=hit?String(hit.sold):''}
  el('qpMorningStatus').textContent='';
 }
 function saveForm(e){
  e.preventDefault();const inputs={};for(const site of SITES)inputs[site.id]={name:el('qpName'+site.id).value,sold:el('qpSold'+site.id).value};
  const state=adapter.state(),previous=state.morningSpecials,txt=el('qpMorningStatus');
  try{const next=saveDay(previous,el('qpDate').value,inputs);state.morningSpecials=next;if(!adapter.save()){state.morningSpecials=previous;throw Error('Lokales Speichern fehlgeschlagen.');}
    txt.textContent='Gespeichert ✓';txt.className='statusline ok';renderBreakfast();renderMorningMenu();
  }catch(err){txt.textContent=err.message;txt.className='statusline warn'}
 }
 function renderMorningMenu(){
  const date=el('qpMenuDate').value,data=currentRows(),host=el('qpMorningMenus');host.replaceChildren();
  const menu=adapter.morningMenu(date);
  if(!menu.length){host.append(node('p','Für dieses Datum ist kein Frühstücksspezial im Speiseplan hinterlegt.','qp-muted'));return}
  for(const item of menu){
   const card=section(item.name);for(const site of SITES){const found=dishes(data.filter(x=>x.site===site.id&&norm(x.name)===norm(item.name)));card.append(node('h4',site.name),dishView(found,1));}host.append(card)
  }
 }
 function refresh(){if(!mounted)return;renderBreakfast();renderLunch();renderMorningMenu()}
 function mount(config){
  if(mounted)return;adapter=config;mounted=true;
  el('qpDate').value=config.today();el('qpDate').max=config.today();el('qpMenuDate').value=config.nextDate();
  el('qpDate').addEventListener('change',populateDate);
  el('qpMorningQuery').addEventListener('input',renderBreakfast);
  el('qpLunchQuery').addEventListener('input',renderLunch);
  el('qpMenuDate').addEventListener('change',renderMorningMenu);
  el('qpMorningForm').addEventListener('submit',saveForm);
  for(const key of ['Forecast','Menu'])for(const p of ['morning','lunch'])el('qp'+key+p).addEventListener('click',()=>showPeriod(p));
  populateDate();showPeriod('lunch');
 }
 return{isMorning,isSupplement,rows,saveDay,week,dishes,lunchWeek,formatPortions:fmt,mount,refresh,populateDate};
});
