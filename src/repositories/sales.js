const db=require('../database');
const {newId,row,rows}=require('./common');
const saleFields='id,id AS _id,cantidad AS "CantidadV",modelo AS "Modelo",fecha AS "Fecha",user_id AS "Usuario",inventory_id AS "inventoryId",status,registered_at AS "registeredAt",cancelled_at AS "cancelledAt",cancelled_by AS "cancelledBy",price_cents AS "priceCents",cost_cents AS "costCents",variant_product_code AS "productCode",variant_size AS "variantSize",variant_color AS "variantColor"';
const sales={
 all:userId=>rows('SELECT '+saleFields+' FROM sales WHERE user_id=$1 ORDER BY registered_at DESC NULLS LAST,id',[userId]),
 byOwner:(id,userId)=>row('SELECT '+saleFields+' FROM sales WHERE id=$1 AND user_id=$2',[id,userId])
};
module.exports={sales,saleFields};
