// Fachada de compatibilidad para consumidores existentes y herramientas CLI.
const {newId,row,rows}=require('./common');
const {user}=require('./users');
const {inventory,inventoryFields}=require('./inventory');
const {orders}=require('./orders');
const {items}=require('./items');
const {images}=require('./catalog');
const {sales,saleFields}=require('./sales');
module.exports={newId,row,rows,user,inventory,orders,items,images,sales,inventoryFields,saleFields};
