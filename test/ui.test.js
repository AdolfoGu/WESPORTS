const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ejs=require('ejs');
const {money,decimal}=require('../src/validators/money');
const dir=path.resolve(__dirname,'../src/views');
const id='0123456789abcdef01234567',csrfToken='a'.repeat(64);
const user={id,_id:id,name:'Prueba <script>alert(1)</script>',puesto:'Prueba',email:'ui@example.test',role:'admin'};
const image={_id:id,title:'UI-01',description:'Modelo de prueba',path:'/img/up/test.png',filename:'test.png'};
const stock={_id:id,codigo:'UI-01',descripcion:'Prueba',cantidad:5,stockRevision:2};
const product={_id:id,Nombre:'Prueba',Cliente:'Cliente',Pedido:'123',Fecha:'2026-12-09'};
const item={_id:id,modelo:'UI-01',descripcion:'Prueba',talla:'MD',cantidad:2,bitacora:id};
const sale={_id:id,Modelo:'UI-01',CantidadV:2,Fecha:'9/12/2026',status:'confirmed',inventoryId:id};
const views=['agregarinventario','bitacora','catalogo','dashboard','edit','editarcatalogo','editarinventario','editarusuario','editplayera','image','index','inventario','profile','signup','upimg','venta','verbitacora','verventas','movimientos'];
async function render(name,extra={}){
 return ejs.renderFile(path.join(dir,name+'.ejs'),{user,csrfToken,signinMessage:[],signupMessage:[],can:()=>true,images:[image],image,inventario:['inventario'].includes(name)?[stock]:stock,products:[product],product,tshirt:name==='editplayera'?item:[item],idproducts:id,verventas:[sale],requestId:id,money,decimal,movements:[],...extra});
}
test('19 vistas con layout común, formularios POST con CSRF y sin scripts inline o externos',async()=>{
 for(const name of views){
  const html=await render(name,['index','signup'].includes(name)?{user:null}:{});
  assert.match(html,/<html lang="es-MX">/);assert.match(html,/<main id="main"/);assert.match(html,/\/css\/wesports\.css/);
  assert.doesNotMatch(html,/<script(?![^>]*src="\/js\/wesports\.js")[^>]*>|on(?:click|submit|invalid)\s*=/i);
  assert.doesNotMatch(html,/<(?:link|script)[^>]+(?:https?:)?\/\//i);
  assert.doesNotMatch(html,/<script>alert\(1\)<\/script>/);
  for(const m of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)){
   if(/method="get"/i.test(m[1])){assert.ok(['catalogo','inventario','dashboard','verventas'].includes(name));assert.match(m[1],new RegExp('action="/'+name+'"'));assert.doesNotMatch(m[2],/name="_csrf"/);continue;}
   assert.match(m[1],/method="post"/i);assert.match(m[2],/name="_csrf" value="[a-f0-9]{64}"/);
   assert.equal((m[2].match(/name="_csrf"/g)||[]).length,1);
   const fields=[...m[2].matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"/gi)].map(x=>x[1]);
   assert.equal(fields.length,new Set(fields).size,name+' campos duplicados');
  }
 }
});
test('acciones de escritura se ocultan en consulta; datos y avisos se escapan',async()=>{
 const can=()=>false;
 const catalog=await render('catalogo',{can}),inv=await render('inventario',{can}),orders=await render('dashboard',{can}),sales=await render('verventas',{can});
 assert.doesNotMatch(catalog,/href="\/upimg"|\/editarcatalogo\/|action="\/image\/[^"]+\/delete"/);
 assert.doesNotMatch(inv,/\/agregarinventario|\/editarinventario\/|\/registrarventas\/|href="\/venta\/|\/eliminarinventario\//);
 assert.doesNotMatch(orders,/action="\/add"|href="\/edit\/|href="\/bitacora\/|action="\/delete\//);
 assert.doesNotMatch(sales,/action="\/eliminarventa\//);
 const notice=await render('profile',{signupMessage:['<script>alert(1)</script>']});
 assert.match(notice,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);assert.doesNotMatch(notice,/<script>alert\(1\)<\/script>/);
});
test('inventario sin foto, estados vacíos y ventas históricas/canceladas',async()=>{
 const html=await render('inventario',{images:[],inventario:[{...stock,cantidad:0}]});
 assert.match(html,/Sin imagen/);assert.match(html,/Agotado/);assert.doesNotMatch(html,/href="\/venta\//);
 assert.match(await render('inventario',{inventario:[]}),/No hay inventario registrado/);
 assert.match(await render('catalogo',{images:[]}),/Aún no hay modelos/);
 assert.match(await render('dashboard',{products:[]}),/No hay pedidos registrados/);
 assert.match(await render('verventas',{verventas:[]}),/No hay ventas registradas/);
 for(const status of ['legacy','cancelled']){
  const h=await render('verventas',{verventas:[{...sale,status}]});
  assert.doesNotMatch(h,/action="\/eliminarventa\//);
 }
 const edit=await render('editarinventario');
 assert.match(edit,/name="stockRevision" value="2"/);
 assert.match(await render('venta'),/name="requestId" value="[a-f0-9]{24}"/);
});

test('Resumen comercial: filtros GET, datos escapados, acciones por rol y estados vacíos',async()=>{
 const {chart,fmt}=require('../src/services/dashboard');
 const series=[{day:'2026-12-09',units:'4',confirmed:'1',cancelled:'0'}];
 const report={days:7,from:'2026-12-03',to:'2026-12-09',sales:{confirmed:'1',cancelled:'0',units:'4',cancelledUnits:'0',legacy:'0'},orders:{total:'1',withItems:'0',withoutItems:'1',allTime:'1'},inventory:{models:'1',units:'2',empty:'0',low:'1'},series,chart:chart(series),ranking:[{model:'<script>alert(1)</script>',units:'4',operations:'1'}],alerts:[{id,code:'UI-01',units:'2'}],recentOrders:[{id,number:'1',customer:'Cliente',day:'2026-12-09',hasItems:false}]};
 const html=await render('resumen',{report,fmt,can:()=>false});
 assert.match(html,/method="get" action="\/resumen"/);assert.match(html,/id="sold-units">4</);
 assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>alert\(1\)<\/script>/);
 assert.match(html,/role="img"/);assert.match(html,/Ver datos diarios/);assert.doesNotMatch(html,/href="\/editarinventario\//);
 const editable=await render('resumen',{report,fmt});assert.match(editable,/href="\/editarinventario\//);
 const empty=await render('resumen',{report:{...report,chart:chart([{...series[0],units:'0'}]),ranking:[],alerts:[],recentOrders:[]},fmt});
 assert.match(empty,/No hay unidades vendidas confirmadas/);assert.match(empty,/No hay pedidos con fecha reconocida/);
});

test('finanzas y movimientos respetan permisos y distinguen cero de ausencia',async()=>{
 const priced={...stock,minStock:7,priceCents:12550,costCents:7000};
 const html=await render('inventario',{inventario:[priced],can:()=>false});
 assert.match(html,/Stock bajo/);assert.match(html,/\$125\.50 MXN/);assert.doesNotMatch(html,/Costo estimado|\/movimientos/);
 const edit=await render('editarinventario',{inventario:priced});assert.match(edit,/name="price"[^>]*value="125.50"/);assert.match(edit,/name="cost"[^>]*value="70.00"/);
 const ticket=await render('venta',{inventario:priced});assert.match(ticket,/name="stockRevision" value="2"/);assert.doesNotMatch(ticket,/\$70\.00/);
 const history=await render('verventas',{verventas:[{...sale,priceCents:12550},{...sale,priceCents:null}]});assert.match(history,/\$251\.00 MXN/);assert.match(history,/Sin registrar/);
 const movement=await render('movimientos',{movements:[{codigo:'A',kind:'adjustment',before_qty:2,after_qty:5,reason:'<script>alert(1)</script>',occurred_at:new Date()}]});
 assert.match(movement,/\+3/);assert.match(movement,/&lt;script&gt;/);assert.doesNotMatch(movement,/<script>alert\(1\)<\/script>/);
});

test('Confirmación local, avisos tipados y protección visible del catálogo',async()=>{
 const html=await render('catalogo',{images:[{...image,hasInventory:true}],successMessage:['Guardado']});
 assert.match(html,/id="confirm-dialog"/);assert.match(html,/notice--success/);assert.match(html,/data-dismiss-notice/);
 assert.match(html,/Vinculado al inventario/);assert.doesNotMatch(html,/action="\/image\/[^"]+\/delete"/);
 const edit=await render('editarcatalogo',{image:{...image,hasInventory:true}});assert.match(edit,/readonly aria-describedby="linked-code"/);
 const error=await render('catalogo',{operationError:'<script>alert(1)</script>'});assert.match(error,/notice--error/);assert.doesNotMatch(error,/<script>alert\(1\)<\/script>/);
});

test('Catálogo muestra y escapa metadatos de producto, conserva código histórico',async()=>{
 const classified={...image,productName:'Playera <script>alert(1)</script>',category:'Ropa',brand:'Marca'};
 const html=await render('catalogo',{images:[classified]});assert.match(html,/Código: UI-01/);assert.match(html,/Ropa/);assert.match(html,/Marca/);assert.doesNotMatch(html,/<script>alert\(1\)<\/script>/);
 const form=await render('editarcatalogo',{image:classified,categories:[{name:'Ropa'}],brands:[{name:'Marca'}]});assert.match(form,/value="Ropa" selected/);
});

test('Catálogo ofrece diálogos y carga masiva sólo a escritura',async()=>{
 const html=await render('catalogo');assert.match(html,/data-catalog-modal/);assert.match(html,/id="catalog-dialog"/);assert.match(html,/href="\/catalogo\/plantilla"/);
 const readonly=await render('catalogo',{can:()=>false});assert.doesNotMatch(readonly,/href="\/catalogo\/(?:carga|plantilla)"/);
 const form=await render('catalog-import');assert.match(form,/name="template"/);assert.match(form,/name="images"/);assert.match(form,/name="_csrf"/);
});

test('Clasificaciones: permisos, selección y protección visible',async()=>{
 const html=await render('classifications',{categories:[{name:'Ropa',used:2}],brands:[{name:'Libre',used:0}]});
 assert.match(html,/eliminación bloqueada/);assert.match(html,/Confirmo eliminar Libre/);assert.doesNotMatch(html,/Confirmo eliminar Ropa/);
 assert.doesNotMatch(await render('catalogo',{can:()=>false}),/href="\/catalogo\/clasificaciones"/);
});

test('Variantes visibles en detalle y protegidas en catálogo',async()=>{
 const v={id:'222222222222222222222222',sku:'SKU-01',size:'M',color:'Verde',barcode:'001234567890'};
 const html=await render('variants',{image:{...image,id:image._id},variants:[v]});assert.match(html,/name="variantId"/);assert.match(html,/001234567890/);assert.match(html,/Registra existencias por variante/);
 const catalog=await render('catalogo',{images:[{...image,variantCount:1}]});assert.match(catalog,/Variantes \(1\)/);assert.match(catalog,/Tiene variantes asociadas/);assert.doesNotMatch(catalog,/action="\/image\/[^"]+\/delete"/);
 const detail=await render('image',{image,variants:[v]});assert.match(detail,/SKU-01/);
 assert.doesNotMatch(await render('catalogo',{can:()=>false}),/href="\/catalogo\/variantes\//);
});

test('Alta de modelo incluye variantes opcionales y acceso en edición',async()=>{
 const html=await render('upimg');assert.match(html,/Variantes del producto \(opcional\)/);assert.match(html,/name="initialVariant0_sku"/);assert.match(html,/data-add-initial/);assert.match(await render('editarcatalogo'),/Administrar variantes/);
});

test('Formularios de clasificaciones y variantes no ocultan atributos DOM del formulario',async()=>{
 const classes=await render('classifications',{categories:[],brands:[]});assert.doesNotMatch(classes,/name="action"/);assert.match(classes,/name="operation" value="create"/);
 const variant=await render('variants',{image:{...image,id:image._id},variants:[]});assert.doesNotMatch(variant,/name="action"/);assert.match(variant,/name="operation" value="create"/);
});

test('Inventario distingue SKU de modelo y protege atributos vinculados',async()=>{
 const v={...stock,codigo:'SKU-M',variantId:id,productCode:image.title,variantSize:'M',variantColor:'Verde',variantBarcode:'001234567890'};
 const h=await render('inventario',{inventario:[v]});assert.match(h,/SKU-M/);assert.match(h,/SKU · UI-01/);assert.match(h,/Verde/);
 assert.match(await render('editarinventario',{inventario:v}),/name="codigo" value="SKU-M" readonly/);
 const add=await render('agregarinventario',{variantOptions:[{id,sku:'SKU-M',productCode:'UI-01',size:'M',color:'Verde'}]});assert.match(add,/data-product-code="UI-01"/);assert.match(add,/value="transfer"/);
 const details=await render('variants',{image,variants:[{id,sku:'SKU-M',hasInventory:true}]});assert.match(details,/edición y eliminación bloqueadas/);assert.doesNotMatch(details,/Eliminar variante/);
 const ticket=await render('venta',{inventario:v});assert.match(ticket,/Modelo: UI-01/);assert.match(ticket,/M \/ Verde/);
});

test('Inventario abre alta y movimientos en diálogo sólo con permiso de escritura',async()=>{
 const html=await render('inventario');assert.match(html,/href="\/movimientos" data-inventory-modal/);assert.match(html,/href="\/agregarinventario" data-inventory-modal/);assert.match(html,/id="inventory-dialog"/);
 const readonly=await render('inventario',{can:()=>false});assert.doesNotMatch(readonly,/data-inventory-modal|id="inventory-dialog"/);
 const history=await render('movimientos');assert.match(history,/data-modal-panel/);assert.match(history,/Regresar al inventario/);
 const invalid=await render('agregarinventario',{operationError:'Saldo insuficiente <script>alert(1)</script>'});assert.match(invalid,/notice--error/);assert.doesNotMatch(invalid,/<script>alert\(1\)<\/script>/);
});

test('Galería: miniaturas, permisos, imagen principal y protección de baja',async()=>{
 const photo={id:'222222222222222222222222',path:'/img/up/extra.png'};
 const detail=await render('image',{image,gallery:[photo],can:()=>false});assert.match(detail,/data-gallery-preview/);assert.match(detail,/aria-label="Ver imagen 2"/);assert.doesNotMatch(detail,/Administrar imágenes/);
 const gallery=await render('gallery',{image,gallery:[photo]});assert.match(gallery,/Imagen principal/);assert.match(gallery,/Establecer como principal/);assert.match(gallery,/name="confirm"/);
 const list=await render('catalogo',{images:[{...image,galleryCount:1}]});assert.match(list,/Imágenes \(2\)/);assert.match(list,/Tiene imágenes adicionales/);
 assert.doesNotMatch(await render('catalogo',{can:()=>false}),/href="\/catalogo\/galeria\//);
});

test('Notificaciones modales globales y acciones compactas conservan fallback y permisos',async()=>{
 const html=await render('catalogo',{successMessage:['Guardado'],operationError:'Error <script>alert(1)</script>'});assert.match(html,/id="notification-dialog"/);assert.match(html,/data-notification-source="success"/);assert.match(html,/data-notification-source="error"/);assert.match(html,/card-actions catalog-card-actions/);assert.match(html,/action-icon/);assert.doesNotMatch(html,/<script>alert\(1\)<\/script>/);
 const inv=await render('inventario');assert.match(inv,/card-actions inventory-card-actions/);assert.match(inv,/href="\/editarinventario\/[a-f0-9]{24}" data-inventory-modal/);
 assert.doesNotMatch(await render('inventario',{can:()=>false}),/href="\/editarinventario\//);
 const login=await render('index',{user:null,signinMessage:['Credenciales incorrectas']});assert.match(login,/data-notification-source="error"/);assert.match(login,/id="notification-dialog"/);
});

test('Estado de productos: archivo reversible, filtros y acciones protegidas',async()=>{
 const archived={...image,archivedAt:new Date()};
 const html=await render('catalogo',{images:[archived],catalogState:'archived'});
 assert.match(html,/Archivados/);assert.match(html,/name="operation" value="restore"/);assert.match(html,/Reactivar/);assert.doesNotMatch(html,/href="\/editarcatalogo\/|action="\/image\/[^"]+\/delete"/);
 assert.doesNotMatch(await render('catalogo',{images:[archived],can:()=>false}),/action="\/catalogo\/estado\//);
 assert.match(await render('catalogo'),/name="operation" value="archive"/);
 const inventory=await render('inventario',{images:[archived]});assert.match(inventory,/Producto archivado/);assert.doesNotMatch(inventory,/href="\/venta\//);
 assert.doesNotMatch(await render('image',{image:archived}),/Administrar variantes|Administrar imágenes|Editar modelo/);
});

test('Catálogo RC6 conserva filtros, paginación y acciones en tabla',async()=>{
 const {catalogQuery,catalogHref}=require('../src/validators/catalog-query');
 const filters=catalogQuery({estado:'all',q:'UI <script>',categoria:'Ropa',marca:'Marca',vista:'table',limite:'24',pagina:'2'});
 const extra={filters,catalogHref,catalogState:'all',pagination:{total:75,page:2,pages:4,size:24},categories:[{name:'Ropa'}],brands:[{name:'Marca'}],images:[{...image,category:'Ropa',brand:'Marca',hasInventory:true}]};
 const html=await render('catalogo',extra);assert.match(html,/class="catalog-table"/);assert.match(html,/Página 2 de 4/);assert.match(html,/UI &lt;script&gt;/);assert.match(html,/vista=table/);assert.match(html,/pagina=3/);assert.match(html,/categoria=Ropa/);assert.match(html,/data-catalog-modal/);assert.match(html,/Vinculado al inventario/);assert.doesNotMatch(html,/action="\/image\/[^"]+\/delete"/);
 assert.doesNotMatch(await render('catalogo',{...extra,can:()=>false}),/\/editarcatalogo\/|action="\/catalogo\/estado\//);
 assert.match(await render('catalogo',{...extra,images:[],pagination:{total:0,page:1,pages:1,size:24}}),/No hay coincidencias/);
});

test('Filtros modales compartidos, métricas globales y paginación',async()=>{
 const {inventoryQuery,inventoryHref}=require('../src/validators/inventory-query');
 const filters=inventoryQuery({stock:'low',categoria:'Ropa',marca:'Marca',pagina:'2'});
 const html=await render('inventario',{filters,inventoryHref,pagination:{total:28,page:2,pages:3,size:12},metrics:{total:90,empty:7,low:30},categories:[{name:'Ropa'}],brands:[{name:'Marca'}]});
 assert.match(html,/id="filter-dialog"/);assert.match(html,/data-filter-open/);assert.match(html,/Filtros de inventario/);assert.match(html,/Página 2 de 3/);assert.match(html,/stock=low/);assert.match(html,/pagina=3/);assert.match(html,/Registros de inventario<\/span><strong>90/);
 assert.match(html,/name="stock"/);assert.match(html,/name="estado"/);assert.match(html,/data-inventory-modal/);
 const catalog=await render('catalogo');assert.match(catalog,/id="filter-dialog"/);assert.match(catalog,/Filtros de productos/);
});

test('Productos e inventario: acciones compactas, navegación por producto, permisos e inventario inicial',async()=>{
 const html=await render('catalogo');assert.match(html,/<h1>Productos<\/h1>/);assert.match(html,/aria-label="Más acciones"/);assert.match(html,/href="\/inventario\?producto=UI-01"/);assert.match(html,/aria-label="Ver detalle"/);
 const table=await render('inventario');assert.match(table,/class="inventory-table"/);assert.match(table,/scope="col">Físicas/);assert.match(table,/scope="col">Costo/);
 const readonly=await render('inventario',{can:()=>false,inventario:[{...stock,costCents:99999}]});assert.doesNotMatch(readonly,/scope="col">Costo|scope="col">Acciones|999\.99/);
 assert.match(await render('agregarinventario',{selectedProduct:'UI-01'}),/value="UI-01" selected/);
 const add=await render('upimg');assert.match(add,/name="initialBase_qty"/);assert.match(add,/name="initialStock0_qty"/);
 assert.doesNotMatch(await render('upimg',{can:()=>false}),/name="initialBase_qty"|name="initialStock0_qty"/);
});

test('Reservas: saldos separados y venta limitada a disponibilidad',async()=>{
 const full={...stock,cantidad:5,reservedQty:5,availableQty:0};
 const html=await render('inventario',{inventario:[full]});assert.match(html,/Reservadas/);assert.match(html,/Disponibles/);assert.match(html,/Sin disponibilidad/);assert.doesNotMatch(html,/href="\/venta\//);
 assert.match(await render('editarinventario',{inventario:full}),/name="reservedQty"[^>]*value="5"/);
 const ticket=await render('venta',{inventario:{...stock,cantidad:5,reservedQty:3,availableQty:2}});assert.match(ticket,/name="cantidadv"[^>]*max="2"/);
});

test('Indicadores de inventario con iconos locales accesibles',async()=>{
 const html=await render('inventario');assert.equal((html.match(/class="metric-icon"/g)||[]).length,6);
 assert.match(html,/class="metric inventory-metric metric-available"/);
 assert.match(html,/aria-hidden="true" focusable="false"/);
 assert.match(html,/Agregar inventario/);assert.match(html,/Historial físico/);
});

test('Kardex individual: saldos, tipos, paginación, escape y permiso',async()=>{
 const {kardexQuery,kardexHref}=require('../src/validators/kardex-query');
 const filters=kardexQuery({registro:id,tipo:'reservation',pagina:'2'});
 const report={stock:{codigo:'SKU-1',descripcion:'Modelo',cantidad:10,reservedQty:3,availableQty:7},total:40,page:2,pages:2,events:[{codigo:'SKU-1',kind:'reserve',source:'reservation',before_qty:0,after_qty:3,occurred_at:new Date(),actor:'<script>bad</script>',reason:'Apartado'}]};
 const html=await render('kardex',{report,filters,kardexHref});assert.match(html,/Kardex de inventario/);assert.match(html,/Reservadas/);assert.match(html,/&lt;script&gt;bad&lt;\/script&gt;/);assert.match(html,/Página 2 de 2/);assert.match(html,/tipo=reservation/);
 assert.match(await render('inventario'),/aria-label="Consultar Kardex"/);assert.doesNotMatch(await render('inventario',{can:()=>false}),/aria-label="Consultar Kardex"/);
});

test('La versión del producto procede de package.json y se presenta en el pie',async()=>{const appVersion=require('../package.json').version;assert.ok((await render('profile',{appVersion})).includes('WeSports · v'+appVersion));});

test('Productos e Inventario agrupan búsqueda, filtros, vista y contexto en una sola barra',async()=>{
 for(const page of ['catalogo','inventario']){const html=await render(page);const toolbar=html.match(/<section class="panel catalog-filter-panel listing-controls"[\s\S]*?<\/section>/)?.[0];assert.ok(toolbar,page);assert.match(toolbar,/class="listing-toolbar-row"/);assert.match(toolbar,/class="catalog-view-switch"/);assert.match(toolbar,/class="catalog-results listing-context"/);assert.equal((html.match(/aria-label="Vista del /g)||[]).length,1);assert.match(toolbar,/data-filter-open/);}
 const inventory=await render('inventario');assert.match(inventory,/class="inventory-overview"/);assert.equal((inventory.match(/class="metric-icon"/g)||[]).length,6);
});

test('Valoración conserva montos desconocidos y acceso visual por permiso',async()=>{
 const sample={units:'10',missingCostUnits:'10',missingPriceUnits:'0',missingComparableUnits:'10',costCents:'0',potentialCents:'15000',marginCents:'0',marginPercent:null};
 const html=await render('valoracion',{balances:[{scope:'physical',...sample},{scope:'reserved',...sample},{scope:'available',...sample}]});
 assert.match(html,/Sin datos/);assert.match(html,/10 unidades sin datos suficientes/);assert.match(html,/No calculable/);assert.match(html,/150\.00 MXN/);
 assert.match(await render('inventario'),/href="\/inventario\/valoracion"/);
 assert.doesNotMatch(await render('inventario',{can:()=>false}),/href="\/inventario\/valoracion"/);
});


test('RC4: pantalla de reservas con datos escapados, CSRF y límites por pedido',async()=>{
 const row={id,codigo:'SKU-1',descripcion:'<script>bad</script>',cantidad:12,reservedQty:6,availableQty:6,stockRevision:3,linkedQty:2,active:true};
 const html=await render('order-reservations',{product:{id,Pedido:'P-1',Cliente:'<script>bad</script>'},q:'SKU-1',page:1,linked:[row],hasNext:false,results:[row],events:[]});
 assert.match(html,/Reservas del pedido/);assert.match(html,/name="amount" min="0" max="8"/);assert.match(html,/Liberar SKU-1/);assert.match(html,/&lt;script&gt;bad&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>bad<\/script>/);const forms=[...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)];const reservationPosts=forms.filter(m=>/method="post"/i.test(m[1])&&/action="\/pedidos\/[a-f0-9]{24}\/reservas"/.test(m[1]));assert.equal(reservationPosts.length,2);for(const form of reservationPosts){assert.equal((form[2].match(/name="_csrf"/g)||[]).length,1);assert.match(form[2],/name="_csrf" value="[a-f0-9]{64}"/);}const search=forms.find(m=>/method="get"/i.test(m[1])&&/action="\/pedidos\//.test(m[1]));assert.ok(search);assert.doesNotMatch(search[2],/name="_csrf"/);
 const edit=await render('editarinventario',{inventario:{...stock,reservedQty:6,availableQty:6},linkedQty:2});assert.match(edit,/name="reservedQty"[^>]*min="2"/);
});


test('RC5: planificación escapada, navegación y restricciones de datos',async()=>{
 const {planningQuery,planningHref}=require('../src/validators/planning');
 const base={id,code:'SKU-1',model:'M',description:'<script>bad</script>',physical:'10',reserved:'6',available:'4',minimum:'5',status:'low',minimumGap:'1',suggested:'16',observed30:'60',forecast:{units:'14',window:28,mae:'0.00',coverage:'2.0',lead:'14',buffer:'6',target:'20'}};
 const report={filters:planningQuery({}),today:'2026-12-10',includeDemand:true,total:30,page:1,pages:2,records:[base]};
 const html=await render('planificacion',{report,planningHref});assert.match(html,/Reposición sugerida/);assert.match(html,/16 u\./);assert.match(html,/2\.0 días/);assert.match(html,/&lt;script&gt;bad&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>bad<\/script>/);assert.match(html,/page=2/);
 const basic=await render('planificacion',{report:{...report,includeDemand:false,records:[{...base,forecast:null,suggested:'1'}]},planningHref});assert.doesNotMatch(basic,/Ventas 30 días|id="plan-lead"|Pronóstico 7 días/);
 assert.match(await render('inventario'),/href="\/inventario\/planificacion"/);assert.doesNotMatch(await render('inventario',{can:()=>false}),/href="\/inventario\/planificacion"/);
});


test('RC6 vista unificada: cobertura, históricos, escape y CSRF por formulario',async()=>{
 const {summarize}=require('../src/services/order-workspace');
 const line={id,code:'SKU-1',description:'<script>bad</script>',size:'CH',color:'Rojo',model:'M',requested:'30',assigned:'3',assignedToStock:'3',stockId:id,available:'63',heldForOrder:'5',revision:'2',archived:false};
 const report=summarize({order:{...product,id},lines:[line],holds:[{stockId:id,code:'SKU-1',held:'5',assigned:'3'}],events:[],reservationEvents:[]});
 const options=[{productId:id,variantId:id,code:'SKU-2',name:'Modelo',size:'XL',color:'Verde',description:'Test',available:'0'}];
 const html=await render('order-workspace',{report,options,q:'SKU'});
 assert.match(html,/Avance de reserva: 10%/);assert.match(html,/Reservas pendientes de asignación/);assert.match(html,/2 sin asignar/);assert.match(html,/max="30"/);assert.match(html,/Agregar partida/);assert.match(html,/&lt;script&gt;bad&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>bad<\/script>/);
 const forms=[...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)];
 for(const m of forms){if(/method="post"/i.test(m[1])){assert.equal((m[2].match(/name="_csrf"/g)||[]).length,1);assert.match(m[2],/name="_csrf" value="[a-f0-9]{64}"/);}else assert.doesNotMatch(m[2],/name="_csrf"/);}
 assert.doesNotMatch(html,/action="\/deleteplayera\//);
 const readOnly=await render('order-workspace',{report,options,q:'SKU',can:()=>false});assert.doesNotMatch(readOnly,/Agregar partida|Guardar reserva|href="\/editplayera\//);
});

test('RC6 ciclo operativo: acciones por estado y conciliación separada',async()=>{
 const {summarize}=require('../src/services/order-workspace');
 const line={id,code:'SKU',description:'Test',size:'CH',requested:'5',assigned:'2',assignedToStock:'2',stockId:id,available:'8',heldForOrder:'3',revision:'2',archived:false};
 const data={order:{...product,id,state:'pending'},lines:[line],holds:[{stockId:id,code:'SKU',held:'3',assigned:'2',revision:'2'}],events:[],reservationEvents:[],stateEvents:[]};
 let report=summarize(data);let html=await render('order-workspace',{report,options:[],q:''});
 assert.match(html,/Vincular reserva a producto/);assert.match(html,/Liberar reserva sin asignar/);assert.match(html,/Editar partida/);assert.match(html,/Confirmo liberar 2 unidades/);assert.match(html,/<option value="preparing" disabled>En preparación \(bloqueado\)<\/option>/);assert.match(html,/Faltan 3 unidades por reservar o vincular\. Hay 1 unidad reservada sin asignar\./);
 report=summarize({...data,order:{...data.order,state:'preparing'}});html=await render('order-workspace',{report,options:[],q:''});
 assert.match(html,/En preparación/);assert.doesNotMatch(html,/Guardar reserva|Agregar partida|Eliminar partida|Vincular reserva a producto/);
 report=summarize({...data,order:{...data.order,state:'cancelled'},lines:[{...line,assigned:'0',assignedToStock:'0'}],holds:[]});
 html=await render('order-workspace',{report,options:[],q:''});assert.match(html,/Pedido cancelado/);assert.doesNotMatch(html,/Actualizar estado|Guardar reserva|Eliminar partida/);
});

test('RC6.1 UX: un único alta nativa, búsqueda expandida y estado con confirmación contextual',async()=>{
 const {summarize}=require('../src/services/order-workspace');
 const report=summarize({order:{...product,id,state:'pending'},lines:[],holds:[],events:[],reservationEvents:[]});
 const html=await render('order-workspace',{report,options:[],q:''});
 assert.equal((html.match(/> Agregar producto</g)||[]).length,1);
 assert.match(html,/<details class="order-add-details" id="add-product"\s*>/);
 assert.doesNotMatch(html,/href="#add-product"/);
 assert.match(html,/<button[^>]*id="order-state-open"[^>]*aria-haspopup="dialog"[^>]*aria-controls="order-state-dialog"/);
 assert.match(html,/<dialog class="catalog-dialog order-state-dialog" id="order-state-dialog" aria-labelledby="order-state-title" aria-describedby="order-state-description">/);
 assert.doesNotMatch(html,/id="order-state-details"/);
 assert.equal((html.match(/data-order-state-close/g)||[]).length,2);
 assert.match(html,/data-order-cancel-confirm/);
 assert.match(html,/<option value="" selected disabled>/);
 assert.match(await render('order-workspace',{report,options:[],q:'SKU'}),/<details class="order-add-details" id="add-product" open>/);
 assert.doesNotMatch(await render('order-workspace',{report,options:[],q:'',can:()=>false}),/id="add-product"|data-order-state-form|id="order-state-open"|id="order-state-dialog"/);
});

test('RC6.3: estados visibles con requisitos y transiciones permitidas según cobertura',async()=>{
 const {summarize}=require('../src/services/order-workspace');
 const line={id,code:'SKU',size:'CH',requested:'30',assigned:'0',assignedToStock:'0',available:'63',stockId:id,archived:false};
 const data={order:{...product,id,state:'pending'},lines:[line],holds:[{stockId:id,code:'SKU',held:'3',assigned:'0'}],events:[],reservationEvents:[]};
 let report=summarize(data);
 assert.deepEqual(report.allowedStates,['cancelled']);
 assert.equal(report.stateOptions.length,5);
 assert.equal(report.stateOptions.find(s=>s.value==='pending').current,true);
 assert.match(report.stateOptions.find(s=>s.value==='preparing').reason,/30 unidades por reservar o vincular.*3 unidades reservadas sin asignar/);
 const html=await render('order-workspace',{report,options:[],q:''});
 assert.match(html,/<option value="draft" disabled>Borrador \(bloqueado\)/);
 assert.match(html,/<option value="pending" disabled>Pendiente \(actual\)/);
 assert.match(html,/<option value="preparing" disabled>En preparación \(bloqueado\)/);
 assert.match(html,/<option value="cancelled">Cancelado/);
 assert.match(html,/Requisitos pendientes/);assert.match(html,/Reservas sin asignar/);assert.match(html,/Revisar reservas sin asignar/);assert.match(html,/Reservas pendientes de asignación/);assert.match(html,/no cambia las existencias ni aparta más unidades/);assert.doesNotMatch(html,/Sin conciliar|Conciliar unidades|Cobertura verificada/i);
 report=summarize({...data,holds:[]});assert.deepEqual(report.allowedStates,['draft','cancelled']);
 report=summarize({...data,lines:[{...line,assigned:'30',assignedToStock:'30'}],holds:[{stockId:id,code:'SKU',held:'30',assigned:'30'}]});assert.deepEqual(report.allowedStates,['preparing','cancelled']);
 report=summarize({...data,order:{...data.order,state:'draft'},holds:[]});assert.deepEqual(report.allowedStates,['pending','cancelled']);assert.match(report.stateOptions.find(s=>s.value==='preparing').reason,/primero a Pendiente/);
 report=summarize({...data,order:{...data.order,state:'preparing'}});assert.deepEqual(report.allowedStates,['pending','cancelled']);
 const complete={...data,lines:[{...line,assigned:'30',assignedToStock:'30'}],holds:[{stockId:id,code:'SKU',held:'30',assigned:'30'}]};
 report=summarize({...complete,order:{...data.order,state:'preparing'}});assert.deepEqual(report.allowedStates,['pending','ready','cancelled']);
 assert.match(await render('order-workspace',{report,options:[],q:''}),/<option value="ready">Listo para entregar<\/option>/);
 report=summarize({...complete,order:{...data.order,state:'ready'}});assert.deepEqual(report.allowedStates,['preparing','cancelled']);
 const readyHtml=await render('order-workspace',{report,options:[],q:''});assert.match(readyHtml,/Listo para entregar/);assert.match(readyHtml,/Aún no se registra una venta/);assert.doesNotMatch(readyHtml,/Guardar reserva|Agregar partida|Eliminar partida/);
 report=summarize({...data,order:{...data.order,state:'cancelled'},holds:[]});assert.deepEqual(report.allowedStates,[]);
});


test('v2.2.0 reserva: sugerencia acotada, cantidad actual visible y cero para liberar',async()=>{
 const {summarize}=require('../src/services/order-workspace');
 const line={id,code:'SKU',description:'Test',size:'Sin talla',requested:'2',assigned:'0',assignedToStock:'0',stockId:id,available:'66',heldForOrder:'0',revision:'2',archived:false};
 const data={order:{...product,id,state:'pending'},lines:[line],holds:[],events:[],reservationEvents:[]};
 const html=async(l,holds=[])=>render('order-workspace',{report:summarize({...data,lines:[l],holds}),options:[],q:''});
 let h=await html(line);
 assert.match(h,/Cantidad total a reservar para SKU/);assert.match(h,/Actualmente: 0 · Máximo: 2/);
 assert.match(h,/name="expectedAmount" value="0"/);assert.match(h,/name="amount" type="number" min="0" max="2"[^>]*value="2"/);
 assert.match(h,/Usa 0 para liberar la reserva/);assert.match(h,/Avance de reserva: 0%/);
 h=await html({...line,available:'1'});assert.match(h,/name="amount" type="number" min="0" max="1"[^>]*value="1"/);
 h=await html({...line,available:'0'});assert.match(h,/name="amount" type="number" min="0" max="0"[^>]*value="0"/);
 h=await html({...line,assigned:'1',assignedToStock:'1',heldForOrder:'1'},[{stockId:id,code:'SKU',held:'1',assigned:'1'}]);
 assert.match(h,/name="expectedAmount" value="1"/);assert.match(h,/name="amount" type="number" min="0" max="2"[^>]*value="1"/);
});


test('POS: terminal con precio real, formulario protegido y carrito sin cobro',async()=>{
 const {view}=require('../src/services/pos');
 const record={id,code:'SKU-1',name:'<script>bad</script>',size:'M',available:3,priceCents:12550,eligible:true};
 const report=await view(user,{owner:user.id,lines:[{id,qty:2}]},'',{read:async()=>({cart:[record],results:[record],more:false})});
 const scanHtml=await render('pos',{report:{...report,scanNotice:{ok:false,message:'<script>bad</script>'}}});
 assert.match(scanHtml,/action="\/pos\/escanear"/);assert.match(scanHtml,/id="pos-scan"[^>]*autofocus/);
 assert.match(scanHtml,/id="pos-scan-notice"[^>]*role="alert"/);assert.doesNotMatch(scanHtml,/<script>bad<\/script>/);
 const html=await render('pos',{report});assert.match(html,/Punto de venta/);assert.match(html,/Por agregar: 1/);
 assert.match(html,/id="pos-total">\$251\.00 MXN/);assert.match(html,/&lt;script&gt;bad&lt;\/script&gt;/);
 const enabled=await render('pos',{report:{...report,quote:'signed-test-token'}});
 assert.match(enabled,/action="\/pos\/confirmar"/);assert.match(enabled,/name="quote" value="signed-test-token"/);
 assert.match(enabled,/WESPORTS no cobra tarjetas/);assert.match(enabled,/name="cash"/);assert.match(enabled,/name="card"/);assert.match(enabled,/name="transfer"/);assert.match(enabled,/name="discountPercent"/);assert.match(enabled,/name="discountReason"/);
 const seller=await render('pos',{report:{...report,quote:'signed-test-token'},can:p=>p!=='pos:discount'});assert.doesNotMatch(seller,/name="discountPercent"/);
 assert.match(html,/disabled>Confirmar venta/);assert.doesNotMatch(html,/<script>bad<\/script>/);
 for(const form of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi))if(/method="post"/.test(form[1]))assert.equal((form[2].match(/name="_csrf"/g)||[]).length,1);
 assert.doesNotMatch(await render('profile',{can:()=>false}),/href="\/pos"/);
});
