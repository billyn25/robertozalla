const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Core=require('../cloud-sync-core.js');
const {webcrypto,createHash}=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'..','cloud-sync-ui.js'),'utf8');
const code='A'.repeat(43);
function harness({allowed=true,confirmAction=true,expired=false,hash='',bound=null}={}) {
  const map=new Map(), writes=new Map(), calls={pair:[],login:0,access:0,read:0,write:0,download:0,issue:[],copy:[],history:[]};
  function element(tag='div') {
    return {tag,type:'',dataset:{},children:[],handlers:{},hidden:false,open:false,value:'',checked:false,textContent:'',
      append(...nodes){this.children.push(...nodes)},remove(){},replaceChildren(){this.children=[]},
      setAttribute(name,value){this[name]=value},insertAdjacentElement(_,node){if(node.id)map.set(node.id,node)},querySelectorAll(){return []},
      insertBefore(node,before){this.children.splice(this.children.indexOf(before),0,node);if(node.id)map.set(node.id,node)},
      addEventListener(name,handler){this.handlers[name]=handler},showModal(){this.open=true},close(){this.open=false;this.handlers.close?.()},
      click(){if(this.tag==='a')calls.download++},select(){}
    };
  }
  const ids=['parteCloudState','parteCloudAccount','parteCloudLogin','parteCloudWorkspace','parteCloudConsent','parteCloudSync','parteCloudConfirm','parteCloudConflicts','parteCloudPairBox','parteCloudPairLink','draftStatus','pdfBtn','newDocumentBtn','documentsBtn','saveDocumentBtn'];
  ids.forEach(id=>map.set(id,element()));const login=map.get('parteCloudLogin');
  const appbar=element('header'), nav=element('nav');
  appbar.classList={values:new Set(),add(value){this.values.add(value)}};
  nav.closest=selector=>selector==='.appbar'?appbar:null;
  nav.children=['newDocumentBtn','documentsBtn','saveDocumentBtn','pdfBtn'].map(id=>map.get(id));
  login.elements={code:element('input')};
  const storage={getItem:k=>writes.get(k)??null,setItem:(k,v)=>writes.set(k,v),removeItem:k=>writes.delete(k)};
  if(bound)storage.setItem('parte-digital.cloud-sync.v1',JSON.stringify({version:1,ownerId:bound,baselines:{},deletions:{}}));
  const document={head:element('head'),body:element('body'),getElementById:id=>map.get(id),
    querySelector:selector=>selector==='nav.appbar__actions[aria-label="Acciones del documento"]'?nav:null,
    createElement(tag){const node=element(tag);if(tag==='dialog')map.set('panel',node);return node},addEventListener(){}};
  let user=null;
  const client={
    auth:{
      onAuthStateChange(){},
      async getUser(){return user?{data:{user}}:{error:new Error('no session')}},
      async setSession(){calls.login++;user={id:allowed?'userAllowed':'userDenied',email:'technical@example.invalid'};return {data:{user}}},
      async signOut(){user=null;return {data:{}}}
    },
    async rpc(name,data){if(name==='parte_sync_can_use'){calls.access++;return {data:allowed}}if(name==='parte_device_issue'){calls.issue.push(data);return {data:true}}calls.write++;throw Error('unexpected write')},
    from(){calls.read++;const builder={select(){return builder},eq(){return builder},order(){return builder},async range(){return {data:[]}}};return builder}
  };
  const window={
    PARTE_CLOUD_CONFIG:{enabled:true,url:'https://synthetic.supabase.co',publishableKey:'sb_publishable_dummy'},
    ParteCloudCore:Core,crypto:webcrypto,supabase:{createClient:()=>client},addEventListener(){}
  };
  const local={snapshot:()=>({companies:[],documents:[],counters:{}}),list:()=>[],get:()=>null,replace:()=>false};
  class FakeURL extends URL { static createObjectURL(){return 'blob:synthetic'} static revokeObjectURL(){} }
  const fetch=async(url,opts)=>{calls.pair.push([url,opts]);return {ok:!expired,status:expired?403:200,json:async()=>({access_token:'synthetic-access',refresh_token:'synthetic-refresh'})}};
  const location={origin:'https://synthetic.example.invalid',pathname:'/',search:'',hash};
  const history={replaceState(...args){calls.history.push(args)}};
  new Function('window','document','localStorage','navigator','location','URL','confirm','setTimeout','clearTimeout','fetch','history','setInterval',source)
    (window,document,storage,{onLine:true,clipboard:{async writeText(t){calls.copy.push(t)}}},location,
      FakeURL,()=>confirmAction,()=>1,()=>{},fetch,history,()=>1);
  const instance=window.ParteCloudUI.mount(local);
  const button=map.get('cloudSyncBtn'),panel=map.get('panel');
  const action=async name=>panel.handlers.click({target:{closest:()=>({dataset:{action:name}})}});
  const submit=async(value)=>{login.elements.code.value=value;return login.handlers.submit({preventDefault(){}})};
  return {instance,button,panel,login,action,submit,map,storage,calls,nav,appbar};
}
test('explicit linking, no account registration, no documents sent or read before consent',async()=>{
  const h=harness();await h.button.handlers.click();
  assert.equal(h.calls.pair.length,0);assert.doesNotMatch(h.panel.innerHTML,/type="email"|type="password"/);
  await h.submit('invalid');assert.equal(h.calls.pair.length,0);
  await h.submit(code);assert.equal(h.calls.pair.length,1);assert.equal(h.calls.login,1);
  assert.equal(JSON.parse(h.calls.pair[0][1].body).code,code);
  assert.equal(h.login.elements.code.value,'');
  assert.equal(h.calls.read,0);assert.equal(h.calls.write,0);assert.equal(h.storage.getItem('parte-digital.cloud-sync.v1'),null);
  assert.doesNotMatch(h.map.get('parteCloudAccount').textContent,/example\.invalid/);
});
test('expired invitation cannot start authentication',async()=>{
  const h=harness({expired:true});await h.button.handlers.click();await h.submit(code);
  assert.equal(h.calls.login,0);assert.equal(h.calls.read,0);assert.equal(h.calls.write,0);
  assert.match(h.map.get('parteCloudState').textContent,/caducado/);
});
test('server-denied session cannot bind local workspace or read/write records',async()=>{
  const h=harness({allowed:false});await h.button.handlers.click();await h.submit(code);
  assert.equal(h.calls.login,1);assert.equal(h.calls.access,1);
  await h.action('activate');assert.equal(h.storage.getItem('parte-digital.cloud-sync.v1'),null);
  assert.equal(h.calls.read,0);assert.equal(h.calls.write,0);
});
test('allowed device downloads a backup and only binds after explicit confirmation',async()=>{
  const canceled=harness({confirmAction:false});await canceled.button.handlers.click();await canceled.submit(code);await canceled.action('activate');
  assert.equal(canceled.calls.download,1);assert.equal(canceled.storage.getItem('parte-digital.cloud-sync.v1'),null);
  const h=harness();await h.button.handlers.click();await h.submit(code);
  await h.action('activate');assert.equal(h.calls.download,1);
  assert.equal(JSON.parse(h.storage.getItem('parte-digital.cloud-sync.v1')).ownerId,'userAllowed');
  assert.equal(h.calls.read,1);assert.equal(h.calls.write,0);
});
test('new device invitation stores hash only and link is copied privately',async()=>{
  const h=harness();await h.button.handlers.click();await h.submit(code);await h.action('pair');
  assert.equal(h.calls.issue.length,1);
  const link=h.map.get('parteCloudPairLink').value;
  const match=link.match(/#vincular=([A-Za-z0-9_-]{43})$/);assert.ok(match);
  assert.equal(h.calls.issue[0].p_hash,createHash('sha256').update(match[1]).digest('hex'));
  assert.equal(h.map.get('parteCloudPairBox').hidden,false);
  await h.action('copyPair');assert.deepEqual(h.calls.copy,[link]);
  await h.action('close');assert.equal(h.map.get('parteCloudPairLink').value,'');
});
test('private activation URL removes secret from address and does not automatically redeem',async()=>{
  const h=harness({hash:'#vincular='+code});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.login.elements.code.value,code);
  assert.equal(h.calls.history[0][2],'/');
  assert.equal(h.calls.pair.length,0);assert.equal(h.calls.read,0);
});
test('different bound workspace refuses linking without changing local records',async()=>{
  const h=harness({bound:'differentOwner'});await h.button.handlers.click();await h.submit(code);
  assert.equal(JSON.parse(h.storage.getItem('parte-digital.cloud-sync.v1')).ownerId,'differentOwner');
  assert.equal(h.calls.read,0);assert.equal(h.calls.write,0);
  assert.match(h.map.get('parteCloudState').textContent,/otro espacio/);
});
test('cloud button mounts in visible document-action header before PDF, preserving all existing controls',()=>{
  const h=harness();
  assert.equal(h.button['aria-label'],'Nube');
  assert.ok(h.appbar.classList.values.has('has-cloud-sync'));
  assert.deepEqual(h.nav.children,[h.map.get('newDocumentBtn'),h.map.get('documentsBtn'),h.map.get('saveDocumentBtn'),h.button,h.map.get('pdfBtn')]);
});
