const test=require('node:test'),assert=require('node:assert/strict'),sharp=require('sharp');
const {normalizeImage}=require('../src/services/normalize-image');
test('Carga decodifica JPEG y PNG, conserva proporción y elimina metadatos',async()=>{
 for(const format of ['jpeg','png']){
  const input=await sharp({create:{width:20,height:10,channels:3,background:'#369'}}).withMetadata().toFormat(format).toBuffer();
  const file=await normalizeImage({buffer:input,mimetype:'image/'+format},50000);
  const meta=await sharp(file.buffer).metadata();
  assert.equal(meta.width,20);assert.equal(meta.height,10);assert.equal(meta.exif,undefined);
  assert.equal(file.size,file.buffer.length);
 }
 await assert.rejects(normalizeImage({buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZwAAAABJRU5ErkJggg==','base64'),mimetype:'image/png'},50000),e=>e.status===400);
 await assert.rejects(normalizeImage({buffer:Buffer.from([255,216,255]),mimetype:'image/jpeg'},50000),e=>e.status===400);
});
