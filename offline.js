'use strict';
const kpvLocal=(()=>{
  const edition='kpv-1';
  const storeName='chapters';
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const android=/Android/i.test(navigator.userAgent);
  const installed=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  const available=window.isSecureContext&&'serviceWorker' in navigator&&'indexedDB' in window&&'caches' in window;
  let connection,registration,saved=false,busy=false,status='',problem=false;
  let lastBook;
  const chapters=new Map();
  for(const b of books)b.counts.forEach((count,i)=>chapters.set(b.code+'/'+(i+b.start),count));

  function db(){
    if(!connection)connection=new Promise((resolve,reject)=>{
      const request=indexedDB.open('kpv-offline',1);
      request.onupgradeneeded=()=>request.result.createObjectStore(storeName);
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const d=request.result;
        d.onversionchange=()=>{d.close();connection=null};
        d.onclose=()=>{connection=null};
        resolve(d);
      };
    }).catch(err=>{connection=null;throw err});
    return connection;
  }
  async function get(key){
    if(!available)return null;
    try{
      const [code,n]=key.split('/');
      if(n&&lastBook?.code===code)return lastBook.rows[n];
      const database=await db();
      const lookup=id=>new Promise((resolve,reject)=>{
        const req=database.transaction(storeName).objectStore(storeName).get(id);
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>resolve(req.result);
      });
      let value=await lookup(code);
      // Earlier offline saves kept Isaiah in two records, already numbered 1–66.
      if(!value&&code==='ISA'){
        const [first,second]=await Promise.all([lookup('ISA1'),lookup('ISA2')]);
        if(first&&second)value={...first,...second};
      }
      if(!n||!value)return value;
      lastBook={code,rows:value};
      return value[n];
    }catch{return null}
  }
  async function storeAll(data){
    // Validate before committing. A failed save leaves any previous edition intact.
    for(const [id,count] of chapters){
      const rows=data[id];
      if(!Array.isArray(rows)||rows.length!==count||rows.some(row=>!Array.isArray(row)||row.length!==2||
          row.some(t=>typeof t!=='string'||!t.trim())))throw Error('invalid chapter');
    }
    const database=await db();
    return new Promise((resolve,reject)=>{
      const tx=database.transaction(storeName,'readwrite');
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(tx.error||Error('storage'));
      const store=tx.objectStore(storeName);
      store.clear();
      // One write per book avoids hundreds of separate round trips on mobile WebKit.
      for(const b of books){
        const rows={};
        b.counts.forEach((_,i)=>{rows[b.start+i]=data[b.code+'/'+(b.start+i)]});
        store.put(rows,b.code);
      }
      store.put(edition,'edition');
    });
  }
  function install(){
    if(!registration)registration=navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
      .then(()=>navigator.serviceWorker.ready).catch(()=>{registration=null;return null});
    return registration;
  }
  async function shellReady(){
    const ready=await Promise.race([install(),new Promise(resolve=>setTimeout(()=>resolve(null),20000))]);
    if(!ready?.active)return false;
    return !!(await caches.match(new URL('./',location.href).href));
  }
  function refresh(){
    $('#downloadTitle').textContent=busy?'Saving the KPV…':saved?'Ready offline':'Download the KPV';
    $('#downloadHint').textContent=saved?'929 chapters':busy?'Keep this open':'Read offline';
    if(!$('#downloadBox'))return;
    $('#saveStatus').textContent=status;
    $('#saveProgress').hidden=!busy;
    $('#saveAll').hidden=busy||!available;
    $('#saveAll').textContent=problem?'Try again':saved?'Refresh offline copy':'Save all 929 chapters';
    $('#readLocal').hidden=!saved||busy;
    $('#readLocal').href=$('#resume').getAttribute('href');
    $('#readLocal').textContent=$('#resume').textContent;
    $('#saveAll').classList.toggle('solid',!saved);
    $('#saveAll').classList.toggle('alt-file',saved);
  }
  async function download(){
    if(busy)return;
    busy=true;problem=false;
    status='Downloading the Hebrew and English text. Keep the reader open.';
    refresh();
    try{
      if(!await shellReady())throw Error('reader unavailable');
      const response=await fetch('kpv-text.json?v=2',{cache:'no-store'});
      if(!response.ok)throw Error('download');
      const data=await response.json();
      status='Checking and saving all 929 chapters…';
      refresh();
      await storeAll(data);
      lastBook=null;
      if(await get('edition')!==edition)throw Error('storage');
      saved=true;
      status='Ready offline. You can close and reopen the reader without internet.';
      if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
    }catch(error){
      problem=true;
      registration=null;
      status=error.name==='QuotaExceededError'?'There isn’t enough space. Free up some storage, then try again.':
        'Couldn’t save the reader. Check your connection and available storage, then try again.';
      if(saved)status+=' Your earlier copy is still available.';
    }finally{
      busy=false;
      refresh();
      if(!panel.open)notify(saved&&!problem?'Ready offline':'Download incomplete');
    }
  }
  function guide(expanded){
    return `<details class="phone-tip" ${expanded?'open':''}>
      <summary>How to install on your phone</summary>
      <div class="phone-tabs" role="group" aria-label="Choose your device">
        <button class="option" data-phone="apple" aria-controls="phoneSteps">iPhone / iPad</button>
        <button class="option" data-phone="android" aria-controls="phoneSteps">Android</button>
      </div>
      <ol id="phoneSteps" aria-live="polite"></ol>
    </details>`;
  }
  function selectPhone(device){
    const steps=device==='android'?[
      'Open <strong>kpv-tanakh.github.io</strong> in <strong>Chrome</strong>.',
      'Tap <strong>⋮</strong>, then <strong>Install and create shortcut</strong> or <strong>Add to Home screen</strong>.',
      'Tap <strong>Install</strong> or <strong>Add</strong>.'
    ]:[
      'Open <strong>kpv-tanakh.github.io</strong> in <strong>Safari</strong>.',
      'Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.',
      'Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.'
    ];
    steps.push(
      'While online, tap the new <strong>KPV</strong> icon on your Home Screen.',
      'Tap <strong>Download the KPV</strong>, then <strong>Save all 929 chapters</strong>.',
      'Wait for <strong>Ready offline</strong>.'
    );
    for(const button of all('[data-phone]'))button.setAttribute('aria-pressed',button.dataset.phone===device);
    $('#phoneSteps').innerHTML=steps.map(text=>'<li>'+text+'</li>').join('');
  }
  function open(explicit=false){
    const tip=guide(explicit||((ios||android)&&!installed()&&!saved));
    if(!available)status='Offline storage is unavailable here. Try Safari or Chrome, or use a file below.';
    else if(!busy&&!problem)status=saved?'All 929 chapters are saved here. You can read without internet.':'';
    show('Read offline','<div id="downloadBox" class="offline-box">'+
      '<p class="offline-main">Save all '+books.length+' books (about 9 MB) to read without internet.</p>'+
      tip+'<p id="saveStatus" role="status"></p><progress id="saveProgress" aria-label="Saving chapters" hidden></progress>'+
      '<a class="solid" id="readLocal" hidden></a><button id="saveAll" class="solid"></button>'+
      '<h3>Download a file</h3>'+
      '<a class="alt-file" href="KPV-Reader.html?v=6" download="KPV-Reader.html"><span>Reader for computers</span><small>HTML · 9 MB</small></a>'+
      '<a class="alt-file" href="KPV-Tanakh.epub?v=3" download="KPV-Tanakh.epub"><span>Apple Books edition</span><small>EPUB · 4 MB</small></a></div>');
    $('#saveAll').onclick=download;
    selectPhone(android?'android':'apple');
    for(const button of all('[data-phone]'))button.onclick=()=>selectPhone(button.dataset.phone);
    refresh();
  }
  async function init(){
    $('#downloads').onclick=()=>open();
    panel.addEventListener('close',()=>{
      if(!panel.open&&location.hash==='#install')history.replaceState(null,'',location.pathname+location.search);
    });
    if(!available)return;
    try{
      install();
      if(await get('edition')===edition&&await shellReady()){
        saved=true;
        if($('#downloadBox')&&!busy&&!problem)status='All 929 chapters are saved here. You can read without internet.';
        refresh();
      }
    }catch{/* Browsing online remains available even when storage is blocked. */}
  }
  return {get,init,openGuide:()=>open(true)};
})();
