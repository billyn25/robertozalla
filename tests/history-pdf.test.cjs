const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const s=app.indexOf('  async function exportSavedDocumentPdf('),fn=app.slice(s,app.indexOf('\n  }',s)+4);

async function simulate({visible=true,loseAccess=false,legacy=false,mobile=false}={}){
 const run=Function('visible','loseAccess','legacy','mobile',`
 let historyPdfInProgress=false;
 const record={id:'saved',companyId:'A',fields:{documentType:'Presupuesto',documentNumber:'091226-01',documentDate:'2026-12-09',clientName:'Saved client',subtotalAmount:'10,00',vatPercent:'21',grandTotalAmount:'12,10'},items:[{qty:'1',concept:'Saved line',price:'10,00'}],signatures:{clientSignature:'old-signature'},issuerSnapshot:legacy?undefined:{id:'A',name:'Old issuer'}};
 const state={documents:[record],companies:[{id:'A',name:'Changed issuer'}],currentDocumentId:'draft',dirty:true,automaticNumber:'091226-02',exportingPdf:false,counters:{A:1}};
 const original=JSON.stringify(state); let saved=null,rendered=null,notes=[],opened=false,closed=false,pdfFile=null,pdfUrl='',pdfSourceId=null;
 const originalIssuer=r=>r.issuerSnapshot,canViewDocumentRecord=()=>visible,parseLegacyNumber=v=>Number(v.replace(',','.')),slugify=s=>s.replace(/ /g,'_');
 const window={jspdf:{jsPDF:class{autoTable(){} save(name){saved=name} output(){return new Blob(['PDF'])}}},matchMedia:()=>({matches:mobile})},navigator={userAgent:mobile?'iPhone':'desktop',platform:'',maxTouchPoints:0};
 const button={disabled:false,setAttribute(){},removeAttribute(){}},pdfShare={},pdfDownload={},pdfLink={},pdfModal={},els={documentsModal:{}},document={getElementById:()=>({})};
 const buildVectorPdf=async(doc,data,company)=>{rendered={data,company};if(loseAccess)visible=false;};
 const showToast=(msg,type)=>notes.push({msg,type}),openModal=()=>opened=true,closeModal=()=>closed=true;
 ${fn}
 return exportSavedDocumentPdf('saved',button).then(()=>({saved,rendered,notes,opened,closed,pdfSourceId,stateUnchanged:original===JSON.stringify(state),buttonDisabled:button.disabled}));
 `);
 return run(visible,loseAccess,legacy,mobile);
}

test('history PDF uses saved issuer, values and signatures, leaves dirty editor and all records untouched',async()=>{
 const out=await simulate();assert.match(out.saved,/Old_issuer.*091226-01/);
 assert.equal(out.rendered.company.name,'Old issuer');assert.equal(out.rendered.data.fields.grandTotalAmount,'12,10');assert.equal(out.rendered.data.signatures.clientSignature,'old-signature');
 assert.equal(out.stateUnchanged,true);assert.equal(out.buttonDisabled,false);
});
test('history PDF denies hidden records and losing access during generation',async()=>{
 const hidden=await simulate({visible:false});assert.equal(hidden.rendered,null);assert.equal(hidden.saved,null);
 const lost=await simulate({loseAccess:true});assert.equal(lost.saved,null);assert.equal(lost.stateUnchanged,true);assert.equal(lost.notes.at(-1).type,'error');
});
test('legacy PDF preserves stored total with legacy VAT display and mobile action uses saved doc ID',async()=>{
 const old=await simulate({legacy:true});assert.equal(old.rendered.company.name,'Changed issuer');assert.equal(old.rendered.data.fields._legacyVatAmount,2.1);
 const mobile=await simulate({mobile:true});assert.equal(mobile.opened,true);assert.equal(mobile.closed,true);assert.equal(mobile.pdfSourceId,'saved');assert.equal(mobile.stateUnchanged,true);
});
