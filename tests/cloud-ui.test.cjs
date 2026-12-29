const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Core=require('../cloud-sync-core.js');
const source=fs.readFileSync(path.join(__dirname,'..','cloud-sync-ui.js'),'utf8');

function harness({registrationEnabled=true,allowed=true,confirmAction=true,localCompany=null,remoteCompany=null,initialUser=null,sessionGate=null,locationSearch='',locationHash='',localDocuments=[{id:'old-local'}],initialMeta=null,online=true,beforeSignOut=()=>true,importedIds=[],accessGate=null}={}) {
  let profile=localCompany&&structuredClone(localCompany), cloud=remoteCompany&&{owner_id:'userAllowed',kind:'company',entity_id:remoteCompany.id,company_id:remoteCompany.id,payload:structuredClone(remoteCompany),revision:1,deleted_at:null};
  const map=new Map(), writes=new Map(), calls={signup:0,login:0,otp:0,access:0,read:0,write:0,download:0,scrolls:[],focuses:[],signature:0};
  if(initialMeta)writes.set('parte-digital.cloud-sync.v1',JSON.stringify(initialMeta));
  function element(tag='div') {
    return {tag,type:'',dataset:{},children:[],handlers:{},hidden:false,open:false,value:'',checked:false,textContent:'',
      append(...nodes){this.children.push(...nodes)},remove(){},replaceChildren(){this.children=[]},
      setAttribute(name,value){this[name]=value},insertAdjacentElement(_,node){if(node.id)map.set(node.id,node)},querySelectorAll(){return []},
      insertBefore(node,before){this.children.splice(this.children.indexOf(before),0,node);if(node.id)map.set(node.id,node)},
      addEventListener(name,handler){this.handlers[name]=handler},showModal(){this.open=true;this.opens=(this.opens||0)+1},close(){this.open=false},
      click(){if(this.tag==='a')calls.download++},focus(options){calls.focuses.push(options)}
    };
  }
  const ids=['parteCloudState','parteCloudAccount','parteCloudLogin','parteCloudWorkspace','parteCloudConsent',
    'parteCloudModes','parteCloudModeLogin','parteCloudFormTitle','parteCloudEmailLabel','parteCloudPasswordLabel','parteCloudReset','parteCloudBack','parteCloudShowPassword','parteCloudButtonText','parteCloudSync','parteCloudConfirm','parteCloudConflicts','parteCloudEnroll','parteCloudPasswordConfirm','parteCloudLoginSubmit','parteCloudLoginHelp','draftStatus','pdfBtn','newDocumentBtn','documentsBtn','saveDocumentBtn'];
  ids.forEach(id=>map.set(id,element()));const login=map.get('parteCloudLogin');
  const appbar=element('header'), nav=element('nav');
  appbar.classList={values:new Set(),add(value){this.values.add(value)}};
  nav.closest=selector=>selector==='.appbar'?appbar:null;
  nav.children=['newDocumentBtn','documentsBtn','saveDocumentBtn','pdfBtn'].map(id=>map.get(id));
  login.elements={email:element('input'),password:element('input'),passwordConfirm:element('input')};
  const storage={getItem:k=>writes.get(k)??null,setItem:(k,v)=>writes.set(k,v),removeItem:k=>writes.delete(k)};
  const document={head:element('head'),body:element('body'),getElementById:id=>map.get(id),
    querySelector:selector=>selector==='nav.appbar__actions[aria-label="Acciones del documento"]'?nav:null,
    createElement(tag){const node=element(tag);if(tag==='dialog')map.set('panel',node);return node},addEventListener(){}};
  let user=initialUser, authHandler=null;
  const client={
    auth:{
      onAuthStateChange(callback){authHandler=callback},
      async getSession(){if(sessionGate)await sessionGate;return {data:{session:user?{user}:null}}},
      async getUser(){return user?{data:{user}}:{error:new Error('no session')}},
      async signInWithPassword(){calls.login++;user={id:allowed?'userAllowed':'userDenied',email:'dummy@example.invalid'};return {data:{user}}},
      async resetPasswordForEmail(){calls.otp++;return {data:{}}},
      async signUp(){calls.signup++;return {data:{user:{id:'new-user'},session:null}}},
      async signOut(){user=null;return {data:{}}}
    },
    async rpc(name,args){if(name==='parte_sync_can_use'){calls.access++;if(accessGate)await accessGate;return {data:allowed}}if(name.startsWith('parte_firma_')){calls.signature++;return {data:[]}}calls.write++;if(!cloud||args.p_expected_revision!==cloud.revision)throw Error('PARTE_VERSION_CONFLICT');cloud={...cloud,payload:structuredClone(args.p_payload),revision:cloud.revision+1};return {data:cloud}},
    from(){calls.read++;const builder={select(){return builder},eq(){return builder},order(){return builder},async range(){return {data:cloud?[structuredClone(cloud)]:[]}}};return builder}
  };
  const window={
    PARTE_CLOUD_CONFIG:{enabled:true,registrationEnabled,url:'https://synthetic.supabase.co',publishableKey:'sb_publishable_dummy'},
    ParteCloudCore:Core,crypto:globalThis.crypto,supabase:{createClient:()=>client},addEventListener(){},scrollTo(options){calls.scrolls.push(options)}
  };
  const local={beforeSignOut,isCloudCached:id=>importedIds.includes(id),onVisibilityChange(){calls.visibility=(calls.visibility||0)+1},snapshot:()=>({companies:profile?[profile]:[],documents:structuredClone(localDocuments),counters:{}}),list:kind=>kind==='document'?structuredClone(localDocuments):profile?[structuredClone(profile)]:[],get:(kind,id)=>kind==='document'?structuredClone(localDocuments.find(d=>d.id===id)||null):kind==='company'&&profile?.id===id?structuredClone(profile):null,replace(kind,id,expected,payload){if(kind!=='company'||Core.canonical(profile)!==expected)return false;profile=structuredClone(payload);return true}};
  const FakeURL={createObjectURL:()=> 'blob:synthetic',revokeObjectURL:()=>{}};
  new Function('window','document','localStorage','navigator','location','URL','confirm','setTimeout','clearTimeout','setInterval',source)
    (window,document,storage,{onLine:online},{origin:'https://synthetic.example.invalid',pathname:'/',search:locationSearch,hash:locationHash},
      FakeURL,()=>confirmAction,()=>1,()=>{},()=>1);
  const instance=window.ParteCloudUI.mount(local);
  const button=map.get('cloudSyncBtn'),panel=map.get('panel');
  const action=async name=>panel.handlers.click({target:{closest:()=>({dataset:{action:name}})}});
  const submit=async()=>login.handlers.submit({preventDefault(){}});
  return {instance,button,panel,login,action,submit,map,storage,writes,calls,nav,appbar,profile:()=>profile,cloud:()=>cloud,expireSession(){user=null;},emitAuth(event,session){user=session?.user||null;authHandler?.(event,session)}};
}

const ready=()=>new Promise(r=>setImmediate(r));
test('signup explicitly sends no records; minimum eight characters',async()=>{
 const h=harness();await ready();await h.action('enroll');
 h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='short';
 await h.submit();assert.equal(h.calls.signup,0);
 h.login.elements.password.value='eight888';h.login.elements.passwordConfirm.value='eight888';await h.submit();
 assert.equal(h.calls.signup,1);assert.equal(h.calls.login,0);assert.equal(h.calls.read,0);assert.equal(h.calls.write,0);
 assert.equal(h.login.elements.password.value,'');
});
test('unapproved login does not grant access to cloud',async()=>{
 const h=harness({allowed:false});await ready();h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='eight888';
 await h.submit();assert.equal(h.calls.login,1);assert.equal(h.calls.access,1);
 assert.equal(h.calls.read,0);assert.equal(h.calls.write,0);assert.equal(h.storage.getItem('parte-digital.cloud-sync.v1'),null);
});
test('successful login activates automatically without backup prompt, excludes historical local documents',async()=>{
 const h=harness();await ready();h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='eight888';
 await h.submit();assert.equal(h.calls.login,1);assert.equal(h.calls.download,0);
 const meta=JSON.parse(h.storage.getItem('parte-digital.cloud-sync.v1'));assert.equal(meta.ownerId,'userAllowed');assert.deepEqual(meta.excludedDocumentIds,['old-local']);
 assert.equal(h.calls.read,1);assert.equal(h.calls.write,0);
});
test('recover password only after user explicitly requests it',async()=>{
 const h=harness();await ready();await h.action('reset');assert.equal(h.calls.otp,0);
 h.login.elements.email.value='dummy@example.invalid';await h.submit();assert.equal(h.calls.otp,1);assert.equal(h.calls.read,0);
});
test('cloud button placement preserved',()=>{
 const h=harness();assert.equal(h.button['aria-label'],'Nube · Sin sesión');
 assert.deepEqual(h.nav.children,[h.map.get('newDocumentBtn'),h.map.get('documentsBtn'),h.map.get('saveDocumentBtn'),h.button,h.map.get('pdfBtn')]);
});

test('clear screen modes and accessible status labels',async()=>{
 const h=harness();await ready();assert.equal(h.button.dataset.status,'signed-out');
 await h.action('enroll');assert.equal(h.map.get('parteCloudFormTitle').textContent,'Crea tu cuenta');assert.equal(h.map.get('parteCloudPasswordConfirm').hidden,false);
 h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='eight888';h.login.elements.passwordConfirm.value='wrong888';await h.submit();assert.equal(h.calls.signup,0);
 await h.action('login');assert.equal(h.map.get('parteCloudPasswordConfirm').hidden,true);assert.equal(h.map.get('parteCloudLoginSubmit').textContent,'Iniciar sesión');
 await h.action('reset');assert.equal(h.map.get('parteCloudPasswordLabel').hidden,true);assert.equal(h.map.get('parteCloudLoginSubmit').textContent,'Enviar enlace');
 await h.action('login');h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='eight888';await h.submit();
 assert.equal(h.button.dataset.status,'connected');assert.equal(h.button['aria-label'],'Nube · Conectada');
 await h.action('logout');assert.equal(h.button.dataset.status,'signed-out');assert.equal(h.button['aria-label'],'Nube · Sin sesión');
});

test('successful sign-in closes dialog, restores focus without scrolling and resets template to top',async()=>{
 const h=harness();await ready();h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='eight888';
 await h.submit();
 assert.equal(h.panel.open,false);
 assert.deepEqual(h.calls.focuses.at(-1),{preventScroll:true});
 assert.deepEqual(h.calls.scrolls.at(-1),{top:0,left:0,behavior:'auto'});
});

const conflictFixture = async (confirmAction=true)=>{
 const h=harness({confirmAction,localCompany:{id:'A',name:'Example',phone:'111',email:'same@example.invalid'},remoteCompany:{id:'A',name:'Example',phone:'222',email:'same@example.invalid'}});
 await ready();h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='eight888';await h.submit();
 return h;
};
const findText=(node,value)=>node.textContent===value?node:node.children?.map(c=>findText(c,value)).find(Boolean);
test('actual conflict UI shows only differing fields, cancel keeps both',async()=>{
 const h=await conflictFixture(false), box=h.map.get('parteCloudConflicts');
 assert.ok(findText(box,'Revisar (1)'));await findText(box,'Comparar copias').handlers.click();
 assert.ok(findText(box,'Teléfono'));assert.ok(findText(box,'111'));assert.ok(findText(box,'222'));assert.equal(findText(box,'Correo'),undefined);
 await findText(box,'Conservar la de nube').handlers.click();assert.equal(h.profile().phone,'111');assert.equal(h.calls.write,0);
 await findText(box,'Cancelar').handlers.click();assert.ok(findText(box,'Revisar (1)'));
});
test('explicit choice of device uses verified current revision, backup, and syncs',async()=>{
 const h=await conflictFixture(),box=h.map.get('parteCloudConflicts');
 await findText(box,'Comparar copias').handlers.click();await findText(box,'Conservar la de aquí').handlers.click();
 assert.equal(h.calls.write,1);assert.equal(h.cloud().payload.phone,'111');assert.equal(h.profile().phone,'111');assert.equal(box.children.length,0);
});
test('explicit choice of cloud keeps backup and does not write remote',async()=>{
 const h=await conflictFixture(),box=h.map.get('parteCloudConflicts');
 await findText(box,'Comparar copias').handlers.click();await findText(box,'Conservar la de nube').handlers.click();
 assert.equal(h.calls.write,0);assert.equal(h.profile().phone,'222');assert.equal(box.children.length,0);
});


test('ordinary signed-in startup never shows the login dialog while session is loading',async()=>{
 let release;const sessionGate=new Promise(r=>{release=r;});
 const h=harness({initialUser:{id:'userAllowed',email:'dummy@example.invalid'},sessionGate});
 assert.equal(h.panel.open,false);
 await ready();assert.equal(h.panel.open,false);assert.equal(h.panel.opens,undefined);
 assert.match(h.button.innerHTML,/width="18" height="18"/);
 assert.match(h.panel.innerHTML,/width="27" height="27"/);
 assert.equal(h.button.dataset.status,'signed-out');
 release();await ready();assert.equal(h.panel.open,false);assert.equal(h.panel.opens,undefined);
 assert.equal(h.button.dataset.status,'connected');
});
test('ordinary signed-out startup shows login only after session check; recovery opens immediately',async()=>{
 let release;const sessionGate=new Promise(r=>{release=r;});
 const h=harness({sessionGate});assert.equal(h.panel.open,false);await ready();assert.equal(h.panel.open,false);
 release();await ready();assert.equal(h.panel.open,true);
 const recovery=harness({sessionGate:new Promise(()=>{}),locationHash:'#type=recovery'});
 assert.equal(recovery.panel.open,true);assert.equal(recovery.map.get('parteCloudFormTitle').textContent,'Nueva contraseña');
});
test('cloud stylesheet loads before body and closed dialog has immediate hide rule',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.match(html.slice(0,html.indexOf('<body>')),/<link rel="stylesheet" href="cloud-sync\.css\?v=9">/);
 assert.match(html.slice(0,html.indexOf('<body>')),/#parteCloudPanel:not\(\[open\]\)\{display:none!important\}/);
 assert.doesNotMatch(source,/stylesheet=document\.createElement\('link'\)/);
});

test('account hides manual backup download but retains internal conflict backup',async()=>{
 const h=harness();assert.doesNotMatch(h.panel.innerHTML,/Descargar copia local|data-action="backup"/);
 const conflict=await conflictFixture();const box=conflict.map.get('parteCloudConflicts');
 await findText(box,'Comparar copias').handlers.click();await findText(box,'Conservar la de nube').handlers.click();
 assert.equal(conflict.profile().phone,'222');assert.equal(conflict.calls.write,0);
 const backup=[...conflict.writes].find(([key])=>key.includes('.review-backup.company.'));
 assert.ok(backup);const saved=JSON.parse(backup[1]);assert.equal(saved.device.phone,'111');assert.equal(saved.cloud.phone,'222');
});

test('legacy enrollment needs an approved signed-in account and affects one saved document only',async()=>{
 const docs=[{id:'oldA',companyId:'A',fields:{documentNumber:'old-01',clientName:'One'}},{id:'oldB',companyId:'A',fields:{documentNumber:'old-02',clientName:'Two'}}];
 const h=harness({localDocuments:docs});await ready();
 assert.equal(h.instance.enrollEditedDocument('oldA'),false);
 h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='eight888';await h.submit();
 const getMeta=()=>JSON.parse(h.storage.getItem('parte-digital.cloud-sync.v1'));
 assert.deepEqual(getMeta().excludedDocumentIds,['oldA','oldB']);
 assert.equal(h.instance.enrollEditedDocument('oldA'),true);
 assert.deepEqual(getMeta().excludedDocumentIds,['oldB']);
 await h.action('logout');
 assert.equal(h.instance.enrollEditedDocument('oldB'),false);
 assert.deepEqual(getMeta().excludedDocumentIds,['oldB']);
 const denied=harness({allowed:false,localDocuments:docs});await ready();
 denied.login.elements.email.value='dummy@example.invalid';denied.login.elements.password.value='eight888';await denied.submit();
 assert.equal(denied.instance.enrollEditedDocument('oldA'),false);
});

test('account dot uses explicit red, green, amber and blue statuses independent of button text color',()=>{
 const css=fs.readFileSync(path.join(__dirname,'..','cloud-sync.css'),'utf8');
 for(const [status,color] of [['signed-out','#dc4040'],['connected','#279c56'],['warning','#e5a51c'],['syncing','#3986ef']]){
  assert.ok(css.includes('#cloudSyncBtn[data-status="'+status+'"]::after { background:'+color+'; }'));
 }
});

test('history hides cached records while login is pending and after deliberate logout, restores matching login',async()=>{
 let release;const sessionGate=new Promise(r=>{release=r;});
 const cached={id:'cloud',companyId:'A',fields:{documentNumber:'01'}},local={id:'local',companyId:'A',fields:{documentNumber:'02'}},imported={id:'imported',companyId:'A',fields:{documentNumber:'03'}};
 const meta={...Core.emptyMetadata(),ownerId:'userAllowed',excludedDocumentIds:['local'],baselines:{'document:cloud':{revision:1,hash:'prior',deleted:false}}};
 const h=harness({initialMeta:meta,initialUser:{id:'userAllowed',email:'dummy@example.invalid'},sessionGate,localDocuments:[cached,local,imported],importedIds:['imported']});
 assert.equal(h.instance.canViewDocument(cached),false);assert.equal(h.instance.canViewDocument(imported),false);assert.equal(h.instance.canViewDocument(local),true);
 await ready();assert.equal(h.instance.canViewDocument(cached),false);
 release();await ready();assert.equal(h.instance.canViewDocument(cached),true);assert.equal(h.instance.canViewDocument(imported),true);
 await h.action('logout');assert.equal(h.instance.canViewDocument(cached),false);assert.equal(h.instance.canViewDocument(imported),false);assert.equal(h.instance.canViewDocument(local),true);
 assert.equal(h.instance.beforeDelete('document',cached),false);
 h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='eight888';await h.submit();
 assert.equal(h.instance.canViewDocument(cached),true);
 assert.equal(JSON.parse(h.storage.getItem('parte-digital.cloud-sync.v1')).baselines['document:cloud'].revision,1);
});
test('matching persisted session offline can view cached records until actual logout; blocking logout preserves visibility',async()=>{
 const cached={id:'cloud',companyId:'A',fields:{documentNumber:'01'}};
 const meta={...Core.emptyMetadata(),ownerId:'userAllowed',baselines:{'document:cloud':{revision:1,hash:'prior',deleted:false}}};
 let canLogout=false;
 const h=harness({initialMeta:meta,initialUser:{id:'userAllowed',email:'dummy@example.invalid'},localDocuments:[cached],online:false,beforeSignOut:()=>canLogout});
 await ready();assert.equal(h.instance.canViewDocument(cached),true);
 assert.equal(h.button.dataset.status,'warning');
 await h.action('logout');assert.equal(h.instance.canViewDocument(cached),true);
 canLogout=true;await h.action('logout');assert.equal(h.instance.canViewDocument(cached),false);
 const wrong=harness({initialMeta:meta,initialUser:{id:'other',email:'dummy@example.invalid'},localDocuments:[cached],online:false,allowed:false});
 await ready();assert.equal(wrong.instance.canViewDocument(cached),false);
});

test('stale authorization response after an intervening sign-out does not reveal cached data',async()=>{
 let release;const accessGate=new Promise(r=>{release=r;});
 const cached={id:'cloud',companyId:'A',fields:{documentNumber:'01'}};
 const meta={...Core.emptyMetadata(),ownerId:'userAllowed',baselines:{'document:cloud':{revision:1,hash:'prior',deleted:false}}};
 const h=harness({initialMeta:meta,initialUser:{id:'userAllowed',email:'dummy@example.invalid'},localDocuments:[cached],accessGate});
 await ready();assert.equal(h.calls.access,1);assert.equal(h.instance.canViewDocument(cached),false);
 h.emitAuth('SIGNED_OUT',null);release();await ready();assert.equal(h.instance.canViewDocument(cached),false);
});

test('remote PDF signature is available only in the authenticated owner session and stale auth never leaks technical errors',async()=>{
 const h=harness();await ready();
 assert.equal(h.instance.signatureAvailable(),false);
 await assert.rejects(h.instance.signatureRpc('list',{p_document_id:'test'}),error=>error.code==='PARTE_FIRMA_LOGIN');
 assert.equal(h.calls.signature,0);
 await h.action('login');h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='eight888';await h.submit();
 assert.equal(h.instance.signatureAvailable(),true);
 assert.deepEqual(await h.instance.signatureRpc('status',{p_document_ids:['test']}),[]);
 assert.equal(h.calls.signature,1);
 h.expireSession();
 await assert.rejects(h.instance.signatureRpc('issue',{}),error=>error.code==='PARTE_FIRMA_LOGIN'&&!error.message.includes('PARTE_AUTH_REQUIRED'));
 assert.equal(h.calls.signature,1);assert.equal(h.instance.signatureAvailable(),false);
});
