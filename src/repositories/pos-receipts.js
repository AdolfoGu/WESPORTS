const db=require('../database');
const {row,rows}=require('./common');
const promotions=require('./pos-promotions');
const quantity=require('./pos-quantity-rules');
const fields='id,user_id AS owner,registered_at AS "registeredAt",total_cents AS total,cash_received_cents AS cash,card_cents AS card,transfer_cents AS transfer,change_cents AS change,discount_bps AS "discountBps",discount_reason AS "discountReason"';
const creditFields=',customer_id AS "customerId",credit_cents AS credit';
const hasCredit=async c=>(await row('SELECT max(version) AS version FROM schema_version',[],c)).version===21;
const byId=async(c,id)=>row('SELECT '+fields+(await hasCredit(c)?creditFields:'')+' FROM pos_receipts WHERE id=$1',[id],c);
const insert=(c,id,userId,now,p,d)=>row('INSERT INTO pos_receipts(id,user_id,registered_at,total_cents,cash_received_cents,card_cents,transfer_cents,change_cents,discount_bps,discount_reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING '+fields,[id,userId,now,p.total,p.cash,p.card,p.transfer,p.change,d.bps,d.reason],c);
const link=(c,id,saleId,originalPrice,e=null)=>e?c.query('INSERT INTO pos_receipt_lines(receipt_id,sale_id,original_price_cents,promotion_id,promotion_revision,promotion_bps) VALUES($1,$2,$3,$4,$5,$6)',[id,saleId,originalPrice,e.promotionId,e.promotionRevision,e.promotionId?e.promotionBps:null]):c.query('INSERT INTO pos_receipt_lines(receipt_id,sale_id,original_price_cents) VALUES($1,$2,$3)',[id,saleId,originalPrice]);
const evidenceFields=',l.promotion_id AS "promotionId",l.promotion_revision AS "promotionRevision",coalesce(l.promotion_bps,0) AS "promotionBps"';
const insertV5=(c,id,userId,now,p,d)=>p.credit!==undefined?c.query('INSERT INTO pos_receipts(id,user_id,registered_at,total_cents,cash_received_cents,card_cents,transfer_cents,change_cents,discount_bps,discount_reason,pricing_version,customer_id,credit_cents) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,5,$11,$12)',[id,userId,now,p.total,p.cash,p.card,p.transfer,p.change,d.bps,d.reason,p.customerId,p.credit]):c.query('INSERT INTO pos_receipts(id,user_id,registered_at,total_cents,cash_received_cents,card_cents,transfer_cents,change_cents,discount_bps,discount_reason,pricing_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,5)',[id,userId,now,p.total,p.cash,p.card,p.transfer,p.change,d.bps,d.reason]);
const linkV5=(c,id,s)=>c.query('INSERT INTO pos_receipt_lines(receipt_id,sale_id,original_price_cents,promotion_id,promotion_revision,promotion_bps,quantity_segment) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,s.saleId,s.price,s.promotionId,s.promotionRevision,s.promotionId?s.promotionBps:null,s.kind]);
const saleIdsV5=(c,id)=>rows('SELECT l.sale_id AS id,l.original_price_cents AS "originalPrice"'+evidenceFields+',l.quantity_segment AS kind FROM pos_receipt_lines l WHERE receipt_id=$1 ORDER BY sale_id',[id],c);
const saleIds=(c,id,enabled=false)=>rows('SELECT sale_id AS id,original_price_cents AS "originalPrice"'+(enabled?evidenceFields:'')+' FROM pos_receipt_lines l WHERE receipt_id=$1 ORDER BY sale_id',[id],c);
async function detail(id,userId){
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const receipt=await row('SELECT '+fields+(await hasCredit(c)?creditFields:'')+' FROM pos_receipts WHERE id=$1 AND user_id=$2',[id,userId],c);
  if(!receipt)return null;
  const advanced=await quantity.ready(c),enabled=advanced||await promotions.ready(c);
  const lines=await rows('SELECT s.id,s.modelo AS code,s.cantidad AS qty,s.price_cents AS price,coalesce(l.original_price_cents,s.price_cents) AS "originalPrice",s.variant_size AS size,s.variant_color AS color'+(enabled?evidenceFields+',p.name AS "promotionName"':'')+(advanced?',l.quantity_segment AS "quantitySegment"':'')+' FROM pos_receipt_lines l JOIN sales s ON s.id=l.sale_id'+(enabled?' LEFT JOIN pos_promotion_revisions p ON p.promotion_id=l.promotion_id AND p.revision=l.promotion_revision':'')+' WHERE l.receipt_id=$1 ORDER BY s.modelo,s.id',[id],c);
  const schema=(await row('SELECT max(version) AS version FROM schema_version',[],c)).version;
  const refund=schema>=20?await row('SELECT * FROM pos_refunds WHERE receipt_id=$1',[id],c):null;
  const customer=schema>=21&&receipt.customerId?await row('SELECT id,name FROM pos_customers WHERE id=$1 AND user_id=$2',[receipt.customerId,userId],c):null;
  const creditDue=schema>=21&&receipt.credit?(await row('SELECT wesports.pos_receipt_due($1) AS due',[id],c)).due:0;
  return {...receipt,lines,refund,refundEnabled:schema>=20,customer,creditDue};
 });
}
module.exports={byId,insert,link,saleIds,detail,insertV5,linkV5,saleIdsV5};
