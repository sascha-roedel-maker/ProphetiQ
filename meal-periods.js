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
 const lunchOpen=(date,state={})=>validDate(date)&&([1,2,3,4].includes(new Date(date+'T12:00:00Z').getUTCDay())||state.siteProfile?.fridayLunch===true&&new Date(date+'T12:00:00Z').getUTCDay()===5);
 const lunchDays=state=>state?.siteProfile?.fridayLunch===true?[1,2,3,4,5]:[1,2,3,4];
 function lunchSchedule(items,state){return items.map((x,i)=>lunchDays(state).includes(i+1)?x:{...x,avg:null,n:0,closed:true});}
 function isMorning(x){
  const period=norm(typeof x==='object'?x?.mealPeriod:'');
  const line=norm(typeof x==='object'?x?.line:x);
  return ['morning','breakfast','fruh','fruhstuck'].includes(period)||/fruhstuck|fruehstueck|zwischenverpflegung|\bzv\b|\bmorgens?\b|\bbreakfast\b/.test(line);
 }
 const DEFAULT_LUNCH_LINES=Object.freeze(['Fastfood','Grünwerk','Crossover','Salatbowl','Dessert']);
 function canonicalLunchLine(x){
  const key=norm(x);if(/^fastfood(?:\s*1)?$/.test(key))return 'Fastfood';if(/^grunwerk(?:\s*2)?$/.test(key))return 'Grünwerk';if(/^crossover(?:\s*3)?$/.test(key))return 'Crossover';
  if(/^(?:salat[\s-]*bowls?|bowls?|stadtgarten)(?:\s*4)?$/.test(key))return 'Salatbowl';
  if(/^desserts?(?:\s*\d+)?$/.test(key))return 'Dessert';
  return clean(x);
 }
 function isTrackedExtra(x){return ['Salatbowl','Dessert'].includes(canonicalLunchLine(x));}
 function isForecastLine(x){return !!clean(x)&&(!isSupplement(x)||isTrackedExtra(x))&&!/^(roth|schwabach)$/i.test(clean(x));}
 function migrateLineProfile(profile){
  const old=Array.isArray(profile?.productLines)?profile.productLines:[];if(profile?.lineSchema===1)return profile;
  const lines=old.map(row=>({...row,name:canonicalLunchLine(row.name)}));
  if(lines.some(x=>x.name))for(const name of (lines.some(x=>isForecastLine(x.name))?DEFAULT_LUNCH_LINES.slice(3):DEFAULT_LUNCH_LINES))if(!lines.some(x=>x.name===name))lines.push({name,keywords:[]});
  return {...profile,productLines:lines,lineSchema:1};
 }
 function lineCount(row,name,canonical=canonicalLunchLine){
  const matches=Object.entries(row?.productLines||{}).filter(([k,v])=>norm(canonical(k))===norm(name)&&Number.isSafeInteger(v)&&v>=0);
  return (matches.find(([k])=>norm(k)===norm(name))||matches[0])?.[1]??null;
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
 function lunchWeek(history,state={},names=DEFAULT_LUNCH_LINES,canonical=canonicalLunchLine){
  // Sum each selected, recorded lunchtime line once; no unclassified totals.
  const unique=[...new Set(names.map(canonical).filter(isForecastLine))];
  return lunchSchedule(week((Array.isArray(history)?history:[]).flatMap(h=>{
   const counts=unique.map(name=>lineCount(h,name,canonical)).filter(v=>v!==null);
   return counts.length?[{date:h.date,sold:counts.reduce((s,v)=>s+v,0)}]:[];
  })),state);
 }
 // A transparent forecast: comparable recorded weekdays, otherwise all recorded prior days.
 function estimateCounts(rows,date){
  if(!validDate(date))return{avg:null,n:0,basis:'none'};
  const byDay=new Map();for(const r of rows||[])if(validDate(r?.date)&&r.date<date&&Number.isSafeInteger(r.sold)&&r.sold>=0)byDay.set(r.date,r.sold);
  const target=new Date(date+'T12:00:00Z').getUTCDay(),all=[...byDay.entries()],same=all.filter(([d])=>new Date(d+'T12:00:00Z').getUTCDay()===target);
  const chosen=same.length?same:all;
  return {avg:avg(chosen.map(([,sold])=>sold)),n:chosen.length,basis:same.length?'weekday':chosen.length?'all':'none'};
 }
 function lineEstimates(history,names,date,demo=false,canonical=canonicalLunchLine,state={}){
  const unique=[...new Map(names.map(canonical).filter(isForecastLine).map(x=>[norm(x),x])).values()];
  return unique.map(name=>{
   const counts=[];
   for(const h of history||[]){
    if(!lunchOpen(h?.date,state))continue;
    const count=lineCount(h,name,canonical);
    if(count!==null){counts.push({date:h.date,sold:count});continue}
    if(demo){const valid=(h.dishes||[]).filter(d=>isForecastLine(canonical(d?.line))&&!isMorning(d)&&norm(canonical(d?.line))===norm(name)&&Number.isSafeInteger(d.sold)&&d.sold>=0);if(valid.length)counts.push({date:h.date,sold:valid.reduce((sum,d)=>sum+d.sold,0)})}
   }
   return{name,...(lunchOpen(date,state)?estimateCounts(counts,date):{avg:null,n:0,basis:'closed',closed:true})};
  });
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
   d.append(node('b',fmt(r.avg)),track,node('span',r.label),node('small',r.closed?'Kein Service':r.n===1?'1 Tag':r.n?r.n+' Tage':'Keine Daten'));if(r.closed)d.classList.add('qp-day-closed');box.append(d);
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
 // Editorial category motifs are decorative, not a record of dishes sold.
 function linePhoto(host,item){
  const key=norm(item.name);
  if(host.id==='qpMorningEstimate')return 'breakfast';
  if(/^fastfood(?:\s*\d+)?$/.test(key))return 'fastfood';
  if(/^grunwerk(?:\s*\d+)?$/.test(key))return 'greenwork';
  if(/^crossover(?:\s*\d+)?$/.test(key))return 'crossover';
  if(canonicalLunchLine(item.name)==='Salatbowl')return 'salatbowl';
  if(canonicalLunchLine(item.name)==='Dessert')return 'dessert';
  return 'lunch';
 }
 function forecastCards(host,items,demo=false){
  const max=Math.max(1,...items.map(x=>x.avg??0));
  const header=node('div',undefined,'qp-estimate-header');header.setAttribute('role','row');
  for(const [label,cls] of [[host.id==='qpMorningEstimate'?'Standort':'Produktlinie','qp-col-name'],['Datengrundlage','qp-col-basis'],['Erwartete Portionen','qp-col-value']]){
   const cell=node('span',label,cls);cell.setAttribute('role','columnheader');header.append(cell);
  }
  const output=[header];
  for(const item of items){
   const card=node('div',undefined,'qp-estimate');card.setAttribute('role','row');
   const name=node('div',undefined,'qp-estimate-name');name.setAttribute('role','cell');name.append(node('h3',item.name));
   const basis=item.n===0?'Noch keine Verkaufszahlen':item.n+' '+(item.basis==='weekday'?(item.n===1?'vergleichbarer Wochentag':'vergleichbare Wochentage'):(item.n===1?'erfasster Tag':'erfasste Tage'));
   const detail=node('small',basis,'qp-estimate-basis');detail.setAttribute('role','cell');if(!demo&&item.basis==='weekday'&&item.n>=10)detail.append(node('span','Gute Datenlage','qp-good-data'));
   const number=node('div',fmt(item.avg),'qp-estimate-value'+(item.avg===null?' is-missing':''));number.setAttribute('role','cell');number.setAttribute('aria-label',item.avg===null?'Keine Prognose möglich':fmt(item.avg)+' erwartete Portionen');
   const track=node('div',undefined,'qv-estimate-track'),bar=node('div');track.setAttribute('aria-hidden','true');bar.style.width=(item.avg===null?0:Math.min(100,item.avg/max*100))+'%';track.append(bar);const photo=node('img',undefined,'qv-estimate-photo');const photoKind=linePhoto(host,item);photo.dataset.photoKind=photoKind;photo.src='assets/'+(photoKind==='lunch'?'analysis-lunch':'editorial-'+photoKind)+'.webp?v=12.11.4';photo.alt='';photo.setAttribute('aria-hidden','true');photo.width=800;photo.height=600;photo.decoding='async';photo.loading='lazy';card.append(name,detail,number,track,photo);output.push(card);
  }
  host.replaceChildren(...output);
 }
 function renderEstimates(){
  if(!mounted)return;const date=el('qpForecastDate').value,state=adapter.state();
  el('qpForecastWeekday').textContent=validDate(date)?new Date(date+'T12:00:00Z').toLocaleDateString('de-DE',{weekday:'long',timeZone:'UTC'}):'';
  const names=adapter.lineNames(),lines=lineEstimates(state.history,names,date,state.demo,adapter.canonicalLine,state);
  const closed=validDate(date)&&!lunchOpen(date,state),host=el('qpLunchEstimate');
  el('qpLunchCaptureAction').hidden=closed;
  if(closed){const notice=node('div',undefined,'qp-closed-service');notice.append(node('span','Mittag geschlossen','qp-closed-label'),node('h3','Kein Mittagsbetrieb'),node('p', 'An diesem Tag ist kein Mittagessen vorgesehen. Frühstück bleibt separat verfügbar.'));host.replaceChildren(notice);host.setAttribute('role','status');}
  else{host.setAttribute('role','table');forecastCards(host,lines,state.demo);}
  const data=currentRows();forecastCards(el('qpMorningEstimate'),SITES.map(site=>({name:site.name,...estimateCounts(data.filter(r=>r.site===site.id),date)})));
 }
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
  const card=section('Portionszahlen');card.classList.add('qp-hero-card');
  const historical=state.demo?lunchSchedule(week((state.history||[]).filter(h=>Number.isSafeInteger(h.total)&&h.total>=0).map(h=>({date:h.date,sold:h.total}))),state):lunchWeek(state.history,state,adapter.lineNames(),adapter.canonicalLine);
  card.append(metricView(historical,'Portionen'),node('h4','Ø Portionszahl je Wochentag'),weekView(historical));
  const note=node('details',undefined,'qp-data-note'),summary=node('summary',state.demo?'Beispieldaten · keine echten Betriebszahlen':'Datenbasis');note.append(summary,node('p',state.demo?'Die Werte dienen zur Illustration der Funktionen.':'Summe der erfassten Mittags-Produktlinien einschließlich Dessert. Unzugeordnete Gesamtzahlen bleiben außen vor; Portionen sind nicht gleich Gästezahl.'));card.append(note);
  host.replaceChildren(card);
  const result=adapter.lunchObservations().filter(x=>!isMorning(x)&&isForecastLine(adapter.canonicalLine(x.line))&&x.sold!==null&&x.sold!==undefined&&x.sold!=='').map(x=>({...x,sold:Number(x.sold)}));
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
    txt.textContent='Gespeichert ✓';txt.className='statusline ok';renderEstimates();renderBreakfast();renderMorningMenu();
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
 function refresh(){if(!mounted)return;renderEstimates();renderBreakfast();renderLunch();renderMorningMenu()}
 function mount(config){
  if(mounted)return;adapter=config;mounted=true;
  el('qpDate').value=config.today();el('qpDate').max=config.today();el('qpMenuDate').value=config.nextDate();el('qpForecastDate').value=config.nextDate();el('qpForecastDate').addEventListener('change',renderEstimates);
  el('qpDate').addEventListener('change',populateDate);
  el('qpMorningQuery').addEventListener('input',renderBreakfast);
  el('qpLunchQuery').addEventListener('input',renderLunch);
  el('qpMenuDate').addEventListener('change',renderMorningMenu);
  el('qpMorningForm').addEventListener('submit',saveForm);
  for(const key of ['Forecast','Menu'])for(const p of ['morning','lunch'])el('qp'+key+p).addEventListener('click',()=>showPeriod(p));
  populateDate();showPeriod('lunch');
 }
 return{DEFAULT_LUNCH_LINES,canonicalLunchLine,isTrackedExtra,isForecastLine,migrateLineProfile,lineCount,lunchOpen,lunchDays,isMorning,isSupplement,rows,saveDay,week,dishes,lunchWeek,estimateCounts,lineEstimates,formatPortions:fmt,mount,refresh,populateDate};
});
