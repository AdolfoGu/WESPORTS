const db=require('../database');
const {newId,row,rows}=require('./common');
const orderFields='id,id AS _id,nombre AS "Nombre",cliente AS "Cliente",pedido AS "Pedido",fecha AS "Fecha",user_id AS "Usuario"';
const orders={
 stateByOwner:(id,userId)=>row('SELECT operational_state AS state FROM orders WHERE id=$1 AND user_id=$2',[id,userId]),
 all:userId=>rows('SELECT '+orderFields+' FROM orders WHERE user_id=$1 ORDER BY pedido',[userId]),
 byOwner:(id,userId)=>row('SELECT '+orderFields+' FROM orders WHERE id=$1 AND user_id=$2',[id,userId]),
 create:({Nombre,Cliente,Pedido,Fecha,Usuario,id=newId()})=>row('INSERT INTO orders(id,nombre,cliente,pedido,fecha,user_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING '+orderFields,[id,Nombre,Cliente,Pedido,Fecha,Usuario]),
 edit:(id,userId,{Nombre,Cliente,Pedido,Fecha})=>row('UPDATE orders SET nombre=$3,cliente=$4,pedido=$5,fecha=$6 WHERE id=$1 AND user_id=$2 RETURNING '+orderFields,[id,userId,Nombre,Cliente,Pedido,Fecha]),
 remove:(id,userId)=>db.query('DELETE FROM orders WHERE id=$1 AND user_id=$2',[id,userId])
};
module.exports={orders,orderFields};
