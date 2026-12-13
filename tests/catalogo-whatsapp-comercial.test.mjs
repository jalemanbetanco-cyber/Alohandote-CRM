import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../src/modules/catalog/AvailabilityCatalog.jsx',import.meta.url),'utf8');
test('los botones de interés y renovación tienen el mismo destino comercial',()=>{
 const definitions=source.split(/\r?\n/).filter(line=>/^const (?:COMMERCIAL_PHONE|catalogContactLink) = /.test(line));
 assert.equal(definitions.length,2);
 const example='Hola, me interesa Girasol Suites, Apto 1H, Nueva Bna del 05/02/2027 al 09/02/2027 para 2 huésped(es). Precio final de la propuesta: USD 150,00.';
 const url=new URL(runInNewContext(definitions.join('\n')+'\ncatalogContactLink(example)',{example}));
 assert.equal(url.origin,'https://wa.me');
 assert.equal(url.pathname,'/584248639102');
 assert.equal(url.searchParams.get('text'),example);
 assert.equal((source.match(/href=\{catalogContactLink\(/g)||[]).length,3);
});
test('catálogos nuevos y antiguos no toman un número de un catálogo ni de preferencias locales',()=>{
 assert.doesNotMatch(source,/catalog\.contactPhone|data\.contactPhone|readCatalogContact|saveCatalogContact|\b584146431415\b/);
 assert.equal((source.match(/contactPhone:COMMERCIAL_PHONE/g)||[]).length,3);
 assert.match(source,/WhatsApp comercial<input type="tel" value="0424-8639102" readOnly/);
 assert.match(source,/catalogShareWhatsAppUrl\(shareText\)/);
});
