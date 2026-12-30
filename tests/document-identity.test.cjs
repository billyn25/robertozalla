const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const functions = ["documentDayCode","companyNumberKey","nextDocumentNumber","refreshAutomaticNumber","commitDocumentNumber","switchDocumentCompany","documentChangeFingerprint","shouldEnrollEditedDocument","saveCurrentDocument","duplicateEditingCompany","deleteEditingCompany","saveCompanyFromEditor"].map(name => {
 const start = app.indexOf('  function '+name+'(');
 assert.ok(start >= 0, name);
 return app.slice(start, app.indexOf('\n  }', start)+4);
}).join('\n');

test('company switches and saves preserve individual document identities', () => {
 const actual = Function("const fields={documentNumber:{value:\"081226-01\"},bankAccount:{value:\"A-default\"},clientName:{value:\"A original\"}};\nconst state={activeCompanyId:\"A\",currentDocumentId:\"A1\",companies:[{id:\"A\",iban:\"A-default\",name:\"Company A\"},{id:\"B\",iban:\"B-default\",name:\"Company B\"}],counters:{},documents:[{id:\"A1\",companyId:\"A\",createdAt:\"old-a\",fields:{documentNumber:\"081226-01\",clientName:\"A original\"}},{id:\"B1\",companyId:\"B\",createdAt:\"old-b\",fields:{documentNumber:\"081226-01\",clientName:\"B original\"}}],editingCompanyId:null};\nlet recoverPdfDraft=false;const clearPdfReturnRecovery=()=>{};const STORAGE={}; const notes=[]; let num=0; const els={companySelect:{value:\"B\"},documentForm:{elements:{namedItem:n=>fields[n]},querySelector:()=>fields.documentNumber},companyForm:{elements:{name:{focus(){}}}}};\nconst currentDocumentAccessible=()=>true;const validateNumericFields=()=>true,getActiveCompany=()=>state.companies.find(c=>c.id===state.activeCompanyId),getDocumentCompany=getActiveCompany,snapshotIssuer=c=>({...c}); const notifyCloudChange=()=>{},canDeleteInCloud=()=>true; const showToast=(msg,type)=>notes.push({msg,type}),setStorageItem=()=>{},workProfileForCompany=()=>0,clearWorkTypeChecks=()=>{},renderCompanyHeader=()=>{},markDirty=()=>{},formatAllMoneyFields=()=>{},calculateTotals=()=>{},saveJSON=()=>true,saveDraftNow=()=>{},updateDraftStatus=()=>{},makeId=(prefix)=>prefix+'-'+(++num),renderCompanySelect=()=>{},renderCompanyList=()=>{},editCompany=id=>state.editingCompanyId=id,persistCompanies=()=>{},normalizeCompany=c=>c,confirm=()=>true,BUILT_IN_COMPANY_IDS=new Set();\nlet formEntries={}; const FormData=function(){this.get=k=>formEntries[k]||\"\"};\nconst Date=class extends globalThis.Date { constructor(...args){super(...(args.length?args:[\"2026-12-08T12:00:00Z\"]))}};\nconst serializeDocument=()=>({companyId:state.activeCompanyId,fields:{documentNumber:fields.documentNumber.value,clientName:fields.clientName.value}});\n" + functions + "\nconst expect=(condition,msg)=>{if(!condition)throw Error(msg)};\nconst byId=id=>state.documents.find(d=>d.id===id);\nconst originalA=JSON.stringify(byId(\"A1\")), originalB=JSON.stringify(byId(\"B1\"));\n// Saved A copied to B: its number is allocated from B's own history.\nswitchDocumentCompany(\"B\"); expect(state.currentDocumentId===null,\"copy cleared ID\"); expect(fields.documentNumber.value===\"081226-02\",\"copy new number\"); expect(fields.bankAccount.value===\"B-default\",\"company default bank changed\");\nsaveCurrentDocument(); expect(state.documents.length===3,\"copy saved independently\");expect(JSON.stringify(byId(\"A1\"))===originalA,\"A preserved\");expect(JSON.stringify(byId(\"B1\"))===originalB,\"B preserved\");\nconst copyId=state.currentDocumentId;\nfields.clientName.value=\"B edited copy\";saveCurrentDocument();expect(state.documents.length===3,\"same ID edit does not duplicate\");expect(byId(copyId).fields.clientName===\"B edited copy\",\"updated own ID\");\nfields.documentNumber.value=\"081226-01\";saveCurrentDocument();expect(byId(copyId).fields.documentNumber===\"081226-02\",\"existing renumber collision refused\");expect(notes.at(-1).type===\"error\",\"collision toast\");\nstate.currentDocumentId=null;saveCurrentDocument();expect(state.documents.length===3,\"manual collision new refused\");expect(JSON.stringify(byId(\"B1\"))===originalB,\"B unaffected\");\nfields.documentNumber.value=\"MANUAL-123\";saveCurrentDocument();expect(state.documents.length===4,\"new unique manual number saved\");\nconst uniqueId=state.currentDocumentId;state.activeCompanyId=\"A\";saveCurrentDocument();expect(byId(uniqueId).companyId===\"B\",\"mismatched company refused\");\nstate.currentDocumentId=\"A1\";state.activeCompanyId=\"A\";fields.documentNumber.value=\"081226-01\";\nformEntries={companyId:\"B\",name:\"Company B updated\",iban:\"B-default\"};saveCompanyFromEditor({preventDefault(){}});expect(state.currentDocumentId===null&&state.activeCompanyId===\"B\"&&fields.documentNumber.value===\"081226-03\",\"manager saving different company allocates copy\");\nstate.currentDocumentId=\"B1\";fields.documentNumber.value=\"081226-01\";state.activeCompanyId=\"B\";state.editingCompanyId=\"B\";duplicateEditingCompany();expect(state.currentDocumentId===null&&fields.documentNumber.value===\"081226-01\",\"duplicate company new sequence\");\nconst duplicateCompanyId=state.activeCompanyId;state.editingCompanyId=duplicateCompanyId;deleteEditingCompany();expect(state.activeCompanyId===\"A\"&&fields.documentNumber.value===\"081226-02\",\"deleting blank company reassigns sequence\");\n// Existing historical duplicate records stay unchanged when current number is unchanged.\nstate.documents.push({id:\"historical\",companyId:\"A\",fields:{documentNumber:\"081226-01\",clientName:\"History\"}});\nstate.currentDocumentId=\"A1\";state.activeCompanyId=\"A\";fields.documentNumber.value=\"081226-01\";fields.clientName.value=\"A updated\";\nsaveCurrentDocument();expect(byId(\"historical\").fields.clientName===\"History\",\"historical duplicate preserved\");expect(byId(\"A1\").createdAt===\"old-a\",\"original createdAt preserved\");expect(byId(\"A1\").fields.documentNumber===\"081226-01\",\"original number preserved\");expect(byId(\"A1\").fields.clientName===\"A updated\",\"editing historical existing works\");\nreturn {ok:true,cases:12,records:state.documents.length,notes:notes.slice(-8)};")();
 assert.equal(actual.ok, true);
});

test('every user-facing company switch uses the shared identity guard', () => {
 assert.match(app, /els\.companySelect\.addEventListener\('change', \(\) => switchDocumentCompany\(els\.companySelect\.value\)\)/);
 assert.match(app, /state\.editingCompanyId = id;\s+switchDocumentCompany\(id\)/);
 assert.match(app, /state\.companies\.push\(copy\);\s+switchDocumentCompany\(copy\.id\)/);
 assert.match(app, /switchDocumentCompany\(nextCompany\.id\)/);
});


test('carpintería is available only for RFG, fits the existing compact PDF grid, and migrates only factory slogans',()=>{
 const head=app.slice(app.indexOf('  const ANTENNA_DEFAULT_SLOGAN'),app.indexOf('  const BUILT_IN_COMPANY_IDS'));
 const pick=name=>{const start=app.indexOf('  function '+name+'(');return app.slice(start,app.indexOf('\n  }',start)+4)};
 const evaluate=Function('state',head+'\nconst normalizeCompany=x=>({...x});\n'+pick('ensureBuiltInCompanies')+'\n'+pick('workTypesForCompany')+'\nensureBuiltInCompanies();return {companies:state.companies, rfg:workTypesForCompany("company-rfg-servicios"), rapid:workTypesForCompany("company-antenas-rapid"), electronics:workTypesForCompany("company-abaso-electronica")};');
 const factory={id:'company-rfg-servicios',slogan:'Reformas integrales · Tejados y canalones · Pintura · Albañilería · Fontanería · Electricidad · Climatización',phone:'123',owner:'Personal'};
 const r=evaluate({companies:[{...factory}]});
 const updated=r.companies.find(c=>c.id===factory.id);
 assert.match(updated.slogan,/ · Carpintería$/);assert.equal(updated.phone,'123');assert.equal(updated.owner,'Personal');
 assert.ok(r.rfg.some(([key,label])=>key==='workCarpentry'&&label==='Carpintería'));
 assert.equal(r.rfg.length,14);assert.equal(Math.ceil(r.rfg.length/3),5);
 assert.ok(![...r.rapid,...r.electronics].some(([key])=>key==='workCarpentry'));
 assert.equal(evaluate({companies:[{...factory,slogan:'Mi eslogan personalizado'}]}).companies.find(c=>c.id===factory.id).slogan,'Mi eslogan personalizado');
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.match(html,/<label hidden><input type="checkbox" name="workCarpentry"><span>Carpintería<\/span><\/label>/);
});

test('RFG PDF label text stays within each checkbox cell without increasing compact grid height',()=>{
 const start=app.indexOf('  function vGroup('), fn=app.slice(start,app.indexOf('\n  }',start)+4);
 const render=Function('items',`const drawn=[]; let currentSize=0;const doc={setFont(){},setFontSize(s){currentSize=s},getTextWidth(text){return text.length*currentSize*.3}};
 const vBox=()=>{},vLabel=()=>{},vCheck=()=>{},vText=(doc,text,x,y,size)=>drawn.push({text,x,y,size,width:text.length*size*.3});
 ${fn}
 return {height:vGroup(doc,100,30,95,'Tipo de trabajo',items,{},true),drawn};`);
 const source=app.slice(app.indexOf('  const RFG_RENOVATION_WORK_TYPES'),app.indexOf('  const ELECTRONICS_WORK_TYPES'));
 const items=Function(source+';return RFG_WORK_TYPES;')();
 const result=render(items);assert.equal(result.height,22.9);assert.equal(result.drawn.length,14);
 for (const [i,label] of result.drawn.entries()) {
  const col=i%3, cellEnd=100+2.5+(col+1)*((95-4)/3);
  assert.ok(label.x+label.width<=cellEnd-1.19,label.text);
  assert.ok(label.y<30+22.9,label.text);
 }
});

test('legacy eligibility needs meaningful form changes, not recovery, formatting or empty rows',()=>{
 const pick=name=>{const start=app.indexOf('  function '+name+'(');return app.slice(start,app.indexOf('\n  }',start)+4)};
 const f=Function(pick('parseLocalizedNumber')+'\nconst parseNumber=v=>parseLocalizedNumber(v),parseQuantity=v=>parseLocalizedNumber(v,true);\n'+pick('documentChangeFingerprint')+'\n'+pick('shouldEnrollEditedDocument')+'\nreturn {documentChangeFingerprint,shouldEnrollEditedDocument};')();
 const old={id:'old',companyId:'A',fields:{documentNumber:'old-01',clientName:'Original',vatPercent:'21',grandTotalAmount:'10,00'},items:[{qty:'1,250',concept:'Cable',price:'8,00',amount:'10,00'}],signatures:{clientSignature:'old-signature'}};
 const baseline=f.documentChangeFingerprint(old);
 const same=structuredClone(old);same.updatedAt='today';same.items[0].price='8';same.items[0].qty='1,25';same.items.push({qty:'',concept:'',price:'',amount:''});same.fields.workCarpentry=false;
 assert.equal(f.shouldEnrollEditedDocument(old,same,true,baseline,false),false);
 const edited=structuredClone(same);edited.fields.clientName='Updated';
 assert.equal(f.shouldEnrollEditedDocument(old,edited,false,baseline,false),false);
 assert.equal(f.shouldEnrollEditedDocument(old,edited,true,baseline,false),true);
 const signatures=structuredClone(same);signatures.signatures.clientSignature='new signature';
 assert.equal(f.shouldEnrollEditedDocument(old,signatures,true,baseline,false),false);
 assert.equal(f.shouldEnrollEditedDocument(old,signatures,true,baseline,true),true);
 assert.match(app,/if \(savedLocally\) \{\s+if \(enrollEdited\) cloudSync\.enrollEditedDocument\(state\.currentDocumentId\)/);
 assert.match(app,/state\.savedEditBaseline = documentId \? documentChangeFingerprint\(serializeDocument\(\)\) : null/);
});

test('toolbar text alternatives and modal PDF overlay protection are available',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 for(const [id,text] of [['newDocumentBtn','Nueva hoja'],['documentsBtn','Mis documentos'],['saveDocumentBtn','Guardar documento']]){
  const tag=html.match(new RegExp('<button[^>]*id="'+id+'"[^>]*>'))?.[0];
  assert.ok(tag);assert.ok(tag.includes('aria-label="'+text+'"'));assert.ok(tag.includes('title="'+text+'"'));
 }
 assert.match(html,/id="documentSearch"[^>]*aria-label="Buscar por cliente, número, fecha o empresa"/);
 assert.match(app,/els\.companySelect\.title = nextCompany\?\.name \|\| ''/);
 assert.match(app,/els\.companySelect\.title = state\.companies\.find\(company => company\.id === current\)\?\.name/);
 const styles=fs.readFileSync(path.join(__dirname,'..','styles.css'),'utf8');
 assert.match(styles,/body\.modal-open #mobilePdfFab,\s*body:has\(#parteCloudPanel\[open\]\) #mobilePdfFab\s*\{\s*display: none !important/);
});

test('company folders contain only visible records, sort companies and newest documents',()=>{
 const start=app.indexOf('  function groupVisibleDocuments('),source=app.slice(start,app.indexOf('\n  }',start)+4);
 const group=Function(source+';return groupVisibleDocuments;')();
 const records=[{id:'oldA',companyId:'A',name:'Zalla',updatedAt:'2026-01-01'},{id:'private',companyId:'X',name:'Secret',updatedAt:'2026-01-03'},{id:'newA',companyId:'A',name:'Zalla',updatedAt:'2026-01-05'},{id:'B',companyId:'B',name:'Abaso',updatedAt:'2026-01-02'}];
 const groups=group(records,r=>r.id!=='private',r=>r.name);
 assert.deepEqual(groups.map(g=>g.name),['Abaso','Zalla']);
 assert.deepEqual(groups.map(g=>g.documents.map(d=>d.id)),[['B'],['newA','oldA']]);
 assert.equal(records.length,4);
 assert.match(app,/\!documentData \|\| \!canViewDocumentRecord\(documentData\)/);
 assert.match(app,/filtered\.length\} de \$\{visible\.length\}/);
});
test('loss of session conceals active cloud editor and suspends dirty draft rather than erasing it',()=>{
 const pick=name=>{const start=app.indexOf('  function '+name+'(');return app.slice(start,app.indexOf('\n  }',start)+4)};
 const simulate=Function('dirty',`const saved={id:'cloud',companyId:'A',fields:{documentNumber:'123',clientName:'Old'},signatures:{clientSignature:'original'}};
 const state={documents:[saved],currentDocumentId:'cloud',activeCompanyId:'A',dirty,signatureEdited:false,savedEditBaseline:'baseline'};
 let recoverPdfDraft=true,pdfUrl='blob:private',pdfFile={},pdfSourceId='cloud';let suspended=null,blanked=false,revoke=false;
 const currentDocumentAccessible=()=>false,canViewDocumentRecord=()=>false, serializeDocument=()=>({fields:{documentNumber:'123',clientName:'Edited'},signatures:{clientSignature:''}});
 const suspendPrivateCloudDraft=x=>suspended=structuredClone(x),clearPdfReturnRecovery=()=>{},URL={revokeObjectURL:()=>revoke=true};
 const pdfLink={removeAttribute(){}},pdfDownload={removeAttribute(){}},pdfModal={classList:{contains:()=>false}};
 const els={documentsModal:{classList:{contains:()=>false}}};
 const firmaEl=()=>({classList:{contains:()=>false}}),firmaChoice=null,cloudSync={},refreshFirmaAlerts=()=>{};
 const makeBlankDocument=()=>({fields:{documentNumber:'next'}}),hydrateDocument=(doc,id)=>{blanked=true;state.currentDocumentId=id;state.dirty=false;};
 const saveDraftNow=()=>{};
 ${pick('clearPrivatePdfOutput')}
 ${pick('refreshDocumentVisibility')}
 refreshDocumentVisibility();return {suspended,blanked,revoke,id:state.currentDocumentId,documents:state.documents};`);
 const active=simulate(true);assert.equal(active.blanked,true);assert.equal(active.id,null);assert.equal(active.revoke,true);assert.equal(active.suspended.data.fields.clientName,'Edited');assert.equal(active.suspended.data.signatures.clientSignature,'original');assert.deepEqual(active.documents.map(d=>d.id),['cloud']);
 const clean=simulate(false);assert.equal(clean.blanked,true);assert.equal(clean.suspended,null);assert.deepEqual(clean.documents.map(d=>d.id),['cloud']);
 assert.match(app,/if \(!currentDocumentAccessible\(\)\)/);
 assert.match(app,/if \(!currentDocumentAccessible\(identitySnapshot.currentDocumentId\)\) throw Error/);
});

test('a private signature still loading cannot redraw after the sheet is cleared',()=>{
 const start=app.indexOf('  class SignaturePad'),end=app.indexOf('  function forceTopOnEntry',start);
 const result=Function(`let pending,draws=0;const Image=class {set src(value){pending=this;}};
 ${app.slice(start,end)}
 const pad=Object.create(SignaturePad.prototype);pad.canvas={width:100,height:50};pad.ctx={clearRect(){},drawImage(){draws++}};
 pad.load('private-image');pad.clear(false);pending.onload();return {draws,empty:pad.empty};`)();
 assert.deepEqual(result,{draws:0,empty:true});
});

test('mobile save and PDF share compact floating group without changing save or PDF handlers',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.match(html,/<div class="mobile-document-actions screen-only"[^>]*>[\s\S]*?id="mobileSaveFab"[^>]*aria-label="Guardar documento"[\s\S]*?id="mobilePdfFab"[^>]*aria-label="Generar PDF"[\s\S]*?<\/div>/);
 assert.match(app,/mobileSaveFab\.addEventListener\('click', saveCurrentDocument\)/);
 assert.match(app,/els\.saveDocumentBtn\.addEventListener\('click', saveCurrentDocument\)/);
 assert.match(app,/mobilePdfFab\.addEventListener\('click', async \(event\) =>/);
 const css=fs.readFileSync(path.join(__dirname,'..','styles.css'),'utf8');
 assert.match(css,/body\.modal-open \.mobile-document-actions,\s*body:has\(#parteCloudPanel\[open\]\) \.mobile-document-actions \{display:none!important;\}/);
 assert.match(css,/\.mobile-document-actions #mobileSaveFab,[\s\S]*?height:44px/);
 assert.match(css,/@media screen and \(max-width:760px\)[\s\S]*?#saveDocumentBtn \{display:none!important;\}/);
 const cloudCss=fs.readFileSync(path.join(__dirname,'..','cloud-sync.css'),'utf8');
 assert.match(cloudCss,/\.appbar\.has-cloud-sync \{ grid-template-columns: minmax\(0, 1fr\) repeat\(4, 36px\)/);
 assert.match(cloudCss,/grid-column: 5 !important/);
});

test('new automatic number advances after durable save and reload, cloud reservation refreshes only new suggestions',()=>{
 const pick=name=>{const start=app.indexOf('  function '+name+'('); return app.slice(start,app.indexOf('\n  }',start)+4)};
 const run=Function(`const Date=class extends globalThis.Date{constructor(...args){super(...(args.length?args:['2026-12-09T12:00:00Z']))}};
 const field={value:''},state={activeCompanyId:'A',automaticNumber:null,currentDocumentId:null,documents:[],counters:{},dirty:false};
 const els={documentForm:{elements:{namedItem:()=>field},querySelector:()=>field}};
 let recoverPdfDraft=true;const clearPdfReturnRecovery=()=>{};const STORAGE={documents:'docs',counters:'counters'},persisted={},notes=[];let fail=false,num=0;
 const saveJSON=(key,value)=>{if(fail)return false;persisted[key]=JSON.stringify(value);return true};
 const currentDocumentAccessible=()=>true,validateNumericFields=()=>true,formatAllMoneyFields=()=>{},calculateTotals=()=>{},serializeDocument=()=>({companyId:'A',fields:{documentNumber:field.value}}),makeId=()=>String(++num),snapshotIssuer=()=>({}),getActiveCompany=()=>({}),shouldEnrollEditedDocument=()=>false,notifyCloudChange=()=>{},documentChangeFingerprint=()=>'',saveDraftNow=()=>{},updateDraftStatus=()=>{},showToast=(msg,type)=>notes.push({msg,type});
 ${['documentDayCode','companyNumberKey','nextDocumentNumber','refreshAutomaticNumber','commitDocumentNumber','saveCurrentDocument'].map(pick).join('\n')}
 function blank(){state.currentDocumentId=null;state.automaticNumber=field.value=nextDocumentNumber('A');}
 blank();saveCurrentDocument();const saved=JSON.parse(persisted.docs);state.documents=JSON.parse(persisted.docs);state.counters=JSON.parse(persisted.counters);blank();const next=field.value;
 state.counters['A:091226']=5;refreshAutomaticNumber();const pulled=field.value;
 state.automaticNumber=null;field.value='MANUAL';state.counters['A:091226']=8;refreshAutomaticNumber();const manual=field.value;
 state.currentDocumentId=saved[0].id;field.value=saved[0].fields.documentNumber;refreshAutomaticNumber();const recovered=field.value;
 blank();fail=true;saveCurrentDocument();return {saved,next,pulled,manual,recovered,id:state.currentDocumentId,documents:state.documents,dirty:state.dirty,error:notes.at(-1).type};
 `)();
 assert.equal(run.next,'091226-02');assert.equal(run.pulled,'091226-06');assert.equal(run.manual,'MANUAL');assert.equal(run.recovered,'091226-01');assert.equal(run.id,null);assert.deepEqual(run.documents,run.saved);assert.equal(run.dirty,true);assert.equal(run.error,'error');
});
