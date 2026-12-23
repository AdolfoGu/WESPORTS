const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {CSP}=require('../src/security-headers');
const root=path.resolve(__dirname,'..');
test('CSP consolidada sólo admite scripts, estilos y fuentes locales',()=>{
 assert.match(CSP,/script-src 'self';/);assert.match(CSP,/style-src 'self';/);assert.match(CSP,/font-src 'self';/);assert.doesNotMatch(CSP,/unsafe-inline|https:|unsafe-eval/);
});
test('Recursos activos mínimos y versión coherente',()=>{
 const publicDir=path.join(root,'src/public');
 assert.deepEqual(fs.readdirSync(publicDir).sort(),['css','favicon.svg','js']);
 assert.deepEqual(fs.readdirSync(path.join(publicDir,'css')),['wesports.css']);
 assert.deepEqual(fs.readdirSync(path.join(publicDir,'js')),['wesports.js']);
 assert.equal(require('../package.json').version,'2.4.0');assert.equal(require('../package-lock.json').version,'2.4.0');
 assert.equal(require('../package-lock.json').packages[''].version,'2.4.0');
 assert.match(fs.readFileSync(path.join(root,'src/views/partials/end.ejs'),'utf8'),/appVersion/);
 assert.match(fs.readFileSync(path.join(root,'src/middleware/application.js'),'utf8'),/appVersion=require\('\.\.\/\.\.\/package\.json'\)\.version/);
});

test('Iconos compartidos tienen tamaño intrínseco y límite CSS; no se afectan gráficas',()=>{
 const partial=fs.readFileSync(path.join(root,'src/views/partials/action-icon.ejs'),'utf8');
 assert.match(partial,/class="action-icon" width="18" height="18"/);
 assert.match(partial,/aria-hidden="true" focusable="false"/);
 const css=fs.readFileSync(path.join(root,'src/public/css/wesports.css'),'utf8');
 assert.match(css,/svg\.action-icon\{[^}]*max-width:24px;max-height:24px/);
 const start=fs.readFileSync(path.join(root,'src/views/partials/start.ejs'),'utf8');
 assert.match(start,/include\('action-icon',\{name:icon\}\)/);
 for(const view of ['catalogo','inventario','dashboard','verventas']){
  assert.match(fs.readFileSync(path.join(root,'src/views',view+'.ejs'),'utf8'),/include\('partials\/action-icon',\{name:'search'\}\)/,view);
 }
});

// Evitar reemplazos globales del número de versión al preparar una entrega.
test('El versionado de WESPORTS no altera pg-types ni su tarball fijado',()=>{
 const lock=require('../package-lock.json');
 const pg=lock.packages['node_modules/pg'];
 const types=lock.packages['node_modules/pg-types'];
 assert.equal(pg.dependencies['pg-types'],'2.2.0');
 assert.equal(types.version,'2.2.0');
 assert.equal(types.resolved,'https://registry.npmjs.org/pg-types/-/pg-types-2.2.0.tgz');
});
