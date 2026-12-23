'use strict';
document.documentElement.classList.add('js');
const root=document.documentElement;
let preferred;
try{preferred=localStorage.getItem('wesports-theme');}catch{}
const media=window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme(mode){
 root.dataset.theme=mode;
 for(const b of document.querySelectorAll('.theme-toggle')){
  b.setAttribute('aria-pressed',String(mode==='dark'));
  const label=b.querySelector('[data-theme-label]')||b;label.textContent=mode==='dark'?'Tema claro':'Tema oscuro';
 }
}
applyTheme(preferred==='dark'||preferred==='light'?preferred:media.matches?'dark':'light');
for(const b of document.querySelectorAll('.theme-toggle'))b.addEventListener('click',()=>{
 const next=root.dataset.theme==='dark'?'light':'dark';applyTheme(next);
 try{localStorage.setItem('wesports-theme',next);}catch{}
});
const menu=document.querySelector('.menu-toggle'),nav=document.getElementById('navigation');
if(menu&&nav){menu.addEventListener('click',()=>{const open=nav.classList.toggle('is-open');menu.setAttribute('aria-expanded',String(open));if(open)(nav.querySelector('.nav-item.active')||nav.querySelector('.nav-item'))?.focus();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('is-open')){nav.classList.remove('is-open');menu.setAttribute('aria-expanded','false');menu.focus();}});}
for(const search of document.querySelectorAll('[data-filter]')){
 const region=document.getElementById(search.dataset.filter);if(!region)continue;
 const entries=[...region.querySelectorAll('[data-entry]')],empty=document.getElementById(search.dataset.filter+'-empty');
 const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const update=()=>{const q=normalize(search.value);let shown=0;for(const item of entries){item.hidden=!normalize(item.dataset.search||item.textContent).includes(q);if(!item.hidden)shown++;}if(empty)empty.hidden=shown!==0||entries.length===0;};
 search.addEventListener('input',update);update();
}
const dialog=document.getElementById('confirm-dialog');
let pending=null,approved=null;
if(dialog&&typeof dialog.showModal==='function'){
 const message=dialog.querySelector('#confirm-message'),cancel=dialog.querySelector('[data-confirm-cancel]'),accept=dialog.querySelector('[data-confirm-accept]');
 for(const form of document.querySelectorAll('form[data-confirm]'))form.addEventListener('submit',e=>{
  if(approved===form){approved=null;return;}
  e.preventDefault();if(dialog.open)return;
  pending={form,submitter:e.submitter,focus:document.activeElement};message.textContent=form.dataset.confirm;dialog.showModal();cancel.focus();
 });
 cancel.addEventListener('click',()=>dialog.close());
 accept.addEventListener('click',()=>{if(!pending)return;const {form,submitter}=pending;pending=null;dialog.close();approved=form;try{form.requestSubmit(submitter||undefined);}finally{approved=null;}});
 dialog.addEventListener('close',()=>{if(pending&&!dialog.open){const {focus}=pending;pending=null;if(focus&&focus.isConnected)focus.focus();}});
}else{
 // Fallback conservador para navegadores sin dialog nativo.
 for(const form of document.querySelectorAll('form[data-confirm]'))form.addEventListener('submit',e=>{if(!window.confirm(form.dataset.confirm))e.preventDefault();});
}
for(const button of document.querySelectorAll('[data-dismiss-notice]'))button.addEventListener('click',()=>{const notice=button.closest('.notice');if(notice){notice.remove();const main=document.getElementById('main');if(main)main.focus();}});

// Notificaciones globales: las fuentes del servidor permanecen como fallback sin JS.
const notificationDialog=document.getElementById('notification-dialog');
const notificationQueue=[];
let notificationFocus=null;
const notificationSupported=!!notificationDialog&&typeof notificationDialog.showModal==='function';
function nextNotification(){
 if(!notificationSupported||notificationDialog.open||!notificationQueue.length)return;
 const {kind,title,message,focus}=notificationQueue.shift();
 notificationFocus=focus&&focus.isConnected?focus:document.activeElement;
 notificationDialog.dataset.kind=kind;
 notificationDialog.querySelector('[data-notification-symbol]').textContent=kind==='success'?'✓':kind==='warning'?'!':'×';
 notificationDialog.querySelector('#notification-title').textContent=title;
 notificationDialog.querySelector('#notification-message').textContent=message;
 notificationDialog.showModal();
 notificationDialog.querySelector('[data-notification-accept]').focus();
}
function notify(kind,title,message,focus){
 if(!notificationSupported)return false;
 notificationQueue.push({kind,title,message,focus});nextNotification();return true;
}
if(notificationSupported){
 for(const button of notificationDialog.querySelectorAll('[data-notification-close],[data-notification-accept]'))button.addEventListener('click',()=>notificationDialog.close());
 notificationDialog.addEventListener('close',()=>{
  if(notificationQueue.length){nextNotification();return;}
  const target=notificationFocus&&notificationFocus.isConnected&&notificationFocus!==document.body?notificationFocus:document.getElementById('main');
  notificationFocus=null;if(target&&target.isConnected)target.focus();
 });
 for(const source of document.querySelectorAll('[data-notification-source]')){
  const title=source.querySelector('.notice-content strong'),message=source.querySelector('.notice-content p');
  if(title&&message&&notify(source.dataset.notificationSource,title.textContent,message.textContent,document.querySelector('[data-created-order]')||document.getElementById('main')))source.hidden=true;
 }
}
const createdOrder=document.querySelector('[data-created-order]');if(createdOrder&&!notificationDialog?.open)createdOrder.focus();
for(const b of document.querySelectorAll('[data-print]'))b.addEventListener('click',()=>window.print());

// Diálogos progresivos de catálogo e inventario. Las rutas normales siguen funcionando sin JS.
const inventoryDialog=document.getElementById('inventory-dialog');
const catalogDialog=document.getElementById('catalog-dialog')||inventoryDialog;
const inventoryMode=catalogDialog===inventoryDialog&&!!inventoryDialog;
const modalHome=inventoryMode?'/inventario':'/catalogo';
const modalTitle=inventoryMode?'Inventario':'Catálogo';
if(catalogDialog&&typeof catalogDialog.showModal==='function'){
 const content=catalogDialog.querySelector('[data-catalog-content]'),status=catalogDialog.querySelector('[data-catalog-status]'),heading=catalogDialog.querySelector(inventoryMode?'#inventory-dialog-title':'#catalog-dialog-title');
 let trigger=null,request=null,busy=false;
 const allowed=url=>url.origin===location.origin&&(inventoryMode?(['/agregarinventario','/movimientos','/inventario/valoracion'].includes(url.pathname)||/^\/editarinventario\/[a-f0-9]{24}$/i.test(url.pathname)):(/^\/(?:upimg|catalogo\/(?:carga|clasificaciones|(?:variantes|galeria)\/[a-f0-9]{24})|image\/[a-f0-9]{24}|editarcatalogo\/[a-f0-9]{24})$/i.test(url.pathname)));
 const allowedPost=url=>url.origin===location.origin&&(inventoryMode?(url.pathname==='/addinventario'||/^\/editarinventario\/[a-f0-9]{24}$/i.test(url.pathname)):(allowed(url)||/^\/catalogo\/galeria\/[a-f0-9]{24}\/accion$/i.test(url.pathname)));
 const showStatus=(message,error=false)=>{if(error&&notify('error','No se pudo completar la operación',message,document.activeElement)){status.textContent='';status.classList.remove('modal-error');status.setAttribute('role','status');return;}status.textContent=message;status.classList.toggle('modal-error',error);status.setAttribute('role',error?'alert':'status');};
 async function load(href){
  const url=new URL(href,location.href);if(!allowed(url))return;
  if(request)request.abort();const controller=new AbortController();request=controller;
  content.replaceChildren();heading.textContent=modalTitle;catalogDialog.classList.toggle('inventory-dialog-wide',inventoryMode&&['/movimientos','/inventario/valoracion'].includes(url.pathname));showStatus('Cargando…');
  try{
   const response=await fetch(url,{credentials:'same-origin',signal:controller.signal});
   if(!response.ok||response.redirected)throw Error('No se pudo abrir la ventana.');
   const doc=new DOMParser().parseFromString(await response.text(),'text/html'),panel=doc.querySelector('main [data-modal-panel], main .form-panel'),title=doc.querySelector('main h1');
   if(!panel||!title)throw Error('No se pudo cargar el formulario.');
   if(request!==controller||!catalogDialog.open)return;
   heading.textContent=title.textContent;content.append(document.importNode(panel,true));initStockSelectors(content);showStatus('');
  }catch(e){if(e.name!=='AbortError'&&request===controller)showStatus('No se pudo abrir la ventana. Verifica tu sesión e intenta nuevamente.',true);}
 }
 document.addEventListener('click',event=>{
  const link=event.target.closest(inventoryMode?'a[data-inventory-modal]':'a[data-catalog-modal]');
  if(!link||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  if(!allowed(new URL(link.href,location.href)))return;
  event.preventDefault();if(busy)return;trigger=link;if(!catalogDialog.open)catalogDialog.showModal();load(link.href);
 });
 catalogDialog.addEventListener('click',event=>{
  if(busy)return;
  if(event.target.closest('[data-catalog-close]')){catalogDialog.close();return;}
  const link=event.target.closest('a');if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const url=new URL(link.href,location.href);
  if(url.origin===location.origin&&url.pathname===modalHome){event.preventDefault();catalogDialog.close();}
  else if(allowed(url)){event.preventDefault();load(url.href);}
 });
 catalogDialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 catalogDialog.addEventListener('close',()=>{if(request)request.abort();content.replaceChildren();if(trigger&&trigger.isConnected){const summary=trigger.closest('details:not([open])')?.querySelector('summary');(summary||trigger).focus();}});
 catalogDialog.addEventListener('submit',async event=>{
  const form=event.target;if(!(form instanceof HTMLFormElement))return;
  event.preventDefault();if(busy)return;const target=new URL(form.getAttribute('action')||location.href,location.href);if(!allowedPost(target)){showStatus('No se reconoce la operación solicitada.',true);return;}
  const submit=event.submitter;busy=true;if(submit)submit.disabled=true;showStatus('Guardando…');
  try{
   const fields=new FormData(form);
   const response=await fetch(target.href,{method:'POST',body:form.enctype==='multipart/form-data'?fields:new URLSearchParams(fields),credentials:'same-origin',redirect:'manual'});
   if(response.type==='opaqueredirect'||response.status===302||response.status===303){location.reload();return;}
   const doc=new DOMParser().parseFromString(await response.text(),'text/html'),notice=doc.querySelector('.notice--error .notice-content p, [data-operation-error]');
   showStatus(notice?notice.textContent:response.status===403?'Acceso no autorizado. Verifica tu sesión.':response.status===429?'Demasiadas solicitudes. Intenta más tarde.':response.status===409?'Conflicto de datos: revisa los códigos existentes.':response.status===400?'Datos o archivos inválidos. Revisa el formulario.':'No fue posible guardar. Intenta nuevamente.',true);
  }catch{showStatus('No se pudo confirmar el resultado. Revisa el módulo antes de reintentar.',true);}
  finally{busy=false;if(submit)submit.disabled=false;}
 });
}

// Delegate initial-variant controls so they work in dynamically imported modals and full-page forms.
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-add-initial],[data-remove-initial]');if(!button)return;
 const group=button.closest('[data-initial-variants]');if(!group)return;
 const rows=group.querySelector('[data-initial-rows]'),add=group.querySelector('[data-add-initial]');
 if(button.hasAttribute('data-remove-initial')){
  const row=button.closest('[data-variant-row]');
  if(row.dataset.index==='0'){for(const input of row.querySelectorAll('input'))input.value='';}
  else row.remove();
  add.disabled=false;return;
 }
 const used=new Set([...rows.querySelectorAll('[data-variant-row]')].map(row=>Number(row.dataset.index)));
 const index=Array.from({length:10},(_,i)=>i).find(i=>!used.has(i));
 if(index===undefined){add.disabled=true;return;}
 const row=rows.querySelector('[data-variant-row]').cloneNode(true);row.dataset.index=String(index);
 row.querySelector('legend').textContent='Variante '+(index+1);
 for(const input of row.querySelectorAll('[data-variant-field]')){const field=input.dataset.variantField;input.id='initial-'+index+'-'+field;input.name='initialVariant'+index+'_'+field;input.value='';}
 for(const label of row.querySelectorAll('[data-variant-label]'))label.htmlFor='initial-'+index+'-'+label.dataset.variantLabel;
 for(const input of row.querySelectorAll('[data-stock-field]')){input.id=input.name='initialStock'+index+'_'+input.dataset.stockField;input.value='';}
 for(const label of row.querySelectorAll('[data-stock-label]'))label.htmlFor='initialStock'+index+'_'+label.dataset.stockLabel;
 for(const d of row.querySelectorAll('details'))d.open=false;
 const remove=row.querySelector('[data-remove-initial]');const removeLabel=remove.querySelector('[data-action-label]');if(removeLabel)removeLabel.textContent='Quitar variante';else remove.textContent='Quitar variante';
 rows.append(row);add.disabled=used.size+1>=10;row.querySelector('input').focus();
});

// Filtrar variantes disponibles por el modelo escogido, sin alterar validación del servidor.
function initStockSelectors(scope){
for(const product of scope.querySelectorAll('[data-stock-product]')){
 const form=product.closest('form'),variant=form&&form.querySelector('[data-stock-variant]');if(!variant)continue;
 const update=()=>{for(const option of variant.options){if(!option.value)continue;const matches=option.dataset.productCode===product.value;option.hidden=!matches;option.disabled=!matches;}if(variant.selectedOptions[0]?.disabled)variant.value='';};
 product.addEventListener('change',update);update();
}
}
initStockSelectors(document);

// Miniaturas delegadas: también funcionan en el detalle dentro del modal.
document.addEventListener('click',event=>{
 const button=event.target.closest('button[data-gallery-src]');if(!button)return;
 const group=button.closest('[data-product-gallery]'),preview=group&&group.querySelector('[data-gallery-preview]');if(!preview)return;
 const url=new URL(button.dataset.gallerySrc,location.href);if(url.origin!==location.origin||!/^\/img\/up\/[a-zA-Z0-9_-]+\.(png|jpe?g)$/i.test(url.pathname))return;
 preview.src=url.href;preview.alt=button.dataset.galleryAlt;
 for(const item of group.querySelectorAll('[data-gallery-src]'))item.setAttribute('aria-pressed',String(item===button));
});

// Shared filters: progressive enhancement, cancel restores the applied selections.
const filterDialog=document.getElementById('filter-dialog');
if(filterDialog&&typeof filterDialog.showModal==='function'){
 const filterForm=filterDialog.closest('form'),filterOpen=filterForm.querySelector('[data-filter-open]');
 const fields=[...filterDialog.querySelectorAll('select,input:not([type=hidden])')];
 let saved=[],applying=false;
 filterDialog.removeAttribute('open');filterForm.classList.add('filters-enhanced');
 filterOpen.addEventListener('click',()=>{saved=fields.map(x=>x.value);applying=false;filterDialog.showModal();fields[0]?.focus();});
 for(const button of filterDialog.querySelectorAll('[data-filter-close]'))button.addEventListener('click',()=>filterDialog.close());
 filterDialog.addEventListener('close',()=>{if(!applying)fields.forEach((field,i)=>{field.value=saved[i];});filterOpen.focus();});
 filterForm.addEventListener('submit',()=>{applying=true;});
}

// Compact action menus: keep the panel anchored during scroll, including browser focus scrolling.
function closeActionMenus(except){for(const d of document.querySelectorAll('.action-menu[open]'))if(d!==except)d.open=false;}
function positionActionMenu(d){
 if(!d.open)return;
 const summary=d.querySelector('summary'),panel=d.querySelector('.action-menu-panel');
 const rect=summary.getBoundingClientRect();
 panel.style.left=Math.max(8,Math.min(rect.right-panel.offsetWidth,window.innerWidth-panel.offsetWidth-8))+'px';
 const below=Math.max(0,window.innerHeight-rect.bottom-14),above=Math.max(0,rect.top-14);
 const openAbove=panel.scrollHeight+2>below&&above>below;
 panel.style.maxHeight=Math.max(40,openAbove?above:below)+'px';
 panel.style.overflowY='auto';
 panel.style.top=(openAbove?Math.max(8,rect.top-6-panel.offsetHeight):rect.bottom+6)+'px';
}
for(const d of document.querySelectorAll('.action-menu')){
 d.addEventListener('toggle',()=>{if(!d.open)return;closeActionMenus(d);positionActionMenu(d);});
}
document.addEventListener('click',e=>{const d=e.target.closest('.action-menu');if(!d)closeActionMenus();else if(e.target.closest('a[data-catalog-modal]'))d.open=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const d=document.querySelector('.action-menu[open]');if(d&&!document.querySelector('dialog[open]:modal')){d.open=false;d.querySelector('summary').focus();}}});
function repositionActionMenus(){for(const d of document.querySelectorAll('.action-menu[open]'))positionActionMenu(d);}
window.addEventListener('resize',repositionActionMenus);
document.addEventListener('scroll',repositionActionMenus,true);
// Remember explicit view selection on subsequent navigation from the sidebar.
for(const a of document.querySelectorAll('[data-view-pref]'))a.addEventListener('click',()=>{const [module,view]=a.dataset.viewPref.split(':');try{localStorage.setItem('wesports-view-'+module,view);}catch{}});
for(const a of document.querySelectorAll('.sidebar a.nav-item')){const u=new URL(a.href,location.href),module=u.pathname.slice(1);if(!['catalogo','inventario'].includes(module))continue;try{const view=localStorage.getItem('wesports-view-'+module);if(['cards','table'].includes(view))u.searchParams.set('vista',view);a.href=u.href;}catch{}}

document.addEventListener('input',event=>{
 const field=event.target;
 if(!field.matches('input[name="cantidad"],input[data-original-reserved]'))return;
 const form=field.form, reserved=form?.elements.reservedQty;
 if(!reserved)return;
 const physical=form.elements.cantidad.valueAsNumber, next=reserved.valueAsNumber;
 const before=Number(reserved.dataset.originalReserved);
 form.elements.reason.required=next!==before;
 const output=form.querySelector('.reserve-preview');
 output.textContent=Number.isSafeInteger(physical)&&Number.isSafeInteger(next)&&next>=Number(reserved.min||0)&&physical>=next
  ? 'Reservadas: '+before+' → '+next+' · Disponibles al guardar: '+(physical-next)
  : 'Revisa los saldos: la reserva debe cubrir las unidades de pedidos y no superar las existencias físicas.';
});

// RC6: mejora progresiva. Los details nativos funcionan incluso sin JS.
const orderAdd=document.getElementById('add-product');
if(orderAdd){
 const toggle=orderAdd.querySelector('summary'),search=orderAdd.querySelector('#order-search');
 toggle?.addEventListener('click',()=>requestAnimationFrame(()=>{if(orderAdd.open)search?.focus();}));
}
const orderStateForm=document.querySelector('[data-order-state-form]');
if(orderStateForm){
 const select=orderStateForm.querySelector('#next-state'),panel=orderStateForm.querySelector('[data-order-cancel-confirm]'),check=panel?.querySelector('input[type=checkbox]');
 const sync=()=>{if(!panel||!check)return;const cancel=select.value==='cancelled';panel.hidden=!cancel;check.disabled=!cancel;check.required=cancel;if(!cancel)check.checked=false;};
 select.addEventListener('change',sync);sync();
 const modal=document.getElementById('order-state-dialog'),trigger=document.getElementById('order-state-open');
 if(modal&&trigger&&typeof modal.showModal==='function'){
  trigger.addEventListener('click',()=>{if(modal.open)return;orderStateForm.reset();sync();modal.showModal();select.focus();});
  for(const button of modal.querySelectorAll('[data-order-state-close]'))button.addEventListener('click',()=>modal.close());
  modal.addEventListener('close',()=>{orderStateForm.reset();sync();if(trigger.isConnected)trigger.focus({preventScroll:true});});
 }
}

// El lector HID emula teclado; evitar dos envíos del mismo formulario durante una navegación.
for(const form of document.querySelectorAll('form[data-pos-scan]')){
 let submitting=false;
 form.addEventListener('submit',event=>{if(submitting){event.preventDefault();return;}submitting=true;});
 window.addEventListener('pageshow',()=>{submitting=false;});
}

// Vista previa en centavos; el servidor siempre vuelve a calcular.
for(const form of document.querySelectorAll('form[data-pos-payment]')){
 const preview=form.querySelector('#pos-payment-preview'),gross=BigInt(form.dataset.total),lines=JSON.parse(form.dataset.lines);
 const discountField=form.elements.namedItem('discountPercent'),reasonField=form.elements.namedItem('discountReason');
 const discountPreview=form.querySelector('#pos-discount-preview'),netPreview=form.querySelector('#pos-net-total');
 const read=name=>{const v=form.elements.namedItem(name)?.value;if(!v)return 0n;if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(v))return null;const [w,d='']=v.split('.');return BigInt(w)*100n+BigInt(d.padEnd(2,'0'));};
 const fmt=n=>'$'+(n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0')+' MXN';
 const update=()=>{
  const raw=discountField?.value||'0';
  if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(raw)){preview.textContent='Descuento inválido.';discountPreview.textContent='—';netPreview.textContent='—';return;}
  const [w,d='']=raw.split('.'),bps=BigInt(w)*100n+BigInt(d.padEnd(2,'0'));
  if(bps>10000n){preview.textContent='Descuento superior al 100%.';discountPreview.textContent='—';netPreview.textContent='—';return;}
  const due=lines.reduce((sum,[price,qty,automatic=0,advancedTotal=null])=>sum+(!bps&&advancedTotal!==null?BigInt(advancedTotal):(BigInt(price)*(10000n-(bps||BigInt(automatic)))+5000n)/10000n*BigInt(qty)),0n);
  discountPreview.textContent=fmt(gross-due);netPreview.textContent=fmt(due);
  if(reasonField)reasonField.required=bps>0n;
  const cash=read('cash'),card=read('card'),transfer=read('transfer'),credit=read('credit');
  if([cash,card,transfer,credit].some(v=>v===null)){preview.textContent='Importe inválido.';return;}
  if(credit>0n&&!form.elements.namedItem('customerId')?.value){preview.textContent='Selecciona un cliente para el crédito.';return;}
  if(card+transfer+credit>due){preview.textContent='Tarjeta, transferencia y crédito exceden el total.';return;}
  const paid=cash+card+transfer+credit;
  preview.textContent=paid<due?'Faltan '+fmt(due-paid):'Cambio: '+fmt(paid-due);
  form.dataset.confirm='¿Confirmar venta por '+fmt(due)+' (descuento '+fmt(gross-due)+', crédito '+fmt(credit)+')? '+preview.textContent+'. Se descontará el inventario disponible.';
 };
 form.addEventListener('input',update);update();
}


// RC4.3: sólo demostración; el servidor conserva el control de esquema y parámetros.
for(const form of document.querySelectorAll('form[data-quantity-promotion]')){
 const kind=form.querySelector('#promo-kind'),group=form.querySelector('#promo-group'),pay=form.querySelector('#promo-pay'),percent=form.querySelector('#promo-percent');
 const save=form.querySelector('[data-promo-save]'),result=form.querySelector('#promo-preview-result');
 const price=form.querySelector('#promo-preview-price'),qty=form.querySelector('#promo-preview-qty');
 const integer=(v,min,max)=>/^\d+$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max?BigInt(v):null;
 const decimal=(v,max)=>{if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(v))return null;const [w,d='']=v.split('.');const n=BigInt(w)*100n+BigInt(d.padEnd(2,'0'));return n<=max?n:null;};
 const fmt=n=>'$'+(n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0')+' MXN';
 const field=(input,visible)=>{input.closest('.field').hidden=!visible;input.disabled=!visible;input.required=visible;};
 const refresh=()=>{
  const k=kind.value,advanced=k!=='percent';
  field(group,advanced);field(pay,k==='bundle');field(percent,k!=='bundle');
  group.closest('.field').querySelector('label').textContent=k==='volume'?'Cantidad mínima':k==='nth'?'Cada cuántas unidades':'Unidades que se llevan';
  save.disabled=form.dataset.ready!=='1'||(advanced&&form.dataset.advanced!=='1');
  const p=decimal(price.value,999999999n),q=integer(qty.value,1,1000000),g=advanced?integer(group.value,2,1000):null;
  const m=k==='bundle'?integer(pay.value,1,999):null,b=k==='bundle'?10000n:decimal(percent.value,10000n);
  if(p===null||q===null||(advanced&&g===null)||(k==='bundle'&&(m===null||m>=g))||b===null||b<1n){result.textContent='Revisa las cantidades y el porcentaje del ejemplo.';return;}
  const discounted=k==='bundle'?(q/g)*(g-m):k==='nth'?q/g:k==='volume'?(q>=g?q:0n):q;
  const net=(p*(10000n-b)+5000n)/10000n;
  const gross=p*q,total=p*(q-discounted)+net*discounted;
  result.textContent='Subtotal: '+fmt(gross)+' · Unidades con descuento: '+discounted.toString()+' · Ahorro: '+fmt(gross-total)+' · Total: '+fmt(total)+(advanced&&form.dataset.advanced!=='1'?' · Sólo simulación.':'');
 };
 form.addEventListener('input',refresh);form.addEventListener('change',refresh);
 form.addEventListener('submit',event=>{if(save.disabled)event.preventDefault();},true);
 refresh();
}

// Impresión nativa del comprobante autorizado, sin dependencias ni servicios externos.
for(const button of document.querySelectorAll('[data-pos-print]'))button.addEventListener('click',()=>window.print());

// Accesos de la terminal. Nunca envían formularios ni recalculan importes.
const saleNavigation = document.querySelector('.pos-dock');
if (saleNavigation) {
 const net = document.getElementById('pos-net-total');
 const mirror = saleNavigation.querySelector('[data-amount-mirror]');
 if (net && mirror) {
  const syncAmount = () => { mirror.textContent = net.textContent; };
  saleNavigation.querySelector('[data-amount-label]').textContent = 'A pagar';
  syncAmount();
  new MutationObserver(syncAmount).observe(net,{childList:true,subtree:true,characterData:true});
 }
 function focusSaleTarget(id) {
  const target = document.getElementById(id);
  if (!target || target.disabled) return false;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:id==='pos-cart'?'start':'center',behavior:'instant'});
  return true;
 }
 saleNavigation.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && !event.ctrlKey && !event.metaKey && focusSaleTarget(link.hash.slice(1))) event.preventDefault();
 });
 document.addEventListener('keydown',event=>{
  if(event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || document.querySelector('dialog[open],.sidebar.is-open')) return;
  const id = {F2:'pos-scan', F4:'pos-search', F8:'pos-pay-cash'}[event.key];
  if(id && focusSaleTarget(id))event.preventDefault();
 });
}

// El catálogo sigue siendo identificable aunque falte la foto local.
for (const photo of document.querySelectorAll('.product-card img.product-image, .catalog-table-product img.product-image')) {
 const unavailable = () => {
  const label = document.createElement('span');
  label.className = 'product-image photo-unavailable';
  label.textContent = 'Sin foto';
  photo.replaceWith(label);
 };
 if (photo.complete && !photo.naturalWidth) unavailable();
 else photo.addEventListener('error', unavailable, {once:true});
}
