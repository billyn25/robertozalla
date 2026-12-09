const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Core=require('../cloud-sync-core.js');
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
function extract(name, async=false) {
  const start=app.indexOf('  '+(async?'async ':'')+'function '+name+'(');
  assert.ok(start>=0,name);
  return app.slice(start,app.indexOf('\n  }',start)+4);
}
const numberFunctions=['parseLocalizedNumber','parseNumber','parseQuantity','numericInputValue','formatMoney','formatUnitPrice','formatMoneyField','validateNumericFields','recalculateLine','calculateTotals'].map(name=>extract(name)).join('\n');
function numberHarness() {
  return Function(numberFunctions+`
    const moneyFormatter=new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2});
    const unitPriceFormatter=new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:6});
    const field=(value='',name='')=>({value,dataset:{field:name},classList:{remove(){}},setCustomValidity(message){this.validity=message},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},focus(){}});
    const row=(qty,price)=>{const fields={qty:field(qty,'qty'),price:field(price,'price'),amount:field('','amount')};return {fields,dataset:{amountManual:'false'},querySelector(sel){return fields[sel.match(/data-field="(.*?)"/)[1]]}}};
    const rows=[row('1,250','8'),row('2,5','12,40')];
    const amounts={materialsAmount:field(''),laborAmount:field(''),travelAmount:field('15'),extraAmount:field('')};
    const state={subtotalMode:'combined',grandTotalMode:'auto'};
    const els={itemsBody:{querySelectorAll:()=>rows},subtotalAmount:field(),vatPercent:field('21'),vatAmount:{},grandTotalAmount:field(),subtotalMode:{},grandTotalMode:{}};
    els.vatPercent.id='vatPercent';
    const document={getElementById:id=>amounts[id],querySelectorAll:selector=>selector.startsWith('#itemsBody')?rows.flatMap(row=>Object.values(row.fields)):[...Object.values(amounts),els.subtotalAmount,els.vatPercent,els.grandTotalAmount]};
    const toggleRowDataClass=()=>{},showToast=()=>{};
    return {rows,els,recalculateLine,calculateTotals,parseNumber,parseQuantity,formatMoneyField,validateNumericFields};
  `)();
}
test('customer fixture: decimal metre quantities, exact subtotal, VAT and total',()=>{
 const h=numberHarness();
 h.rows.forEach(row=>h.recalculateLine(row));h.calculateTotals();
 assert.equal(h.rows[0].fields.amount.value,'10,00');
 assert.equal(h.rows[1].fields.amount.value,'31,00');
 assert.equal(h.els.subtotalAmount.value,'56,00');
 assert.equal(h.els.vatAmount.textContent,'11,76 €');
 assert.equal(h.els.grandTotalAmount.value,'67,76');
 assert.equal(h.validateNumericFields(),true);
});
test('strict Spanish decimals, thousands and malformed input; unit prices preserve precision',()=>{
 const h=numberHarness();
 assert.equal(h.parseQuantity('1,250'),1.25);assert.equal(h.parseQuantity('1.250'),1.25);
 assert.equal(h.parseQuantity('-0,123'),-.123);assert.equal(h.parseNumber('1.234,56'),1234.56);
 assert.equal(h.parseNumber('1,234.56'),1234.56);assert.equal(h.parseNumber('1.234'),1234);
 assert.equal(h.parseNumber('1,234'),1.234);
 for(const invalid of ['12a34','1..2','1,2,3','1.2,3','-','€'])assert.ok(Number.isNaN(h.parseNumber(invalid)),invalid);
 const row=h.rows[0];row.fields.qty.value='10';row.fields.price.value='1,234';h.formatMoneyField(row.fields.price);h.recalculateLine(row);
 assert.equal(row.fields.price.value,'1,234');assert.equal(row.fields.amount.value,'12,34');
 row.fields.qty.value='12a34';h.recalculateLine(row);assert.equal(row.fields.amount.value,'');
 assert.equal(row.fields.qty['aria-invalid'],'true');assert.equal(h.validateNumericFields(),false);
 row.fields.qty.value='2,5';h.recalculateLine(row);assert.equal(row.fields.qty['aria-invalid'],undefined);assert.equal(h.validateNumericFields(),true);
});
test('issuer snapshot preserves name, legal details, original contacts and logo; legacy not invented',()=>{
 const f=['companyContacts','snapshotIssuer','originalIssuer','getActiveCompany','getDocumentCompany'].map(name=>extract(name)).join('\n');
 const result=Function(f+`
 const state={activeCompanyId:'A',currentDocumentId:null,companies:[{id:'A',name:'Original',phone:'old-phone',email:'old@example.invalid',iban:'old-bank',taxId:'old-tax',address:'old-address',logo:'data:image/png;base64,synthetic'}],documents:[]};
 const original=snapshotIssuer(getActiveCompany());
 state.documents=[{id:'D1',companyId:'A',issuerSnapshot:original},{id:'D2',companyId:'A'}];
 state.companies[0]={...state.companies[0],name:'New company',phone:'new-phone',iban:'new-bank'};
 state.currentDocumentId='D1';const reopened=getDocumentCompany();
 state.currentDocumentId='D2';const legacy=getDocumentCompany();
 state.currentDocumentId=null;const copy=getDocumentCompany();
 return {original,reopened,legacy,copy,records:state.documents};
 `)();
 assert.equal(result.reopened.name,'Original');assert.equal(result.reopened.iban,'old-bank');
 assert.deepEqual(result.reopened.contactSnapshot,['old-phone','old@example.invalid']);
 assert.equal(result.reopened.logo,'data:image/png;base64,synthetic');
 assert.equal(result.legacy.name,'New company');assert.equal(result.copy.name,'New company');
 assert.equal(result.records[1].issuerSnapshot,undefined);
});
test('history icon only confirms exact acknowledged document, old excluded IDs remain local',async()=>{
 const doc={id:'D1',companyId:'A',fields:{documentNumber:'01'}};
 const meta=Core.emptyMetadata();meta.ownerId='owner';meta.excludedDocumentIds=['old'];
 const hash=async record=>Core.canonical(record);
 assert.equal(await Core.documentSyncStatus(null,doc,hash),'local');
 assert.equal(await Core.documentSyncStatus(meta,{...doc,id:'old'},hash),'local');
 assert.equal(await Core.documentSyncStatus(meta,doc,hash),'pending');
 meta.baselines['document:D1']={revision:1,hash:await hash(doc),deleted:false};
 assert.equal(await Core.documentSyncStatus(meta,doc,hash),'synced');
 assert.equal(await Core.documentSyncStatus(meta,{...doc,fields:{documentNumber:'02'}},hash),'pending');
 meta.baselines['document:D1'].deleted=true;
 assert.equal(await Core.documentSyncStatus(meta,doc,hash),'pending');
});

test('unchanged saved PDF uses persisted amounts and issuer rather than live form/company',async()=>{
 const f=['companyContacts','snapshotIssuer','originalIssuer','getActiveCompany','getDocumentCompany','parseLegacyNumber'].map(name=>extract(name)).join('\n')+'\n'+extract('exportPdf',true);
 const result=await Function(f+`
 const original={id:'A',name:'Original issuer',iban:'old-bank'};
 const stored={id:'D1',companyId:'A',fields:{documentNumber:'091226-01',documentDate:'09/12/2026',subtotalAmount:'56,00',grandTotalAmount:'67,76',vatPercent:'21',documentType:'Presupuesto'},items:[],issuerSnapshot:snapshotIssuer(original)};
 const state={activeCompanyId:'A',currentDocumentId:'D1',dirty:false,exportingPdf:false,companies:[{id:'A',name:'New issuer'}],documents:[stored]};
 const number={value:'091226-01'},date={value:'09/12/2026'},label={textContent:'PDF'};
 const els={documentForm:{querySelector:s=>s.includes('documentNumber')?number:date},itemsBody:{querySelectorAll:()=>[]},pdfBtn:{querySelector:()=>label}};
 const window={jspdf:{jsPDF:class{autoTable(){} save(){}}},matchMedia:()=>({matches:false})},navigator={userAgent:'desktop',platform:'',maxTouchPoints:0};
 let exported,formatted=false;const validateNumericFields=()=>{throw Error('saved data unexpectedly revalidated')},formatAllMoneyFields=()=>{formatted=true},calculateTotals=()=>{formatted=true},
 serializeDocument=()=>({companyId:'A',fields:{subtotalAmount:'999,99'}}),slugify=s=>s,showToast=()=>{},savePdfReturnRecovery=()=>{},saveJSON=()=>{},updateDraftStatus=()=>{},STORAGE={};
 let recoverPdfDraft=false,historyPdfInProgress=false;const currentDocumentAccessible=()=>true;const buildVectorPdf=async(doc,data,company)=>{exported={data,company}};
 return (async()=>{await exportPdf();return{exported,formatted,stored}})();
 `)();
 assert.equal(result.exported.company.name,'Original issuer');
 assert.equal(result.exported.data.fields.subtotalAmount,'56,00');
 assert.equal(result.exported.data.fields.grandTotalAmount,'67,76');
 assert.equal(result.formatted,false);
 assert.deepEqual(result.exported.data,result.stored);
});
