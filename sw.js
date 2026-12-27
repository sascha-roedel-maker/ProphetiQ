const CACHE='qulora-v12-11-4-calendar-identity';
const CORE=['./manifest.webmanifest?v=12.11.4','./assets/qulora-calendar-32.png','./assets/qulora-calendar-180.png','./assets/qulora-calendar-192.png','./assets/qulora-calendar-512.png','./assets/qulora-calendar-maskable-512.png','./web-ranking-data.json','./meal-periods.js?v=12.11.4','./meal-periods.css?v=12.11.4','./qulora-analysis.js?v=12.11.4','./assets/forecast-kitchen.webp?v=12.11.4','./assets/forecast-flame.webp?v=12.11.4','./assets/analysis-lunch.webp?v=12.11.4','./assets/data-kitchen.webp?v=12.11.4','./assets/editorial-fastfood.webp?v=12.11.4','./assets/editorial-greenwork.webp?v=12.11.4','./assets/editorial-crossover.webp?v=12.11.4','./assets/editorial-breakfast.webp?v=12.11.4','./assets/editorial-tops.webp?v=12.11.4','./assets/editorial-review.webp?v=12.11.4','./assets/editorial-salatbowl.webp?v=12.11.4','./assets/editorial-dessert.webp?v=12.11.4'];

self.addEventListener('install',event=>{
  event.waitUntil(
    caches.open(CACHE)
      .then(async cache=>{
        for(const url of CORE){
          try{
            const r=await fetch(url,{cache:'no-store'});
            if(r&&r.ok)await cache.put(url,r.clone());
          }catch(e){}
        }
      })
      .then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&k.startsWith('qulora-')).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;

  const isNavigation=event.request.mode==='navigate'||url.pathname.endsWith('/index.html')||url.pathname.endsWith('/');
  const isFreshData=url.pathname.endsWith('/trend-data.json')||url.pathname.endsWith('/web-ranking-data.json');

  if(isNavigation){
    event.respondWith(
      fetch(event.request,{cache:'no-store'})
        .then(async r=>{
          if(r&&r.ok){
            try{const c=await caches.open(CACHE);await c.put('./index.html',r.clone())}catch(e){}
          }
          return r;
        })
        .catch(()=>caches.match('./index.html'))
    );
    return;
  }

  if(isFreshData){
    event.respondWith(
      fetch(event.request,{cache:'no-store'})
        .then(async r=>{
          if(r&&r.ok){try{const c=await caches.open(CACHE);await c.put(event.request,r.clone())}catch(e){}}
          return r;
        })
        .catch(()=>caches.match(event.request))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(hit=>hit||fetch(event.request).then(async response=>{
      if(response.ok&&/\/(?:meal-periods\.(?:js|css)|qulora-analysis\.js|manifest\.webmanifest|assets\/qulora-calendar-(?:32|180|192|512|maskable-512)\.png|assets\/(?:forecast-kitchen|forecast-flame|analysis-lunch|data-kitchen|editorial-(?:fastfood|greenwork|crossover|breakfast|tops|review|salatbowl|dessert))\.webp)$/.test(url.pathname)){
        try{const c=await caches.open(CACHE);await c.put(event.request,response.clone())}catch(e){}
      }
      return response;
    }))
  );
});
