import {getRequestHeaders, characters, menu_type} from '/script.js';
const by=id=>document.getElementById(id);
const notes=c=>c.data?.creator_notes??c.creatorcomment??'';
const norm=s=>s.replace(/\r\n?/g,'\n');
const current=()=>menu_type==='create'?'':by('avatar_url_pole')?.value;
const fail=m=>{throw new Error(m)};
async function api(path,body){
 const r=await fetch('/api/characters/'+path,{method:'POST',headers:getRequestHeaders(),body:JSON.stringify(body)});
 if(!r.ok)fail(r.status===413?'Таверна отклонила размер карточки. Уменьши число фото.':'Таверна вернула ошибку '+r.status+'. Проверь версию и подключение.');
 if(path==='get'){
  const c=await r.json();
  if(!c.data||c.avatar&&c.avatar!==body.avatar_url)fail('Не удалось подтвердить карточку.');
  return c;
 }
}
const read=avatar=>api('get',{avatar_url:avatar});
const tag=url=>'<img width="100%" alt="" src="'+url+'">';
function parse(s){
 const texts=[],photos=[];let pos=0;
 for(const m of s.matchAll(/<img\b[^>]*>/gi)){
  const src=m[0].match(/\ssrc\s*=\s*(["'])(.*?)\1/i);
  if(!src)continue;
  texts.push(s.slice(pos,m.index));pos=m.index+m[0].length;
  photos.push({raw:m[0],url:src[2]});
 }
 texts.push(s.slice(pos));return {texts,photos};
}
function compose({texts,photos}){return texts.map((t,i)=>t+(photos[i]?.raw||'')).join('')}
function add(d,p){const i=d.photos.length;if(d.texts[i]&&!d.texts[i].endsWith('\n\n'))d.texts[i]+='\n\n';else if(!d.texts[i]&&i)d.texts[i]='\n\n';d.photos.push(p);d.texts.push('')}
function remove(d,i){d.photos.splice(i,1);const t=d.texts.splice(i+1,1)[0];if(t.trim())d.texts[i]+=t;else if(!d.texts[i].trim())d.texts[i]=i&&i<d.photos.length?'\n\n':''}
async function imageFile(f){
 const b=new Uint8Array(await f.slice(0,12).arrayBuffer()),sig=String.fromCharCode(...b);
 const type=sig.startsWith('\x89PNG')?'png':sig.startsWith('\xff\xd8\xff')?'jpeg':sig.startsWith('GIF8')?'gif':sig.startsWith('RIFF')&&sig.endsWith('WEBP')?'webp':sig.slice(4,12)==='ftypavif'?'avif':null;
 if(!type)fail('Выбери PNG, JPEG, WebP, GIF или AVIF. Набор не изменён.');
 const url=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>no(Error('Не удалось прочитать файл.'));reader.readAsDataURL(f.slice(0,f.size,'image/'+type))});
 const im=new Image();im.src=url;await im.decode().catch(()=>fail('Изображение не открылось. Набор не изменён.'));
 return {url,raw:tag(url)};
}
let previous;
const launch=document.createElement('button');
launch.type='button';launch.id='notes-gallery-open';launch.textContent='✎  Текст и фото примечания';
launch.style.cssText='display:block;width:100%;margin:6px 0;padding:9px;border-radius:12px;border:1px solid currentColor;background:#ac508428;color:inherit;font:inherit;cursor:pointer;min-height:42px';
function mount(){const anchor=by('spoiler_free_desc')||by('descriptionWrapper');if(anchor&&!by(launch.id))anchor.before(launch)}
mount();if(!launch.isConnected)document.addEventListener('DOMContentLoaded',mount,{once:true});
launch.onclick=async e=>{
 e.stopPropagation();
 const avatar=current(),field=by('creator_notes_textarea');
 if(!avatar||!field)return alert('Открой существующую карточку персонажа.');
 launch.disabled=true;
 try{
  const c=await read(avatar);
  if(avatar!==current()||norm(notes(c))!==field.value)fail('Поле и сохранённая карточка различаются. Дождись автосохранения и снова открой редактор.');
  editor(avatar,c,field)
 }catch(err){alert(err.message)}finally{launch.disabled=false}
};
function editor(avatar,c,field){
 const dlg=document.createElement('dialog');
 dlg.style.cssText='padding:0!important;border:0!important;background:transparent!important;width:min(100%,580px)!important;max-width:100vw!important;height:94dvh!important;max-height:100dvh!important;margin:auto!important;overflow:hidden!important;color-scheme:dark';
 const host=document.createElement('div');dlg.append(host);host.style.height='100%';
 const root=host.attachShadow({mode:'open'});
 root.innerHTML=`<style>
 *{box-sizing:border-box}main{background:#241624;color:#fff4fb;height:100%;display:flex;flex-direction:column;border:1px solid #915576;border-radius:19px;font:15px/1.4 system-ui;overflow:hidden;text-align:left}
 header,footer{padding:12px;background:#392338}header,.row{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
 b{flex:1;overflow-wrap:anywhere}small{display:block;color:#e3bdd5;font-size:13px;margin:5px 0}
 section{padding:12px;overflow:auto;overscroll-behavior:contain;flex:1;min-height:0}
 button,textarea{font:inherit;color:inherit;border:1px solid #82516e;background:#482a42;border-radius:12px;padding:9px;min-height:44px;cursor:pointer}
 button:disabled{opacity:.42}button:active{background:#884a72}.primary{background:#ffaed7;color:#36142b;font-weight:700;flex:1}
 textarea{display:block;width:100%;background:#1b111e;cursor:text;resize:vertical;font-size:16px;margin:8px 0}
 article{padding:9px;background:#352136;border-radius:14px;margin:10px 0}img{display:block;width:100%;max-height:35dvh;object-fit:contain;border-radius:9px;margin-bottom:8px}
 .red{color:#ffb1b8}#msg{overflow-wrap:anywhere;margin:0 0 8px;font-size:14px}#restore{width:100%;background:#532947}
 </style><main><header><b></b><button id="close">Закрыть</button></header>
 <section><button id="restore">Восстановить фото из файла</button><small id="hint"></small>
 <div id="list"></div><button id="back">Вернуть прошлое примечание</button></section>
 <footer><p role="status" id="msg"></p><div class="row"><button id="add">＋ Фото</button><button id="undo">Отменить</button><button class="primary" id="save">Сохранить</button></div></footer></main>`;
 const $=id=>root.getElementById(id),info=s=>$('msg').textContent=s;
 root.querySelector('b').textContent=c.name||avatar;
 const base=notes(c);let d=parse(base),history=[],busy=false;
 $('hint').textContent='Загруженные фото заменят текущие по порядку. Текст и остальные фото сохранятся. Для добавления нажми «＋ Фото».';
 $('back').hidden=previous?.avatar!==avatar;
 function draw(){
  $('list').replaceChildren();$('undo').disabled=!history.length;
  d.texts.forEach((t,i)=>{
   const a=document.createElement('textarea');a.rows=i||!t?1:3;a.value=t;a.placeholder=i?'Подпись или текст после фото':'Текст примечания';a.oninput=()=>{d.texts[i]=a.value};$('list').append(a);
   const p=d.photos[i];if(!p)return;
   const box=document.createElement('article'),row=document.createElement('div'),label=document.createElement('small');row.className='row';label.textContent='Фото '+(i+1);box.append(label);
   if(/^data:image\/(png|jpeg|gif|webp|avif);base64,/i.test(p.url)){
    const im=new Image();im.alt='Фото '+(i+1);im.onload=()=>label.textContent+=' · '+im.naturalWidth+' × '+im.naturalHeight;im.onerror=()=>label.textContent+=' · не удалось открыть';im.src=p.url;box.append(im)
   }else label.textContent+=' · внешняя ссылка';
   function button(text,fn,disabled=false){const b=document.createElement('button');b.textContent=text;b.onclick=fn;b.disabled=disabled;row.append(b);return b}
   const move=j=>edit(()=>{[d.photos[j],d.photos[i]]=[d.photos[i],d.photos[j]]});
   button('↑',()=>move(i-1),!i);button('↓',()=>move(i+1),i===d.photos.length-1);
   button('Заменить',()=>choose(i));button('Удалить',()=>edit(()=>remove(d,i))).className='red';
   box.append(row);$('list').append(box)
  });info('Фото · '+d.photos.length+'　 Без сжатия')
 }
 function edit(fn){history.push(compose(d));if(history.length>6)history.shift();fn();draw()}
 $('undo').onclick=()=>{d=parse(history.pop());draw()};
 $('back').onclick=()=>edit(()=>d=parse(previous.value));
 async function run(fn){
  if(busy)return;busy=true;root.querySelector('main').inert=true;
  try{await fn()}catch(err){info(err.message)}finally{busy=false;root.querySelector('main').inert=false}
 }
 function choose(i){
  const input=document.createElement('input');input.type='file';input.multiple=i===undefined;input.accept='image/*';
  input.onchange=()=>run(async()=>{
   const batch=[];for(const f of input.files){info('Читаю фото '+(batch.length+1)+' из '+input.files.length);batch.push(await imageFile(f))}
   if(!batch.length)return;
   edit(()=>{if(i===undefined)batch.forEach(p=>add(d,p));else d.photos[i]=batch[0]});
   if(i===undefined)$('list').lastElementChild.scrollIntoView({block:'end'});
  });input.click()
 }
 $('add').onclick=()=>choose();
 $('restore').onclick=()=>{
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
  input.onchange=()=>run(async()=>{
   if(!input.files.length)return;
   const data=JSON.parse(await input.files[0].text());
   if(data?.format!=='notes-gallery-v1'||!Array.isArray(data.photos)||!data.photos.length)fail('Нужен файл резервной копии фото.');
   const photos=[];
   for(const url of data.photos){
    if(typeof url!=='string'||!/^data:image\/(?:webp|png|jpeg|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(url))fail('Неизвестный формат фото.');
    const im=new Image();im.src=url;await im.decode().catch(()=>fail('Копия повреждена. Изменения не внесены.'));
    photos.push({url,raw:tag(url)});
   }
   edit(()=>{
    if(!compose(d).trim()&&typeof data.title==='string')d.texts[0]=data.title.replace(/[<>{}]/g,'');
    photos.forEach((p,i)=>{if(d.photos[i])d.photos[i]=p;else add(d,p)});
   });
   info('Восстановлено фото · '+photos.length+'. Проверь порядок и нажми «Сохранить».')
  });input.click();
 };
 function close(){if(!busy&&(compose(d)===base||confirm('Закрыть без сохранения изменений?')))dlg.close()}
 dlg.oncancel=e=>{e.preventDefault();close()};$('close').onclick=close;dlg.onclose=()=>dlg.remove();
 $('save').onclick=()=>run(async()=>{
  const value=compose(d);
  if(value===base){dlg.close();return}
  if(!value.trim()&&!confirm('Очистить примечание?'))return;
  info('Сверяю карточку…');
  const before=await read(avatar);
  if(current()!==avatar||field.value!==norm(base)||notes(before)!==base)fail('Карточка изменилась. Запись отменена.');
  previous={avatar,value:base};
  info('Сохраняю и проверяю…');
  await api('merge-attributes',{avatar,data:{creator_notes:value},creatorcomment:value});
  const after=await read(avatar);
  if(notes(after)!==value)fail('Запись не подтверждена. Проверь карточку перед повтором.');
  const ch=characters.find(x=>x.avatar===avatar);
  if(ch){ch.data.creator_notes=value;ch.creatorcomment=value;if(after.json_data)ch.json_data=after.json_data}
  if(current()===avatar){
   field.value=value;
   if(after.json_data&&by('character_json_data'))by('character_json_data').value=after.json_data;
   try{const {formatCreatorNotes}=await import('/scripts/chats.js');if(current()===avatar&&by('creator_notes_spoiler'))by('creator_notes_spoiler').innerHTML=formatCreatorNotes(value,avatar)}catch{}
  }
  dlg.close();launch.textContent='✓ Примечание сохранено и проверено';setTimeout(()=>launch.textContent='✎  Текст и фото примечания',3500)
 });
 draw();document.body.append(dlg);dlg.showModal();
}
