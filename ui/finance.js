/* Daftar finance tools: local-first companion to the main data store. */
(() => {
  const $ = s => document.querySelector(s);
  let ctx, active = 'installments';
  const labels = { installments:'اقساط', budgets:'بودجه‌بندی', checks:'چک‌ها', debts:'طلب و بدهی', assets:'دارایی‌ها', reminders:'یادآورها', security:'قفل برنامه', update:'بررسی به‌روزرسانی' };
  const fields = {
    installments:[['title','عنوان قسط'],['total','مبلغ کل'],['count','تعداد اقساط'],['paid','تعداد پرداخت‌شده'],['due','سررسید بعدی (YYYY-MM-DD)']],
    budgets:[['title','عنوان/دسته'],['limit','سقف بودجه ماهانه']],
    checks:[['title','شرح چک'],['amount','مبلغ'],['due','سررسید (YYYY-MM-DD)'],['kind','دریافتی یا پرداختی (in/out)'],['status','وضعیت (open/paid)']],
    debts:[['title','نام شخص / شرح'],['amount','مبلغ'],['due','سررسید (YYYY-MM-DD)'],['kind','طلب یا بدهی (receivable/payable)'],['status','وضعیت (open/settled)']],
    assets:[['title','نام دارایی (دلار، طلا، نقره...)'],['quantity','مقدار'],['price','قیمت دستی هر واحد'],['unit','واحد (گرم، عدد...)']],
  };
  const arr = key => ctx.data[key] || (ctx.data[key] = []);
  const fa = n => new Intl.NumberFormat('fa-IR').format(Number(n)||0);
  const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function mount(){
    const nav=$('.nav'); if(!nav || $('#view-finance')) return;
    const b=document.createElement('button'); b.className='nav-item'; b.dataset.view='finance'; b.innerHTML='<span>▦</span><span>امور مالی</span>'; nav.insertBefore(b,nav.querySelector('[data-view="settings"]'));
    const section=document.createElement('section'); section.className='view'; section.id='view-finance';
    section.innerHTML='<div class="card"><div class="card-head"><h3>مدیریت مالی پیشرفته</h3><span class="muted small">اطلاعات به‌صورت محلی ذخیره می‌شوند</span></div><div class="seg finance-tabs" id="financeTabs"></div><div id="financePanel" style="margin-top:18px"></div></div>';
    $('.main').appendChild(section);
    const lockScreen=document.createElement('div');lockScreen.id='financeLockScreen';lockScreen.innerHTML='<div class="card"><h2>دفتر قفل است</h2><p>برای ادامه رمز ورود را وارد کنید.</p><input id="financePinInput" type="password" inputmode="numeric" autocomplete="current-password" placeholder="رمز ورود"><button class="btn primary" id="financeUnlock">باز کردن قفل</button><p id="financePinError" class="muted"></p></div>';document.body.appendChild(lockScreen);
    $('#financeUnlock').onclick=unlock;
    $('#financePinInput').addEventListener('keydown',e=>{if(e.key==='Enter')unlock();});
    b.onclick=()=>ctx.go('finance');
    Object.entries(labels).forEach(([k,v])=>{const x=document.createElement('button');x.dataset.tab=k;x.textContent=v;$('#financeTabs').appendChild(x);x.onclick=()=>show(k);});
  }
  function save(){ctx.persist();ctx.render();}
  function add(key){
    const vals={}; for(const [field,label] of fields[key]){
      const v=prompt(label); if(v===null)return; vals[field]=['total','count','paid','limit','amount','quantity','price'].includes(field)?Number(v):v.trim();
      if(['total','count','limit','amount','quantity','price'].includes(field)&&(!Number.isFinite(vals[field])||vals[field]<0)){alert('مقدار عددی معتبر وارد کنید');return;}
    }
    vals.id=Date.now().toString(36)+Math.random().toString(36).slice(2,6); arr(key).push(vals); save(); show(key);
  }
  function remove(key,id){if(!confirm('این مورد حذف شود؟'))return;ctx.data[key]=arr(key).filter(x=>x.id!==id);save();show(key);}
  function table(key){
    const rows=arr(key); if(!rows.length)return '<p class="muted">هنوز موردی ثبت نشده است.</p>';
    return '<div class="table-wrap"><table class="table"><thead><tr>'+fields[key].map(x=>'<th>'+esc(x[1])+'</th>').join('')+'<th>ارزش/عملیات</th></tr></thead><tbody>'+rows.map(x=>'<tr>'+fields[key].map(([f])=>'<td>'+esc(x[f]??'—')+'</td>').join('')+'<td>'+ (key==='assets'?fa(Number(x.quantity)*Number(x.price))+' · ':'')+'<button class="btn danger" data-del="'+esc(x.id)+'">حذف</button></td></tr>').join('')+'</tbody></table></div>';
  }
  function budgetView(){
    const rows=arr('budgets'); if(!rows.length)return '<p class="muted">برای شروع، بودجه هر دسته یا عنوان را اضافه کنید.</p>';
    const tx=ctx.data.transactions||[];
    return rows.map(x=>{const spent=tx.filter(t=>t.type==='expense'&&(t.categoryId===x.title||t.note?.includes(x.title))).reduce((s,t)=>s+Number(t.amount),0);const p=x.limit?Math.min(100,spent/x.limit*100):0;return '<div style="padding:12px 0"><b>'+esc(x.title)+'</b><span style="float:left">'+fa(spent)+' / '+fa(x.limit)+'</span><div style="height:8px;background:var(--border);border-radius:9px;margin-top:10px;overflow:hidden"><div style="height:100%;width:'+p+'%;background:var(--accent,#5b9dff)"></div></div></div>';}).join('');
  }
  function reminders(){
    const today=new Date();today.setHours(0,0,0,0);const all=[...arr('installments').map(x=>({...x,kind:'قسط'})),...arr('checks').filter(x=>x.status!=='paid').map(x=>({...x,kind:'چک'})),...arr('debts').filter(x=>x.status!=='settled').map(x=>({...x,kind:'طلب/بدهی'}))];
    return all.filter(x=>x.due).map(x=>{const d=new Date(x.due+'T00:00:00');const days=Math.ceil((d-today)/86400000);return {...x,days};}).filter(x=>x.days>=0&&x.days<=30).sort((a,b)=>a.days-b.days);
  }
  function show(key){
    active=key; $('#financeTabs').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x.dataset.tab===key));
    const panel=$('#financePanel');
    if(fields[key])panel.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><h3>'+labels[key]+'</h3><button class="btn primary" id="financeAdd">افزودن مورد</button></div>'+ (key==='budgets'?budgetView():table(key));
    else if(key==='reminders'){const r=reminders();panel.innerHTML='<h3>سررسیدهای ۳۰ روز آینده</h3>'+ (r.length?r.map(x=>'<p>'+esc(x.kind)+' · '+esc(x.title)+' — '+esc(x.due)+' ('+(x.days===0?'امروز':fa(x.days)+' روز دیگر')+')</p>').join(''):'<p class="muted">سررسید نزدیکی ثبت نشده است.</p>')+'<button class="btn soft" id="notifyEnable">فعال‌سازی اعلان‌ها</button>'; }
    else if(key==='security'){panel.innerHTML='<h3>قفل برنامه</h3><p class="muted">یک رمز عددی محلی برای قفل‌کردن صفحه تنظیم کنید. رمز به‌صورت هش‌شده ذخیره می‌شود.</p><button class="btn primary" id="pinSet">تنظیم / تغییر رمز</button><button class="btn soft" id="pinLock">قفل همین حالا</button><p class="muted">ورود بیومتریک هنوز در این نسخه فعال نیست؛ در دستگاه‌هایی که ورود بیومتریک بومی پشتیبانی نشود، رمز ورود همچنان روش جایگزین است.</p>'; }
    else {panel.innerHTML='<h3>بررسی به‌روزرسانی</h3><p class="muted" id="updateStatus">برای بررسی نسخه جدید به اینترنت نیاز است.</p><button class="btn primary" id="checkUpdate">بررسی نسخه جدید</button>'; }
    if($('#financeAdd'))$('#financeAdd').onclick=()=>add(key);
    panel.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>remove(key,b.dataset.del));
    $('#notifyEnable')?.addEventListener('click',async()=>{if(!('Notification'in window)){alert('اعلان سیستم در این دستگاه پشتیبانی نمی‌شود.');return;}const p=await Notification.requestPermission();if(p==='granted'){localStorage.setItem('daftar-reminders-enabled','1');notifyDueItems();alert('یادآوری‌ها فعال شدند. هنگام اجرای برنامه، سررسیدهای نزدیک به‌صورت خودکار بررسی می‌شوند؛ برای اعلان هنگام بسته بودن برنامه هنوز زمان‌بندی بومی لازم است.');}else alert('اجازه نمایش اعلان داده نشد.');});
    $('#pinSet')?.addEventListener('click',async()=>{const pin=prompt('رمز عددی حداقل ۴ رقمی را وارد کنید:');if(!pin)return;if(!/^\d{4,12}$/.test(pin)){alert('رمز باید ۴ تا ۱۲ رقم باشد.');return;}const salt=crypto.getRandomValues(new Uint8Array(16));const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:120000,hash:'SHA-256'},key,256);ctx.data.settings.pinSalt=Array.from(salt).join(',');ctx.data.settings.pinHash=Array.from(new Uint8Array(bits)).join(',');save();alert('رمز تنظیم شد.');});
    $('#pinLock')?.addEventListener('click',()=>lock());
    $('#checkUpdate')?.addEventListener('click',checkForUpdates);
  }
  async function verifyPin(pin){
    const s=ctx.data.settings;if(!s.pinHash||!/^\d{4,12}$/.test(pin))return false;
    const salt=new Uint8Array(s.pinSalt.split(',').map(Number));const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:120000,hash:'SHA-256'},key,256);
    return Array.from(new Uint8Array(bits)).join(',')===s.pinHash;
  }
  async function lock(){
    if(!ctx.data.settings.pinHash){alert('ابتدا رمز برنامه را تنظیم کنید.');return;}
    $('#financeLockScreen').classList.add('visible');$('#financePinInput').value='';$('#financePinInput').focus();
  }
  async function unlock(){
    const ok=await verifyPin($('#financePinInput').value);
    if(!ok){$('#financePinError').textContent='رمز اشتباه است.';$('#financePinInput').value='';return;}
    $('#financeLockScreen').classList.remove('visible');$('#financePinError').textContent='';
  }
  function compareVersions(a,b){const x=String(a).replace(/^v/,'').split('.').map(Number),y=String(b).replace(/^v/,'').split('.').map(Number);for(let i=0;i<3;i++){const d=(x[i]||0)-(y[i]||0);if(d)return d;}return 0;}
  async function checkForUpdates(){const status=$('#updateStatus'),button=$('#checkUpdate');if(button)button.disabled=true;if(status)status.textContent='در حال بررسی نسخه منتشرشده…';try{const response=await fetch('https://api.github.com/repos/sarenkaido/drafter/releases/latest',{headers:{Accept:'application/vnd.github+json'}});if(!response.ok)throw new Error('HTTP '+response.status);const release=await response.json();const latest=String(release.tag_name||'').replace(/^v/,'');const current='1.3.1';if(!/^\\d+\\.\\d+\\.\\d+$/.test(latest))throw new Error('نسخه نامعتبر');if(compareVersions(latest,current)>0){if(status)status.textContent='نسخه جدید '+latest+' منتشر شده است.';let link=$('#openLatestRelease');if(!link){link=document.createElement('a');link.id='openLatestRelease';link.className='btn soft';link.textContent='دریافت نسخه جدید';$('#financePanel').appendChild(link);}link.href=release.html_url||'https://github.com/sarenkaido/drafter/releases/latest';link.target='_blank';link.rel='noopener noreferrer';}else if(status)status.textContent='برنامه به‌روز است. نسخه فعلی: '+current;}catch(e){if(status)status.textContent='بررسی به‌روزرسانی ناموفق بود. اتصال اینترنت را بررسی کنید یا صفحه انتشارها را باز کنید.';let link=$('#openLatestRelease');if(!link){link=document.createElement('a');link.id='openLatestRelease';link.className='btn soft';link.textContent='صفحه انتشارها';$('#financePanel').appendChild(link);}link.href='https://github.com/sarenkaido/drafter/releases/latest';link.target='_blank';link.rel='noopener noreferrer';}finally{if(button)button.disabled=false;}}
  function notifyDueItems(){if(!('Notification'in window)||Notification.permission!=='granted'||localStorage.getItem('daftar-reminders-enabled')!=='1')return;const today=new Date().toISOString().slice(0,10);for(const item of reminders().filter(x=>x.days<=3)){const key='daftar-notified:'+today+':'+item.id;if(localStorage.getItem(key))continue;new Notification('یادآوری دفتر',{body:item.kind+' · '+item.title+' · '+item.due});localStorage.setItem(key,'1');}}
  function init(context){ctx=context;mount();notifyDueItems();setInterval(notifyDueItems,30*60*1000);}
  function render(){show(active);notifyDueItems();}
  window.DaftarFinance={init,render};
})();