const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Core=require('../cloud-sync-core.js');
const source=fs.readFileSync(path.join(__dirname,'..','cloud-sync-ui.js'),'utf8');

function harness({registrationEnabled=true,allowed=true,confirmAction=true}={}) {
  const map=new Map(), writes=new Map(), calls={signup:0,login:0,otp:0,access:0,read:0,write:0,download:0,scrolls:[],focuses:[]};
  function element(tag='div') {
    return {tag,type:'',dataset:{},children:[],handlers:{},hidden:false,open:false,value:'',checked:false,textContent:'',
      append(...nodes){this.children.push(...nodes)},remove(){},replaceChildren(){this.children=[]},
      setAttribute(name,value){this[name]=value},insertAdjacentElement(_,node){if(node.id)map.set(node.id,node)},querySelectorAll(){return []},
      insertBefore(node,before){this.children.splice(this.children.indexOf(before),0,node);if(node.id)map.set(node.id,node)},
      addEventListener(name,handler){this.handlers[name]=handler},showModal(){this.open=true},close(){this.open=false},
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
  let user=null;
  const client={
    auth:{
      onAuthStateChange(){},
      async getSession(){return {data:{session:user?{user}:null}}},
      async getUser(){return user?{data:{user}}:{error:new Error('no session')}},
      async signInWithPassword(){calls.login++;user={id:allowed?'userAllowed':'userDenied',email:'dummy@example.invalid'};return {data:{user}}},
      async resetPasswordForEmail(){calls.otp++;return {data:{}}},
      async signUp(){calls.signup++;return {data:{user:{id:'new-user'},session:null}}},
      async signOut(){user=null;return {data:{}}}
    },
    async rpc(name){if(name==='parte_sync_can_use'){calls.access++;return {data:allowed}}calls.write++;throw Error('unexpected write')},
    from(){calls.read++;const builder={select(){return builder},eq(){return builder},order(){return builder},async range(){return {data:[]}}};return builder}
  };
  const window={
    PARTE_CLOUD_CONFIG:{enabled:true,registrationEnabled,url:'https://synthetic.supabase.co',publishableKey:'sb_publishable_dummy'},
    ParteCloudCore:Core,crypto:globalThis.crypto,supabase:{createClient:()=>client},addEventListener(){},scrollTo(options){calls.scrolls.push(options)}
  };
  const local={snapshot:()=>({companies:[],documents:[],counters:{}}),list:kind=>kind==='document'?[{id:'old-local'}]:[],get:()=>null,replace:()=>false};
  const FakeURL={createObjectURL:()=> 'blob:synthetic',revokeObjectURL:()=>{}};
  new Function('window','document','localStorage','navigator','location','URL','confirm','setTimeout','clearTimeout','setInterval',source)
    (window,document,storage,{onLine:true},{origin:'https://synthetic.example.invalid',pathname:'/',search:''},
      FakeURL,()=>confirmAction,()=>1,()=>{},()=>1);
  const instance=window.ParteCloudUI.mount(local);
  const button=map.get('cloudSyncBtn'),panel=map.get('panel');
  const action=async name=>panel.handlers.click({target:{closest:()=>({dataset:{action:name}})}});
  const submit=async()=>login.handlers.submit({preventDefault(){}});
  return {instance,button,panel,login,action,submit,map,storage,calls,nav,appbar};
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
