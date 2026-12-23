const {validText}=require('../security');
const {BusinessError}=require('../errors/business-error');
const {quantity}=require('./quantity');
function text(value,max){if(!validText(value,max))throw new BusinessError(400,'Datos inválidos.');return value.trim();}
function code(value){const v=text(value,100);if(v==='Selecciona una opcion')throw new BusinessError(400,'Selecciona un código.');return v;}
function orderData(b){
 const Nombre=text(b.Nombre,100),Cliente=text(b.Cliente,100),Pedido=text(b.Pedido,100),Fecha=text(b.Fecha,30);
 if(!/^\d+$/.test(Pedido))throw new BusinessError(400,'Número de pedido inválido.');
 return {Nombre,Cliente,Pedido,Fecha};
}
function itemData(b){
 const modelo=code(b.modelo),descripcion=text(b.descripcion,500),talla=text(b.talla,50),cantidad=quantity(b.cantidad);
 if(talla==='Selecciona una talla')throw new BusinessError(400,'Selecciona una talla.');
 return {modelo,descripcion,talla,cantidad};
}
module.exports={text,code,orderData,itemData};
