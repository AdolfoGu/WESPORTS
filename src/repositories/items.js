const db=require('../database');
const {newId,row,rows}=require('./common');
const {lockIdentity,ensureOrderCode}=require('./product-identity');
const itemFields='id,id AS _id,modelo,descripcion,talla,cantidad,user_id AS "Usuario",order_id AS bitacora';
const items={
 all:(orderId,userId)=>rows('SELECT '+itemFields+' FROM order_items WHERE order_id=$1 AND user_id=$2 ORDER BY id',[orderId,userId]),
 byOwner:(id,userId)=>row('SELECT '+itemFields+' FROM order_items WHERE id=$1 AND user_id=$2',[id,userId]),
 create:({modelo,descripcion,talla,cantidad,Usuario,bitacora,id=newId()})=>db.transaction(async c=>{await lockIdentity(c);await ensureOrderCode(c,modelo);return row('INSERT INTO order_items(id,modelo,descripcion,talla,cantidad,user_id,order_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING '+itemFields,[id,modelo,descripcion,talla,cantidad,Usuario,bitacora],c);}),
 edit:(id,userId,{modelo,descripcion,talla,cantidad})=>db.transaction(async c=>{await lockIdentity(c);await ensureOrderCode(c,modelo);return row('UPDATE order_items SET modelo=$3,descripcion=$4,talla=$5,cantidad=$6 WHERE id=$1 AND user_id=$2 RETURNING '+itemFields,[id,userId,modelo,descripcion,talla,cantidad],c);}),
 remove:(id,userId)=>db.query('DELETE FROM order_items WHERE id=$1 AND user_id=$2',[id,userId])
};
module.exports={items,itemFields};
