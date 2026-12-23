const test=require('node:test'),assert=require('node:assert/strict');
const {filters}=require('../src/validators/reports');
const {report,tables,salesReport,movementReport}=require('../src/services/reports');
const {xlsx,csv,crc32}=require('../src/utils/report-export');
const now=new Date('2026-12-09T12:00:00Z');
test('Filtros de reportes: fechas naturales, estados y límites estrictos',()=>{
 assert.deepEqual(filters({},now),{from:'2026-11-10',to:'2026-12-09',type:'sales',status:'all',model:'',format:'html'});
 for(const q of [{from:'2026-02-30'},{from:'2026-12-10'},{from:'2024-01-01'},{from:['2026-12-01']},{status:'legacy'},{type:'other'},{format:'exe'},{model:['A']},{model:'A\nB'},{type:'movements',status:'confirmed'}])assert.throws(()=>filters(q,now),e=>e.status===400);
 assert.equal(filters({from:'2024-01-01',to:'2024-12-31'},now).from,'2024-01-01');
});
test('XLSX nativo: ZIP y CRC válidos, cadenas no ejecutables, cifras exactas y CSV protegido',()=>{
 const f={from:'2026-11-01',to:'2026-12-31',type:'sales',status:'all',model:'',format:'xlsx'};
 const r={filters:f,admin:true,count:2,...salesReport([{day:'2026-12-01',model:'=HYPERLINK("x")<&',units:'2',status:'confirmed',price:12550,cost:7000},{day:'2026-12-02',model:'BIG',units:'9007199254740991',status:'confirmed',price:1,cost:null}],f,true)};
 const file=xlsx(tables(r));let at=0;const entries={};
 while(file.readUInt32LE(at)===0x04034b50){
  const size=file.readUInt32LE(at+18),len=file.readUInt16LE(at+26),name=file.subarray(at+30,at+30+len).toString(),data=file.subarray(at+30+len,at+30+len+size);
  assert.equal(crc32(data),file.readUInt32LE(at+14));entries[name]=data.toString();at+=30+len+size;
 }
 assert.equal(file.readUInt32LE(at),0x02014b50);assert.equal(file.readUInt32LE(file.length-22),0x06054b50);
 assert.equal(Object.keys(entries).length,8);assert.match(entries['xl/workbook.xml'],/name="Mensual"/);
 const sales=entries['xl/worksheets/sheet4.xml'];assert.match(sales,/=HYPERLINK\(&quot;x&quot;\)&lt;&amp;/);assert.doesNotMatch(sales,/<f[ >]/);
 assert.match(sales,/r="E2" t="n"><v>125.50<\/v>/);assert.match(sales,/9007199254740991/);
 const text=csv([['=SUM(A1)',' +cmd','@formula','-1','normal','a"b']]);
 assert.match(text,/"'=SUM\(A1\)"/);assert.match(text,/"' \+cmd"/);assert.match(text,/"'@formula"/);assert.match(text,/"'-1"/);assert.match(text,/"a""b"/);
});
test('Reportes SQL: aislamiento, cobertura, filtros, permisos y movimientos',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t),{user,inventory,newId}=require('../src/repositories');
 const a=await user.create({name:'A',puesto:'CI',email:'reports-a@example.test',password:'CI-password-123',role:'admin'});
 const b=await user.create({name:'B',puesto:'CI',email:'reports-b@example.test',password:'CI-password-123',role:'ventas'});
 const x=await inventory.create({codigo:'A',descripcion:'CI',cantidad:8});
 const y=await inventory.create({codigo:'B',descripcion:'CI',cantidad:3});
 async function add(owner,model,units,status,at,price,cost){
  await db.query('INSERT INTO sales(id,cantidad,modelo,fecha,user_id,inventory_id,status,registered_at,cancelled_at,cancelled_by,price_cents,cost_cents) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[newId(),units,model,'CI',owner.id,status==='legacy'?null:x.id,status,status==='legacy'?null:at,status==='cancelled'?'2026-12-09T12:00:00Z':null,status==='cancelled'?owner.id:null,price,cost]);
 }
 await add(a,'A',2,'confirmed','2026-11-01T06:00:00Z',12550,7000);
 await add(a,'A',3,'confirmed','2026-12-09T06:00:00Z',null,null);
 await add(a,'B',4,'confirmed','2026-12-09T10:00:00Z',1000,null);
 await add(a,'B',5,'cancelled','2026-12-09T10:00:00Z',1000,500);
 await add(a,'A',7,'confirmed','2026-11-01T05:59:59Z',1000,500);
 await add(a,'A',9,'confirmed','2026-12-10T06:00:00Z',1000,500);
 await add(a,'OLD',1,'legacy',null,null,null);
 await add(b,'PRIVATE',20,'confirmed','2026-12-09T10:00:00Z',1000,500);
 const q={from:'2026-11-01',to:'2026-12-09'};
 const r=await report(a,q,now);assert.equal(r.count,4);assert.deepEqual(r.summary,{confirmed:3,cancelled:1,units:'9',priced:2,revenue:'29100',complete:1,margin:'11100',coveredRevenue:'25100'});
 assert.deepEqual(r.months.map(x=>[x.key,x.units,x.revenue]),[['2026-11','2','25100'],['2026-12','7','4000']]);assert.ok(!JSON.stringify(r).includes('PRIVATE'));
 const only=await report(a,{...q,model:'B',status:'cancelled'},now);assert.equal(only.count,1);assert.equal(only.summary.revenue,null);assert.equal(only.summary.units,'0');
 const limited=await report({...a,role:'ventas'},q,now);assert.equal(limited.summary.margin,undefined);assert.ok(limited.detail.every(x=>!('cost' in x)));assert.doesNotMatch(JSON.stringify(tables(limited)),/Costo unitario|Utilidad bruta/);
 const other=await report(b,q,now);assert.equal(other.count,1);assert.equal(other.summary.revenue,'20000');
 await assert.rejects(report(b,{...q,type:'movements'},now),e=>e.status===403);
 const today=require('../src/services/dashboard').localDay();
 const movement=await report(a,{from:today,to:today,type:'movements',model:'B'});assert.equal(movement.count,1);assert.equal(movement.summary.incoming,'3');
 const m=movementReport([{day:'x',model:'A',kind:'baseline',before:'5',after:'5',reason:'CI'},{day:'x',model:'A',kind:'adjustment',before:'5',after:'2',reason:'CI'}]);assert.equal(m.summary.baselines,1);assert.equal(m.summary.outgoing,'3');
 // Límite no trunca silenciosamente.
 await db.query("INSERT INTO sales(id,cantidad,modelo,fecha,user_id,inventory_id,status,registered_at) SELECT lpad(to_hex(i),24,'0'),1,'LIMIT','CI',$1,$2,'confirmed','2026-12-09T10:00:00Z' FROM generate_series(1,5001) i",[a.id,x.id]);
 await assert.rejects(report(a,{...q,model:'LIMIT'},now),e=>e.status===400);
});
