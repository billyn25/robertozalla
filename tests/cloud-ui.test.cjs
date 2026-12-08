const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Core=require('../cloud-sync-core.js');
const source=fs.readFileSync(path.join(__dirname,'..','cloud-sync-ui.js'),'utf8');

function harness({registrationEnabled=true,allowed=true,confirmAction=true}={}) {
  const map=new Map(), writes=new Map(), calls={signup:0,login:0,otp:0,access:0,read:0,write:0,download:0};
  function element(tag='div') {
    return {tag,type:'',dataset:{},children:[],handlers:{},hidden:false,open:false,value:'',checked:false,textContent:'',
      append(...nodes){this.children.push(...nodes)},remove(){},replaceChildren(){this.children=[]},
      setAttribute(name,value){this[name]=value},insertAdjacentElement(_,node){if(node.id)map.set(node.id,node)},querySelectorAll(){return []},
      insertBefore(node,before){this.children.splice(this.children.indexOf(before),0,node);if(node.id)map.set(node.id,node)},
      addEventListener(name,handler){this.handlers[name]=handler},showModal(){this.open=true},close(){this.open=false},
      click(){if(this.tag==='a')calls.download++}
    };
  }
  const ids=['parteCloudState','parteCloudAccount','parteCloudLogin','parteCloudWorkspace','parteCloudConsent',
    'parteCloudSync','parteCloudConfirm','parteCloudConflicts','parteCloudEnroll','parteCloudPasswordConfirm','parteCloudLoginSubmit','parteCloudLoginHelp','draftStatus','pdfBtn','newDocumentBtn','documentsBtn','saveDocumentBtn'];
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
      async getUser(){return user?{data:{user}}:{error:new Error('no session')}},
      async signInWithPassword(){calls.login++;user={id:allowed?'userAllowed':'userDenied',email:'dummy@example.invalid'};return {data:{user}}},
      async signInWithOtp(){calls.otp++;return {data:{}}},
      async signUp(){calls.signup++;return {data:{user:{id:'new-user'},session:null}}},
      async signOut(){user=null;return {data:{}}}
    },
    async rpc(name){if(name==='parte_sync_can_use'){calls.access++;return {data:allowed}}calls.write++;throw Error('unexpected write')},
    from(){calls.read++;const builder={select(){return builder},eq(){return builder},order(){return builder},async range(){return {data:[]}}};return builder}
  };
  const window={
    PARTE_CLOUD_CONFIG:{enabled:true,registrationEnabled,url:'https://synthetic.supabase.co',publishableKey:'sb_publishable_dummy'},
    ParteCloudCore:Core,crypto:globalThis.crypto,supabase:{createClient:()=>client},addEventListener(){}
  };
  const local={snapshot:()=>({companies:[],documents:[],counters:{}}),list:()=>[],get:()=>null,replace:()=>false};
  const FakeURL={createObjectURL:()=> 'blob:synthetic',revokeObjectURL:()=>{}};
  new Function('window','document','localStorage','navigator','location','URL','confirm','setTimeout','clearTimeout',source)
    (window,document,storage,{onLine:true},{origin:'https://synthetic.example.invalid',pathname:'/',search:''},
      FakeURL,()=>confirmAction,()=>1,()=>{});
  const instance=window.ParteCloudUI.mount(local);
  const button=map.get('cloudSyncBtn'),panel=map.get('panel');
  const action=async name=>panel.handlers.click({target:{closest:()=>({dataset:{action:name}})}});
  const submit=async()=>login.handlers.submit({preventDefault(){}});
  return {instance,button,panel,login,action,submit,map,storage,calls,nav,appbar};
}
test('signup is explicit, requires matching password, sends no local records, clears password',async()=>{
  const h=harness();
  await h.button.handlers.click();assert.equal(h.calls.signup,0);
  await h.action('enroll');
  h.login.elements.email.value='dummy@example.invalid';
  h.login.elements.password.value='long-synthetic-password';
  h.login.elements.passwordConfirm.value='mismatch';
  await h.submit();assert.equal(h.calls.signup,0);
  h.login.elements.passwordConfirm.value='long-synthetic-password';
  await h.submit();assert.equal(h.calls.signup,1);assert.equal(h.calls.login,0);
  assert.equal(h.login.elements.password.value,'');assert.equal(h.login.elements.passwordConfirm.value,'');
  assert.equal(h.calls.read,0);assert.equal(h.calls.write,0);assert.equal(h.storage.getItem('parte-digital.cloud-sync.v1'),null);
});
test('server-denied account cannot bind local workspace or read/write records',async()=>{
  const h=harness({allowed:false});
  await h.button.handlers.click();h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='synthetic-password';
  await h.submit();assert.equal(h.calls.login,1);assert.equal(h.calls.access,1);
  await h.action('activate');assert.equal(h.storage.getItem('parte-digital.cloud-sync.v1'),null);
  assert.equal(h.calls.read,0);assert.equal(h.calls.write,0);
});
test('allowed account does not bind until a local backup and explicit confirmation',async()=>{
  const h=harness();
  await h.button.handlers.click();h.login.elements.email.value='dummy@example.invalid';h.login.elements.password.value='synthetic-password';
  await h.submit();assert.equal(h.calls.login,1);
  await h.action('activate');assert.equal(h.storage.getItem('parte-digital.cloud-sync.v1'),null);
  await h.action('backup');assert.equal(h.calls.download,1);
  h.map.get('parteCloudConfirm').checked=true;await h.action('activate');
  assert.equal(JSON.parse(h.storage.getItem('parte-digital.cloud-sync.v1')).ownerId,'userAllowed');
  assert.equal(h.calls.read,1);assert.equal(h.calls.write,0);
});
test('registration can be disabled after owner enrollment',async()=>{
  const h=harness({registrationEnabled:false});
  await h.button.handlers.click();await h.action('enroll');
  assert.equal(h.map.get('parteCloudEnroll').hidden,true);
  assert.equal(h.calls.signup,0);
});

test('cloud button mounts in visible document-action header before PDF, preserving all existing controls',()=>{
  const h=harness();
  assert.equal(h.button['aria-label'],'Nube');
  assert.ok(h.appbar.classList.values.has('has-cloud-sync'));
  assert.deepEqual(h.nav.children,[h.map.get('newDocumentBtn'),h.map.get('documentsBtn'),h.map.get('saveDocumentBtn'),h.button,h.map.get('pdfBtn')]);
});
