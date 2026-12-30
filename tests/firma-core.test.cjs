const {test}=require('node:test');
const assert=require('node:assert/strict');
const F=require('../firma-core.js');
const fs=require('node:fs');
const {join}=require('node:path');
test('private capability has 256 random bits and never uses document identifier',()=>{
 const a=F.token(),b=F.token();assert.ok(F.validToken(a));assert.equal(a.length,64);assert.notEqual(a,b);assert.equal(F.validToken('document-123'),false);
});
test('frozen PDF must match the server SHA-256',async()=>{
 const bytes=new TextEncoder().encode('%PDF-1.7 synthetic');
 const pdf=F.to64(bytes),pdf_hash=await F.digest(bytes);
 assert.deepEqual(await F.checkPdf({pdf,pdf_hash}),bytes);
 await assert.rejects(F.checkPdf({pdf,pdf_hash:'f'.repeat(64)}),/verificar/);
 await assert.rejects(F.checkPdf({pdf:F.to64(new TextEncoder().encode('not a pdf')),pdf_hash}),/verificar/);
});
test('public endpoint only exposes token read and accept, owner operations authenticated',()=>{
 const sql=fs.readFileSync(join(__dirname,'..','supabase','migrations','20261229115716_parte_firma_remota_opcional.sql'),'utf8');
 assert.match(sql,/alter table parte_firma_private\.solicitudes enable row level security/i);
 assert.match(sql,/revoke all on parte_firma_private\.solicitudes from public, anon, authenticated/i);
 assert.match(sql,/public\.parte_firma_status\(text\[\]\),public\.parte_firma_get\(uuid\),public\.parte_firma_cancel\(uuid\) to authenticated/);
 assert.match(sql,/public\.parte_firma_accept\(text,text,text,text,text\) to anon,authenticated/);
 assert.match(sql,/and pdf_hash=p_pdf_hash and canceled_at is null and expires_at>now\(\) for update/);
 assert.match(sql,/if r.accepted_at is not null then return parte_firma_private\.detalle\(r\);end if/);
 assert.match(sql,/p_dni text default null/);
});
test('the frozen original is verified before adding the signature, box identification fails closed',()=>{
 const source=fs.readFileSync(join(__dirname,'..','firma-core.js'),'utf8');
 assert.match(source,/const bytes=await checkPdf\(detail\)/);
 assert.match(source,/getProducer\(\)!=='jsPDF 2\.5\.1'/);
 assert.match(source,/found.length===1\?found\[0\]:null/);
 assert.match(source,/await putSignatureInBox\(doc,box,detail,normal,png,ink\)/);
 assert.match(source,/if\(!box\)return/);
 assert.deepEqual(F.fitNameLines('Lucía García',30,s=>s.length),['Lucía García']);
 const name=F.fitNameLines('A'.repeat(120),30,s=>s.length);
 assert.equal(name.length,2);assert.ok(name[1].endsWith('(ver anexo)'));assert.ok(name.every(l=>l.length<=30));
});
