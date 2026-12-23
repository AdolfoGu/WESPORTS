const test=require('node:test'),assert=require('node:assert/strict');
const {header,parseCsv}=require('../src/services/catalog-import');
const parse=(rows,sep=',')=>parseCsv(Buffer.from('\uFEFF'+header.join(sep)+'\r\n'+rows.join('\r\n')));
test('CSV de catálogo acepta UTF-8, punto y coma, comillas y ceros iniciales',()=>{
 const [p]=parse(['001;"Descripción; especial";Nombre;Ropa;Marca;a.png'],';');
 assert.equal(p.title,'001');assert.equal(p.description,'Descripción; especial');assert.equal(p.image,'a.png');
});
test('CSV rechaza encabezado incorrecto, registros repetidos y rutas de archivo',()=>{
 for(const rows of [['X,Desc,,,,../a.png'],['X,Desc,,,,a.png','X,Desc,,,,b.png'],['X,Desc,,,,a.png','x,Desc,,,,b.png'],['X,Desc,,,,a.png','Y,Desc,,,,a.png'],['X,"Desc,,,,a.png']])assert.throws(()=>parse(rows),e=>e.status===400);
 assert.throws(()=>parseCsv(Buffer.from('bad\nx')),e=>e.status===400);
});
