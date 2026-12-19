'use strict';
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const panel=$('#panel'), content=$('#panelBody'), page=$('#reader'), home=$('#home');
const sections=['Torah','Prophets','Writings'], hebrew=['תורה','נביאים','כתובים'];
const memory={};
function read(key,fallback){
  try {return JSON.parse(localStorage.getItem('kpv.'+key))??fallback} catch {return memory[key]??fallback}
}
function write(key,value){
  memory[key]=value;
  try{localStorage.setItem('kpv.'+key,JSON.stringify(value));return true}catch{return false}
}
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const url=(b,n,v)=>'#/'+b.code+'/'+n+(v?'/'+v:'');
const label=(b,n,v)=>b.title+' '+n+(v?':'+v:'');
const end=b=>b.start+b.counts.length-1;
function valid(b,n,v){
  return b&&Number.isInteger(n)&&n>=b.start&&n<=end(b)&&
    (v===undefined||Number.isInteger(v)&&v>0&&v<=b.counts[n-b.start]);
}
// Old shared links and saved places use the same chapter numbers as Isaiah.
const canonicalHash=hash=>String(hash).replace(/^#\/ISA[12]\//,'#/ISA/');
function parse(hash){
  const parts=canonicalHash(hash).match(/^#\/([A-Z0-9]+)\/(\d+)(?:\/(\d+))?$/);
  if(!parts)return;
  const b=books.find(i=>i.code===parts[1]), n=+parts[2], v=parts[3]===undefined?undefined:+parts[3];
  if(valid(b,n,v))return {b,n,v};
}
let current,serial=0,timer;
function notify(text){
  clearTimeout(timer);
  $('#toast').textContent=text;
  timer=setTimeout(()=>$('#toast').textContent='',2300);
}
function show(title,html,focus){
  $('#panelTitle').textContent=title;
  content.innerHTML=html;
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
  (focus?$(focus):$('#dismiss')).focus({preventScroll:true});
}
$('#dismiss').onclick=()=>panel.close();
// Share only the public homepage, even from a bookmark or the downloaded reader.
const publicLink=$('meta[property="og:url"]').content;
const readerTitle=$('meta[property="og:title"]').content;
$('#shareKpv').onclick=async()=>{
  if(typeof navigator.share==='function'){
    try{
      await navigator.share({title:readerTitle,url:publicLink});
      return;
    }catch(error){
      if(error.name==='AbortError')return;
    }
  }
  show('Share KPV','<p>Share the free Hebrew and English reader with anyone.</p>'+
    '<input id="shareUrl" type="text" readonly aria-label="KPV website address">'+
    '<button class="solid" id="copyKpv">Copy link</button><p id="copyStatus" role="status"></p>');
  const field=$('#shareUrl'),status=$('#copyStatus');
  field.value=publicLink;
  field.onclick=()=>field.select();
  $('#copyKpv').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(publicLink);
      status.textContent='Link copied. Paste it into a message or email.';
    }catch{
      field.focus();
      field.select();
      field.setSelectionRange(0,field.value.length);
      status.textContent='Use Copy on the selected link, then paste it into a message or email.';
    }
  };
};
panel.addEventListener('click',e=>{
  if(e.target===panel){
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
  }
});
$('#cover').onclick=()=>{
  show($('.edition').textContent,'<img id="largeCover" alt="The green and gold KPV cover">');
  $('#largeCover').src=$('#cover img').src;
};
$('#about').onclick=e=>e.currentTarget.setAttribute('aria-expanded',$('#description').classList.toggle('expanded'));
function bookRow(b){
  return '<button class="book" data-book="'+b.code+'">'+b.title+'<span lang="he" dir="rtl">'+b.he+'</span>'+icon('down')+'</button>';
}
function group(i){
  all('.group').forEach((el,j)=>el.classList.toggle('selected',i===j));
  all('#tabs button').forEach((el,j)=>el.setAttribute('aria-pressed',i===j));
}
$('#groups').innerHTML=sections.map((s,i)=>'<section class="group"><h3>'+s+'<span lang="he" dir="rtl">'+hebrew[i]+'</span></h3>'+
  books.filter(b=>b.group===i).map(bookRow).join('')+'</section>').join('');
$('#tabs').innerHTML=sections.map(s=>'<button>'+s+'</button>').join('');
all('#tabs button').forEach((el,i)=>el.onclick=()=>group(i));
group(parse(read('last',''))?.b.group??0);

function picker(b){
  const options=sections.map((name,g)=>'<optgroup label="'+name+'">'+books.filter(i=>i.group===g).map(i=>
    '<option value="'+i.code+'" '+(i===b?'selected':'')+'>'+i.title+' · '+i.he+'</option>').join('')+'</optgroup>').join('');
  show('Choose a chapter','<select id="bookSelect" aria-label="Book">'+options+'</select><div class="chapters"></div>');
  function draw(){
    const selected=books.find(i=>i.code===$('#bookSelect').value);
    $('.chapters').innerHTML=selected.counts.map((_,index)=>{
      const n=selected.start+index, active=current?.b===selected&&current.n===n;
      return '<a href="'+url(selected,n)+'" aria-label="'+label(selected,n)+'" '+(active?'class="active" aria-current="page"':'')+'>'+n+'</a>';
    }).join('');
    panel.scrollTop=0;
    const active=$('.chapters .active');
    if(active&&active.offsetTop>panel.clientHeight-50)panel.scrollTop=active.offsetTop-panel.clientHeight/2;
  }
  $('#bookSelect').onchange=draw;
  draw();
}
$('#pick').onclick=()=>picker(current.b);
document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-book]');
  if(btn){picker(books.find(b=>b.code===btn.dataset.book));return}
  const a=e.target.closest('a[href^="#"]');
  if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  if(panel.open)panel.close();
  if(a.hash===location.hash){e.preventDefault();route()}
});
function search(){
  show('Find a book or passage','<input id="query" type="search" autocomplete="off" placeholder="Try Genesis 1 or Psalm 23:4" aria-label="Book, chapter or verse"><div id="results"></div>','#query');
  const input=$('#query'), results=$('#results');
  const clean=s=>s.toLowerCase().replace(/[\s.׳״]/g,'');
  function update(){
    const match=input.value.trim().match(/^(.*?[^\d\s]\s*)(\d+)(?:\s*:\s*(\d+))?$/);
    const query=clean(match?match[1]:input.value);
    const n=match?+match[2]:undefined,v=match?.[3]?+match[3]:undefined;
    const hits=books.filter(b=>{
      const names=[b.title,b.he,b.code,b.title.replace(/^[12] /,''),b.he.replace(/ [אב]$/,'')];
      if(b.code==='SNG')names.push('Song of Solomon');
      return names.some(s=>clean(s).startsWith(query))&&(!match||query&&valid(b,n,v));
    });
    results.innerHTML=hits.map(b=>match?'<a class="book" href="'+url(b,n,v)+'">'+label(b,n,v)+icon('down')+'</a>':bookRow(b)).join('')||
      '<p>No matching passage. Check the book name and the Hebrew chapter and verse numbers.</p>';
  }
  input.oninput=update;
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();results.firstElementChild?.click()}};
  update();
}
$('#find').onclick=search;
document.addEventListener('keydown',e=>{if(!panel.open&&e.key==='/'&&!e.metaKey&&!e.ctrlKey){e.preventDefault();search()}});
const settings=read('settings',{size:1,lang:'Both',theme:'Light'});
const sizes=[1.09,1.28,1.47,1.7,2.0];
function apply(){
  document.documentElement.classList.toggle('dark',settings.theme==='Dark');
  page.dataset.language=settings.lang;
  page.style.setProperty('--size',sizes[settings.size]+'rem');
}
apply();
$('#prefs').onclick=()=>{
  const choices=(key,values)=>'<div class="setting">'+values.map(s=>'<button class="option" data-setting="'+key+'" aria-pressed="'+(settings[key]===s)+'">'+s+'</button>').join('')+'</div>';
  show('Reading settings','<div class="setting"><b>Verse text size</b><button class="step" id="smaller" aria-label="Smaller text">−</button><button class="step" id="larger" aria-label="Larger text">+</button></div><p id="sample">KPV &nbsp; <span lang="he">תנ״ך</span></p><p>Verse language</p>'+choices('lang',['Both','Hebrew','English'])+'<p>Appearance</p>'+choices('theme',['Light','Dark']));
  function refresh(){
    apply();write('settings',settings);
    $('#smaller').disabled=settings.size===0;
    $('#larger').disabled=settings.size===sizes.length-1;
    $('#sample').style.font=sizes[settings.size]+'rem Georgia,serif';
    all('.option').forEach(btn=>btn.setAttribute('aria-pressed',settings[btn.dataset.setting]===btn.textContent));
  }
  $('#smaller').onclick=()=>{settings.size--;refresh()};
  $('#larger').onclick=()=>{settings.size++;refresh()};
  all('.option').forEach(btn=>btn.onclick=()=>{settings[btn.dataset.setting]=btn.textContent;refresh()});
  refresh();
};
const marks=new Set(read('marks',[]).map(canonicalHash).filter(parse));
function updateMark(btn){
  const saved=marks.has(btn.dataset.path),{v}=parse(btn.dataset.path);
  btn.setAttribute('aria-pressed',saved);
  btn.setAttribute('aria-label',(saved?'Remove bookmark for verse ':'Bookmark verse ')+v);
}
function toggle(path){
  if(marks.has(path))marks.delete(path);else marks.add(path);
  const ok=write('marks',[...marks]);
  all('.save').forEach(updateMark);
  notify(ok?(marks.has(path)?'Verse bookmarked':'Bookmark removed'):'Saved for this visit only');
}
function saved(){
  show('Bookmarks','<p>'+(marks.size?'Saved on this device.':'Tap the bookmark beside a verse to save it on this device.')+'</p>'+
    [...marks].reverse().map(h=>{
      const {b,n,v}=parse(h), title=label(b,n,v);
      return '<div class="save-row"><a href="'+url(b,n,v)+'">'+title+'</a><button class="remove" data-path="'+url(b,n,v)+'" aria-label="Remove '+title+'">'+icon('close')+'</button></div>';
    }).join(''));
  all('.remove').forEach(btn=>btn.onclick=()=>{toggle(btn.dataset.path);saved()});
}
$('#saved').onclick=saved;
function neighbor(b,n,d){
  if(valid(b,n+d))return url(b,n+d);
  const other=books[books.indexOf(b)+d];
  if(other)return url(other,d===1?other.start:end(other));
}
function navigate(b,n){
  for(const d of [-1,1]){
    const target=neighbor(b,n,d);
    all(d===1?'.next':'.prev').forEach(el=>{
      if(target)el.href=target;else el.removeAttribute('href');
    });
  }
  $('#pick span').textContent=label(b,n);
  $('#chapterTitle').innerHTML='<span lang="he" dir="rtl">'+b.he+'</span><h1>'+label(b,n)+'</h1>';
}
const verses=$('#verses');
function render(b,n,v,rows){
  const fragment=document.createDocumentFragment();
  rows.forEach(([he,en],i)=>{
    const el=document.createElement('section'),num=i+1;
    el.id='v'+num;
    el.className='verse'+(num===v?' focus':'');
    el.innerHTML='<span class="num">'+num+'</span><button class="save">'+icon('mark')+'</button><p class="hebrew" dir="rtl" lang="he"></p><p class="english"></p>';
    el.children[2].textContent=he;
    el.children[3].textContent=en;
    const btn=el.children[1];
    btn.dataset.path=url(b,n,num);
    updateMark(btn);
    btn.onclick=()=>toggle(btn.dataset.path);
    fragment.append(el);
  });
  verses.replaceChildren(fragment);
  if(v)$('#v'+v).scrollIntoView({block:'start'});
}
async function route(){
  const token=++serial, hash=location.hash;
  if(panel.open)panel.close();
  current=parse(hash);
  page.hidden=!current;
  home.hidden=!!current;
  $('#allbooks').classList.toggle('active',!current);
  window.scrollTo(0,0);
  if(!current){
    document.title=readerTitle;
    const last=parse(read('last',''));
    if(last){
      $('#resume').href=url(last.b,last.n,last.v);
      $('#resume').textContent='Resume '+label(last.b,last.n,last.v);
    }
    if(hash==='#books')$('#library').scrollIntoView();
    else if(hash==='#install'&&kpvLocal.openGuide)kpvLocal.openGuide();
    else if(hash&&hash!=='#home')notify('Passage unavailable. Choose a book.');
    return;
  }
  const {b,n,v}=current;
  if(hash!==canonicalHash(hash))history.replaceState(null,'',url(b,n,v));
  group(b.group);
  document.title=label(b,n,v)+' · KPV';
  navigate(b,n);
  verses.setAttribute('aria-busy','true');
  verses.textContent='Loading chapter…';
  try{
    let rows=await kpvLocal.get(b.code+'/'+n);
    if(!rows){
      const response=await fetch('text/'+b.code+'/'+n+'.json');
      if(!response.ok)throw Error();
      rows=await response.json();
    }
    if(token!==serial)return;
    if(!Array.isArray(rows)||rows.length!==b.counts[n-b.start])throw Error();
    render(b,n,v,rows);
    write('last',url(b,n,v));
  }catch{
    if(token!==serial)return;
    verses.innerHTML='<p>Couldn’t load this chapter. Check your connection and try again.</p><button class="solid">Try again</button>';
    $('#verses button').onclick=route;
  }finally{if(token===serial)verses.setAttribute('aria-busy','false')}
}
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('hashchange',route);
kpvLocal.init();
route();
