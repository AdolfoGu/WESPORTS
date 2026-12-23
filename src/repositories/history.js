const db = require('../database');
const {saleFields} = require('./sales');
const queries = {
  orders: {
    fields: 'id AS "_id", nombre AS "Nombre", cliente AS "Cliente", pedido AS "Pedido", fecha AS "Fecha", operational_state AS state',
    search: 'pedido,nombre,cliente,fecha', order: 'pedido,id'
  },
  sales: {
    fields: saleFields+', (SELECT receipt_id FROM pos_receipt_lines WHERE sale_id=sales.id) AS "receiptId"', order: 'registered_at DESC NULLS LAST,id',
    search: "modelo,variant_product_code,variant_size,variant_color,fecha,cantidad,CASE status WHEN 'confirmed' THEN 'Confirmada' WHEN 'cancelled' THEN 'Cancelada' ELSE 'Histórica' END"
  }
};
// Table, fields and sort are fixed by the controller. User input is always bound.
async function historyPage(kind, userId, query) {
  const definition = queries[kind];
  const q = typeof query.q === 'string' ? query.q.trim().slice(0,120) : '';
  const requested = typeof query.pagina==='string' && /^\d{1,9}$/.test(query.pagina) ? Math.max(1,Number(query.pagina)) : 1;
  const fold = s => "translate(lower("+s+"),'áéíóúüñ','aeiouun')";
  const match = "strpos("+fold("concat_ws(' ',"+definition.search+")")+","+fold('$2::text')+")>0";
  const from = ' FROM '+kind+' WHERE user_id=$1';
  const created = kind==='orders'&&typeof query.creado==='string'&&/^[a-f0-9]{24}$/.test(query.creado)?query.creado:null;
  return db.transaction(async client => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const counts = kind === 'sales'
      ? ",count(*) FILTER(WHERE status='confirmed') AS confirmed,count(*) FILTER(WHERE status='cancelled') AS cancelled,count(*) FILTER(WHERE status='legacy') AS legacy" : '';
    const {rows:[totals]} = await client.query('SELECT count(*) FILTER(WHERE '+match+') AS matches,count(*) AS total'+counts+from,[userId,q]);
    const pages = Math.max(1,Math.ceil(totals.matches/25));
    // After creation, locate the new row in the same stable order, without loading the whole history.
    const position=created?await client.query('SELECT n FROM (SELECT id,row_number() OVER(ORDER BY '+definition.order+') AS n'+from+' AND '+match+') ranked WHERE id=$3',[userId,q,created]):null;
    const page = position?.rows.length?Math.ceil(position.rows[0].n/25):Math.min(requested,pages);
    const {rows} = await client.query('SELECT '+definition.fields+from+' AND '+match+' ORDER BY '+definition.order+' LIMIT 25 OFFSET $3',[userId,q,(page-1)*25]);
    return {rows,totals,pages,page,q,created:position?.rows.length?created:null};
  });
}
module.exports = {historyPage};
