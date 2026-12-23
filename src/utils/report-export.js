// OOXML mínimo, sin macros, enlaces, fórmulas ni dependencias externas.
// Texto del usuario siempre inlineStr. Sólo columnas numéricas conocidas admiten números.
// Excel limita precisión a 15 dígitos; valores mayores se conservan como texto exacto.
const escapeXml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(buf){let c=0xffffffff;for(const b of buf)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function zip(files){
 const local=[],central=[];let offset=0,centralSize=0;
 for(const [name,content] of files){
  const n=Buffer.from(name),b=Buffer.from(content),crc=crc32(b);
  const l=Buffer.alloc(30);l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(33,12);l.writeUInt32LE(crc,14);l.writeUInt32LE(b.length,18);l.writeUInt32LE(b.length,22);l.writeUInt16LE(n.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(33,14);c.writeUInt32LE(crc,16);c.writeUInt32LE(b.length,20);c.writeUInt32LE(b.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
  local.push(l,n,b);central.push(c,n);offset+=l.length+n.length+b.length;centralSize+=c.length+n.length;
 }
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(centralSize,12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,...central,end]);
}
function numericValue(name,r,k,j,v){
 const grouped=name==='Mensual'||name==='Por modelo'||(name==='Resumen'&&r[0]==='Total'&&r.length>=6);
 const detail=name==='Ventas',movement=name==='Movimientos';
 if((grouped&&k>0&&[1,2,3,4,6].includes(j))||(detail&&k>0&&j===3)||(movement&&k>0&&[3,4,5].includes(j))){
  const s=String(v);return /^-?\d{1,15}$/.test(s)?s:null;
 }
 if((grouped&&k>0&&[5,7].includes(j))||(detail&&k>0&&[4,5,6].includes(j))){
  const s=String(v).replace(/[$,\s]/g,'').replace(/MXN$/,'');
  return /^-?\d{1,13}\.\d{2}$/.test(s)?s:null;
 }
 return null;
}
function xlsx(tables){
 const sheets=tables.map((t,i)=>'<sheet name="'+escapeXml(t.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('');
 const overrides=tables.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('');
 const relationships=tables.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('');
 const files=[
 ['[Content_Types].xml',header+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+overrides+'</Types>'],
 ['_rels/.rels',header+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
 ['xl/workbook.xml',header+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets+'</sheets></workbook>'],
 ['xl/_rels/workbook.xml.rels',header+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+relationships+'</Relationships>']
 ];
 tables.forEach((t,i)=>{const content=t.rows.map((r,k)=>'<row r="'+(k+1)+'">'+r.map((v,j)=>{const ref=String.fromCharCode(65+j)+(k+1),n=numericValue(t.name,r,k,j,v);return n===null?'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXml(v)+'</t></is></c>':'<c r="'+ref+'" t="n"><v>'+n+'</v></c>';}).join('')+'</row>').join('');files.push(['xl/worksheets/sheet'+(i+1)+'.xml',header+'<worksheet xmlns="'+ns+'"><sheetData>'+content+'</sheetData></worksheet>']);});
 return zip(files);
}
function csv(rows){
 const cell=v=>{let s=String(v??'');if(/^[\s\uFEFF]*[=+\-@\t\r\n]/u.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 return '\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
}
module.exports={xlsx,csv,crc32};
