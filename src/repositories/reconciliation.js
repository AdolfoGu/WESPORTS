const db=require('../database');
const {auditSnapshot}=require('./integrity');
const {lockIdentity}=require('./product-identity');
const {createHash}=require('node:crypto');
const {BusinessError}=require('../errors/business-error');
const {validId}=require('../validators/identity');
const actions=Object.freeze({
 reservation_balance_mismatch:'Contrastar saldo reservado con su último evento; no corregir sin evidencia.',
 reservation_chain:'Revisar discontinuidad de eventos; no modificar el historial.',
 order_item_owner:'Verificar propietario y pedido de origen; no reasignar datos automáticamente.',
 order_item_catalog_identity:'Contrastar identidad registrada, producto y SKU con el documento original; detener correcciones sin evidencia.',
 order_event_actor:'Investigar autoría de los eventos y conservar el historial.',
 order_state_event_reference:'Investigar pérdida del pedido y contrastar respaldo; no recrear registros por inferencia.',
 order_state_transition:'Investigar transición inválida; no reescribir el historial.',
 allocation_item_limit:'Revisar cantidad solicitada y asignada; no ajustar automáticamente.',
 allocation_held_limit:'Contrastar apartados y asignaciones; no liberar automáticamente.',
 allocation_identity:'Conciliar SKU, variante y propietario antes de escribir.',
 allocation_balance:'Comparar asignaciones y eventos sin alterar historial.',
 allocation_chain:'Investigar discontinuidades de asignación.',
 order_state_balance:'Contrastar estado e historial antes de operar.',
 order_state_chain:'Investigar discontinuidades del ciclo de vida.',
 order_state_reservations:'Revisar cobertura y estado; no cambiar saldos automáticamente.',
 historical_unassigned_holds:'Conciliar o liberar explícitamente desde el pedido.',
 linked_reservation_floor:'Revisar reservas vinculadas y saldo agregado sin liberar automáticamente.',
 linked_reservation_balance:'Contrastar asignación del pedido con el historial; no corregir sin evidencia.',
 linked_reservation_chain:'Investigar discontinuidad de reservas vinculadas; preservar eventos.',
 reservation_deleted_stock:'Investigar la baja y restauración del registro; no recrear reservas automáticamente.',
 inventory_unlinked:'Revisar código y producto original; si falta el modelo, registrarlo sin añadir existencias duplicadas.',
 inventory_unassigned:'Conciliar físicamente el saldo y usar la transferencia existente a variante, preservando costo y cantidad.',
 inventory_sku_without_link:'Revisar candidatos y bloqueos de vinculación de SKU en este informe.',
 catalog_code_case_collision:'Identificar los códigos distintos antes de renombrar; preservar referencias históricas.',
 model_sku_collision:'Resolver la colisión de identidad con revisión manual; no fusionar automáticamente.',
 order_model_unlinked:'Consultar documento del pedido original; conservar el detalle histórico si no hay evidencia de un vínculo.',
 legacy_sales:'Preservar ventas migradas; no reconstruir ni devolver existencias por inferencia.',
 variant_reference:'Revisar claves y respaldos; detener reparaciones hasta esclarecer el vínculo.',
 stock_latest_mismatch:'Comparar conteo físico, saldo y último movimiento; no ajustar a ciegas.',
 movement_chain:'Revisar orden y procedencia del historial; no editar ni eliminar movimientos anteriores.',
 deleted_stock_history:'Comprobar baja y respaldo original; no recrear inventario automáticamente.',
 sale_movement_mismatch:'Contrastar la venta y el movimiento correspondiente; no repetir la salida ni la devolución.',
 duplicate_sale_movements:'Investigar transacción y evidencia original; no descontar ni devolver de nuevo.',
 sale_without_movement:'Verificar si la venta es anterior al historial; no insertar movimientos retroactivos sin evidencia.',
 cancel_without_movement:'Verificar fecha y devolución original; no devolver unidades automáticamente.'
});
const candidateCore="WITH candidates AS (\n SELECT i.id::text AS \"stockId\",i.codigo AS code,i.cantidad AS quantity,i.stock_revision AS revision,\n v.id::text AS \"variantId\",v.sku,p.title AS \"productCode\",v.size_label AS size,v.color_label AS color,v.barcode,i.price_cents AS \"priceCents\",i.cost_cents AS \"costCents\",i.min_stock AS \"minStock\",i.descripcion AS description,\n array_remove(ARRAY[\n  CASE WHEN i.codigo<>v.sku THEN 'sku_case_mismatch' END,\n  CASE WHEN p.archived_at IS NOT NULL THEN 'product_archived' END,\n  CASE WHEN EXISTS(SELECT 1 FROM catalog cp WHERE lower(cp.title)=lower(i.codigo)) THEN 'model_code_collision' END,\n  CASE WHEN EXISTS(SELECT 1 FROM inventory x WHERE x.variant_id=v.id) THEN 'variant_already_linked' END,\n  CASE WHEN EXISTS(SELECT 1 FROM inventory x WHERE x.variant_id IS NULL AND x.codigo=p.title AND x.cantidad>0 AND x.id<>i.id) THEN 'unassigned_balance' END,\n  CASE WHEN EXISTS(SELECT 1 FROM sales s WHERE s.inventory_id=i.id OR lower(s.modelo)=lower(i.codigo)) THEN 'sales_history' END,\n  CASE WHEN EXISTS(SELECT 1 FROM order_items o WHERE lower(o.modelo)=lower(i.codigo)) THEN 'order_history' END,\n  CASE WHEN latest.after_qty IS DISTINCT FROM i.cantidad OR latest.kind='deletion' THEN 'stock_movement_mismatch' END,\n  CASE WHEN EXISTS(SELECT 1 FROM (SELECT m.before_qty,lag(m.after_qty) OVER(ORDER BY m.id) AS previous_qty FROM inventory_movements m WHERE m.inventory_id=i.id) chain WHERE previous_qty IS NOT NULL AND previous_qty<>before_qty) THEN 'movement_chain_mismatch' END,\n  CASE WHEN EXISTS(SELECT 1 FROM inventory_movements m WHERE m.inventory_id=i.id AND m.kind IN ('sale','cancel')) THEN 'commercial_movement_history' END,\n  CASE WHEN i.reserved_qty>0 THEN 'reserved_stock' END,\n  CASE WHEN i.stock_revision>=9007199254740991 THEN 'revision_exhausted' END\n ]::text[],NULL) AS blockers\n FROM inventory i JOIN product_variants v ON lower(v.sku)=lower(i.codigo)\n JOIN catalog p ON p.id=v.product_id\n LEFT JOIN LATERAL(SELECT m.after_qty,m.kind FROM inventory_movements m WHERE m.inventory_id=i.id ORDER BY m.id DESC LIMIT 1) latest ON true\n WHERE i.variant_id IS NULL\n), classified AS (\n SELECT *,CASE WHEN cardinality(blockers)=0 THEN 'candidate' ELSE 'manual_review' END AS status FROM candidates\n)";
const candidateSql=candidateCore+", ranked AS (\n SELECT *,count(*) OVER(PARTITION BY status) AS total,row_number() OVER(PARTITION BY status ORDER BY \"stockId\") AS position FROM classified\n)\nSELECT * FROM ranked WHERE position<=50 ORDER BY status,position";
const candidateByIdSql=candidateCore+' SELECT * FROM classified WHERE "stockId"=$1 AND "variantId"=$2';
function fingerprint(x){
 return createHash('sha256').update(JSON.stringify([x.stockId,x.variantId,x.code,x.sku,x.productCode,x.quantity,x.revision,x.size,x.color,x.barcode,x.priceCents,x.costCents,x.minStock,x.description])).digest('hex');
}
function publicCandidate(x){const {priceCents,costCents,minStock,description,...safe}=x;return {...safe,...(x.blockers.length===0?{confirmationToken:fingerprint(x)}:{})};}
async function planReconciliation(){
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const audit=await auditSnapshot(c);
  const {rows}=await c.query(candidateSql);
  const groups=['candidate','manual_review'].map(status=>{
   const selected=rows.filter(x=>x.status===status);
   return {status,count:selected[0]?.total??0,examples:selected.map(({total,position,status,...x})=>publicCandidate(x))};
  });
  return {mode:'preview_only',snapshot:audit.snapshot,schema:audit.schema,critical:audit.critical,warnings:audit.warnings,
   repairGate:audit.critical?'blocked_by_critical_findings':'requires_manual_confirmation',
   skuReview:groups,findings:audit.findings.filter(x=>x.count>0).map(x=>({...x,recommendedAction:actions[x.key]}))};
 });
}
async function reconcileSku({stockId,variantId,actorId,token,confirmation}){
 if(![stockId,variantId,actorId].every(x=>validId(x)&&x===x.toLowerCase())||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||confirmation!=='CONFIRMAR')throw new BusinessError(400,'Identificadores, token y confirmación explícita requeridos.');
 return db.transaction(async c=>{
  // Operación administrativa breve; evita escrituras concurrentes y aborta si hay actividad.
  await c.query("SET LOCAL lock_timeout='5s'");
  await c.query("SET LOCAL statement_timeout='30s'");
  await lockIdentity(c);
  await c.query('LOCK TABLE catalog,product_variants,inventory,sales,order_items,users IN SHARE ROW EXCLUSIVE MODE');
  const actor=(await c.query("SELECT id FROM users WHERE id=$1 AND role='admin'",[actorId])).rows[0];
  if(!actor)throw new BusinessError(403,'Se requiere un identificador de administrador vigente.');
  const audit=await auditSnapshot(c);
  if(audit.critical)throw new BusinessError(409,'Existen hallazgos críticos. No se aplicó la conciliación.');
  const candidate=(await c.query(candidateByIdSql,[stockId,variantId])).rows[0];
  if(!candidate||candidate.blockers.length||fingerprint(candidate)!==token)throw new BusinessError(409,'El candidato cambió o tiene bloqueos. Genera un nuevo plan.');
  const result=await c.query('UPDATE inventory SET variant_id=$2,stock_revision=stock_revision+1 WHERE id=$1 AND variant_id IS NULL AND stock_revision=$3 RETURNING id,codigo,cantidad,stock_revision,variant_id',[stockId,variantId,candidate.revision]);
  if(result.rowCount!==1)throw new BusinessError(409,'El inventario cambió.');
  // La actualización no modifica cantidad; el trigger normal no registra este caso.
  await c.query("INSERT INTO inventory_movements(inventory_id,codigo,kind,before_qty,after_qty,actor_id,reason) VALUES($1,$2,'adjustment',$3,$3,$4,$5)",[stockId,candidate.code,candidate.quantity,actorId,'Conciliación SKU: vínculo a '+variantId+'; sin cambio de existencias']);
  const after=await auditSnapshot(c);
  if(after.critical)throw new BusinessError(409,'La verificación posterior detectó inconsistencias; operación revertida.');
  return {mode:'applied',stockId,variantId,code:candidate.code,productCode:candidate.productCode,quantity:candidate.quantity,previousRevision:candidate.revision,revision:result.rows[0].stock_revision,critical:after.critical};
 });
}
module.exports={planReconciliation,reconcileSku};
