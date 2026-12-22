// Simula dos teléfonos con una copia local de la base de datos. No toca tu Supabase.
import {chromium} from 'playwright-core'; import {PGlite} from '@electric-sql/pglite'; import http from 'http'; import fs from 'fs'; import assert from 'assert';
const db=new PGlite(); await db.exec('create role anon; create role authenticated;'); for (const f of ['1-esquema','2-limites','3-eliminar-comprados','4-tienda-elegida']) await db.exec(fs.readFileSync(`base-de-datos/${f}.sql`,'utf8'));
const clave='clave-local';
await db.query("insert into privado.listas(clave_hash,personas) values (sha256(convert_to($1,'UTF8')),array['Ana','Beto'])",[clave]);
for (const [n,t] of [['Huevos','Supermercado'],['Pan tajado','Supermercado'],['Arena para los gatos','Mascotas']]) await db.query("insert into privado.productos(id,lista_id,nombre,norma,tienda,creado_en,comprado_en) values(gen_random_uuid(),1,$1,privado.normalizar($1),$2,now()-interval '30 days',now()-interval '30 days')",[n,t]);
const tipos={html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2',png:'image/png',webmanifest:'application/manifest+json'};
http.createServer((q,r)=>{let p=q.url.split('?')[0];if(p.endsWith('/'))p+='index.html';try{const b=fs.readFileSync('docs'+p);r.writeHead(200,{'content-type':tipos[p.split('.').pop()]});r.end(b)}catch{r.writeHead(404);r.end()}}).listen(8123);
const br=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'});
const errores=[];
async function tel(pc){const c=await br.newContext(pc?{viewport:{width:1366,height:768}}:{viewport:{width:393,height:800},deviceScaleFactor:2,hasTouch:true,isMobile:true});
 const est={red:true};
 await c.route('**/rest/v1/rpc/*',async rt=>{ if(!est.red) return rt.abort();
  const f=rt.request().url().split('/').pop(),b=rt.request().postDataJSON(),k=Object.keys(b);
  try{const x=await db.query(`select public.${f}(${k.map((n,i)=>`${n}=>$${i+1}`).join(',')}) r`,k.map(n=>b[n])); await rt.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify(x.rows[0].r||null)})}
  catch(e){await rt.fulfill({status:e.code==='PT429'?429:400,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify({code:e.code})})}});
 const p=await c.newPage();p.on('pageerror',e=>errores.push(e.message));p.on('console',m=>{if(/Content Security/.test(m.text()))errores.push(m.text())});return{c,p,est}}
const A=await tel(),B=await tel(),u='http://localhost:8123/#lista='+clave;
await A.p.goto(u);await A.p.click('#ajustes .chip:has-text("Ana")');
await B.p.goto(u);await B.p.screenshot({path:'pruebas/capturas/0.png'});await B.p.click('#ajustes .chip:has-text("Beto")');
await A.p.screenshot({path:'pruebas/capturas/1.png'});
const escribe=async(p,t)=>{await p.fill('#texto',t);await p.press('#texto','Enter')};
await escribe(A.p,'Harina de trigo, jabón, comprar pastas para mi mamá, comprar jabon para gatos');
await B.p.waitForSelector('#lista .nombre:has-text("Jabón")',{timeout:9000});
await escribe(B.p,'JABON');assert.match(await B.p.textContent('#aviso span'),/ya estaba/);
await B.p.click('.chip:has-text("Huevos")');
assert.deepEqual(await B.p.$$eval('#lista h2',h=>h.map(x=>x.textContent)),['Supermercado','Farmacia','Mascotas']);
await A.p.waitForSelector('#lista .nombre:has-text("Huevos")',{timeout:9000});await A.p.waitForTimeout(3300);await A.p.screenshot({path:'pruebas/capturas/2.png'});
await B.p.click('[aria-label="Ya compré Huevos"]');await B.p.screenshot({path:'pruebas/capturas/3.png'});
await A.p.waitForSelector('#lista .nombre:has-text("Huevos")',{state:'detached',timeout:9000});
await B.p.click('#aviso button');await A.p.waitForSelector('#lista .nombre:has-text("Huevos")',{timeout:9000});
await A.p.click('#lista .nombre:has-text("Jabón"):not(:has-text("gatos"))');await A.p.screenshot({path:'pruebas/capturas/4.png'});await A.p.click('#editar .chip:has-text("Dollarcity")');await A.p.click('.guardar');
await B.p.waitForSelector('#lista h2:has-text("Dollarcity")',{timeout:9000});
B.est.red=false;await escribe(B.p,'Arroz');await B.p.waitForSelector('#estado:not([hidden])');await B.p.screenshot({path:'pruebas/capturas/5.png'});
B.est.red=true;await A.p.waitForSelector('#lista .nombre:has-text("Arroz")',{timeout:12000});
await A.p.evaluate(()=>{const d=new DataTransfer();d.setData('text','[8:44 a.m., 26/11/2026] Persona Uno: Pan\n[8:44 a.m., 26/11/2026] Persona Dos: Tostadas');document.querySelector('#texto').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))});
await B.p.waitForSelector('#lista .nombre:has-text("Tostadas")',{timeout:9000});assert.equal(await B.p.locator('.nombre',{hasText:'Persona'}).count(),0);
await A.p.click('#lista .nombre:has-text("Tostadas")');await A.p.click('.borrar');await B.p.waitForSelector('#lista .nombre:has-text("Tostadas")',{state:'detached',timeout:9000});
await A.p.goto('http://localhost:8123/');await A.p.waitForSelector('#lista .nombre:has-text("Arroz")');
await A.c.setOffline(true);await A.p.reload();await A.p.waitForSelector('#lista .nombre:has-text("Arroz")');await A.c.setOffline(false);
const C=await tel();await C.p.goto('http://localhost:8123/#lista=mala');await C.p.waitForSelector('#estado:has-text("incompleto")');await C.p.screenshot({path:'pruebas/capturas/6.png'});

// Sugerencias mientras se escribe
await A.p.fill('#texto','');await A.p.click('#texto');await A.p.keyboard.type('Pan, acet');
assert.match(await A.p.textContent('#sugerencias li'),/Acetaminofén.*Farmacia/);await A.p.screenshot({path:'pruebas/capturas/7.png'});
await A.p.click('#sugerencias li');await B.p.waitForSelector('#lista .nombre:has-text("Acetaminofén")',{timeout:9000});
await A.p.fill('#texto','');await A.p.keyboard.type('leche');await A.p.keyboard.press('ArrowDown');await A.p.keyboard.press('ArrowDown');
const cual=await A.p.getAttribute('#sugerencias li[aria-selected=true]','data-nombre');await A.p.keyboard.press('Enter');
await A.p.waitForSelector(`#lista .nombre:has-text("${cual}")`);
// Nombre mal escrito, producto desconocido y corrección que se recuerda
await escribe(A.p,'clorferinamina');assert.match(await A.p.textContent('#aviso span'),/quedó en Farmacia/);
await escribe(A.p,'Zzkwq');assert.match(await A.p.textContent('#aviso span'),/No conozco Zzkwq/);
await A.p.click('#aviso button');await A.p.click('#editar .chip:has-text("Otros")');await A.p.click('.guardar');
await A.p.click('[aria-label="Ya compré Zzkwq"]');await A.p.click('[aria-label="Ya compré Clorferinamina"]');await B.p.waitForSelector('#hechos [aria-label="Eliminar Clorferinamina"]',{state:'attached',timeout:9000});await A.p.waitForTimeout(500);
await escribe(A.p,'zzkwq');assert.match(await A.p.textContent('#aviso span'),/quedó en Otros/);await A.p.click('[aria-label="Ya compré Zzkwq"]');
await A.p.click('#hechos summary');await A.p.click('#vaciar');await A.p.click('#hechos summary',{timeout:800}).catch(()=>{});await A.p.evaluate(()=>{document.querySelector('#hechos').open=false});
// Filtro por tienda y catálogo
await A.p.click('#filtros .chip:has-text("Farmacia")');assert.deepEqual(await A.p.$$eval('#lista h2',h=>h.map(x=>x.textContent)),['Farmacia']);await A.p.screenshot({path:'pruebas/capturas/8.png'});
await A.p.click('#filtros .chip:has-text("Todo")');await A.p.click('#abrir');await A.p.click('#productos summary:has-text("Aseo del hogar")');await A.p.screenshot({path:'pruebas/capturas/9.png'});
await A.p.click('#productos .chip:has-text("Detergente")');assert(await A.p.isDisabled('#productos .chip:has-text("Detergente")'));await A.p.click('#productos .cerrar');
await A.p.click('#ajustar');await A.p.click('.temas .chip:has-text("Morado")');await A.p.screenshot({path:'pruebas/capturas/10.png'});// Tamaño de la letra: cambia, se recuerda y no desborda la pantalla
const px=()=>A.p.$eval('#lista .nombre',e=>parseFloat(getComputedStyle(e).fontSize)),normal=await px();assert(Math.abs(normal-18.2)<.1);
for (const n of ['4','0']){await A.p.fill('#letra',n);assert((await px()-normal)*(n-2)>0);assert(await A.p.evaluate(()=>document.documentElement.scrollWidth)<=393);await A.p.screenshot({path:`pruebas/capturas/letra${n}.png`})}
await A.p.fill('#letra','3');await A.p.reload();await A.p.waitForSelector('#lista .nombre');assert.equal(await A.p.inputValue('#letra'),'3');
await A.p.click('#ajustar');await A.p.fill('#letra','2');await A.p.screenshot({path:'pruebas/capturas/letra2.png'});await A.p.click('#ajustes .cerrar');
// Seguridad: el código escrito como producto se muestra como texto
await escribe(B.p,'<img src=x onerror=window.malo=1>');await A.p.waitForSelector('#lista .nombre:has-text("<img")',{timeout:9000});
assert.equal(await A.p.evaluate(()=>window.malo),undefined);assert.equal(await A.p.locator('#lista img').count(),0);
await A.p.click('#lista .nombre:has-text("<img")');await A.p.click('.borrar');
// La clave desaparece de la barra de direcciones
assert.equal(new URL(B.p.url()).hash,'');
// Una lista no puede tocar la de otra, ni se leen las tablas sin clave
await db.query("insert into privado.listas(clave_hash) values (sha256(convert_to('otra','UTF8')))");
const antes=(await db.query('select count(*)::int n from privado.productos where comprado_en is null')).rows[0].n;const id=(await db.query('select id from privado.productos where comprado_en is null limit 1')).rows[0].id;
await db.query('select public.lista_borrar($1,$2)',['otra',id]);await db.query('select public.lista_comprar($1,$2,true)',['otra',id]);
assert.equal((await db.query('select count(*)::int n from privado.productos where comprado_en is null')).rows[0].n,antes);
await db.exec('set role anon');for(const q of ['select * from privado.productos','select * from privado.listas',"select privado.lista_de('x')"])await assert.rejects(db.query(q),/permission denied/);await db.exec('reset role');
// Eliminar lo comprado: uno, deshacer y todo. Lo pendiente no se toca.
const pendientes=()=>A.p.locator('#lista .fila').count(),n0=await pendientes();
await A.p.click('[aria-label="Ya compré Arroz"]');await A.p.click('[aria-label="Ya compré Pan"]');await A.p.click('#hechos summary');
await A.p.locator('#hechos').scrollIntoViewIfNeeded();await A.p.waitForTimeout(6500);await A.p.screenshot({path:'pruebas/capturas/13.png'});
await B.p.waitForSelector('#hechos [aria-label="Eliminar Arroz"]',{state:'attached',timeout:9000});
await A.p.click('[aria-label="Eliminar Arroz"]');await B.p.waitForSelector('#hechos [aria-label="Eliminar Arroz"]',{state:'detached',timeout:9000});
await A.p.click('#aviso button');await B.p.waitForSelector('#hechos [aria-label="Eliminar Arroz"]',{state:'attached',timeout:9000});
await A.p.click('#vaciar');await B.p.waitForSelector('#hechos',{state:'hidden',timeout:9000});
assert.equal(await pendientes(),n0-2);assert.equal(await A.p.locator('#lista .quitar').count(),0);
assert((await db.query("select 1 from privado.productos where norma='arroz'")).rows.length>0);
await db.query("select public.lista_ocultar($1,array(select id from privado.productos where comprado_en is null),true)",[clave]);
assert.equal((await db.query('select count(*)::int n from privado.productos where oculto and comprado_en is null')).rows[0].n,0);
// Límite de cambios por minuto
await assert.rejects((async()=>{for(let i=0;i<125;i++)await db.query('select public.lista_borrar($1,gen_random_uuid())',['otra'])})(),e=>e.code==='PT429');
// Cambiar el enlace deja sin efecto la clave anterior y conserva la lista
const nueva=(await db.query(fs.readFileSync('base-de-datos/cambiar-enlace.sql','utf8'))).rows[0].final_del_enlace.slice(7);
await assert.rejects(db.query('select public.lista_ver($1)',[clave]),e=>e.code==='P0002');
assert((await db.query('select public.lista_ver($1) v',[nueva])).rows[0].v.productos.length>0);
await db.query("update privado.listas set clave_hash=sha256(convert_to($1,'UTF8')) where id=1",[clave]);
// Computador
const D=await tel(true);await D.p.goto(u);await D.p.click('#ajustes .chip:has-text("Beto")');await D.p.click('#agregar summary:has-text("Farmacia")');await D.p.waitForTimeout(300);await D.p.screenshot({path:'pruebas/capturas/11.png'});
await D.p.click('#texto');await D.p.keyboard.type('sal');await D.p.screenshot({path:'pruebas/capturas/12.png'});
for (const [q,w] of [[A,393],[D,1366]]) assert(await q.p.evaluate(()=>document.documentElement.scrollWidth)<=w);
assert(await A.p.$eval('#lista li',l=>l.offsetHeight)<90);
assert.equal(await D.p.$eval('#lista .nombre',e=>getComputedStyle(e).fontSize),'18px');
// Dentro de otra página no se muestra
const E=await D.c.newPage();await E.setContent('<iframe src="http://localhost:8123/"></iframe>').catch(()=>{});await E.waitForTimeout(500);assert.equal(await E.frames()[1].locator('header').count(),0);
errores.splice(0,errores.length,...errores.filter(e=>!/dentro de otra/.test(e)));
assert.deepEqual(errores,[]);console.log('TODO OK');await br.close();process.exit(0);
