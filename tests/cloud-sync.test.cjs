const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../cloud-sync-core.js');

const company = (name = 'Company A') => ({ id: 'A', name, taxId: '', logo: '' });
const doc = (id, number, client = id) => ({
  id, companyId: 'A', createdAt: '2024-01-02T03:04:05Z', updatedAt: '2024-01-03T04:05:06Z',
  fields: { documentNumber: number, documentDate: '2024-01-02', clientName: client }, items: [], signatures: {}
});
const clone = value => JSON.parse(JSON.stringify(value));
const createServer = () => {
  const rows = new Map();
  let writes = 0;
  const adapter = owner => ({
    assertOwner: async expected => { if (owner !== expected) throw Error('PARTE_AUTH_REQUIRED'); },
    list: async expected => {
      if (owner !== expected) throw Error('PARTE_AUTH_REQUIRED');
      return clone([...rows.values()].filter(row => row.owner_id === owner));
    },
    put: async (expected, kind, p, rev, remove) => {
      if (owner !== expected) throw Error('PARTE_AUTH_REQUIRED');
      const key = JSON.stringify([owner,kind,p.id]);
      const old = rows.get(key);
      const number = kind === 'document' ? Core.numberOf(p) : null;
      const cid = kind === 'company' ? p.id : p.companyId;
      if (old && old.company_id !== cid) throw Error('PARTE_IDENTITY_CONFLICT');
      if (old && Core.canonical(old.payload) === Core.canonical(p) && !!old.deleted_at === remove) return clone(old);
      if ((old?.revision || 0) !== rev) throw Error('PARTE_VERSION_CONFLICT');
      if (old?.deleted_at) throw Error('PARTE_DELETED_CONFLICT');
      if (kind === 'document' && !remove && !rows.get(JSON.stringify([owner,'company',cid]))) throw Error('PARTE_COMPANY_REQUIRED');
      if (number && [...rows.values()].some(row => row.owner_id === owner && row.kind === 'document' &&
          row.company_id === cid && row.document_number === number && row.entity_id !== p.id)) throw Error('PARTE_NUMBER_CONFLICT');
      const row = { owner_id:owner, kind, entity_id:p.id, company_id:cid,
        document_number:number, payload:clone(p), revision:rev+1, deleted_at:remove ? 'deleted' : null };
      rows.set(key,row); writes++; return clone(row);
    }
  });
  return { adapter, rows, writes: () => writes };
};
function device(owner, companies = [company()], documents = []) {
  let metadata = Core.emptyMetadata(), cached;
  const state={company:clone(companies),document:clone(documents)};
  const persist = value => {metadata=clone(value); return true};
  const local = {
    list: kind => clone(state[kind]),
    get: (kind,id) => state[kind].find(v=>v.id===id) && clone(state[kind].find(v=>v.id===id)),
    replace(kind,id,expected,value) {
      if (cached === id) return false;
      const current = state[kind].find(v => v.id===id);
      if (current ? Core.canonical(current)!==expected : expected!==null) return false;
      state[kind] = [...state[kind].filter(v=>v.id!==id),clone(value)]; return true;
    },
    reserveNumbers() {}
  };
  return {state,local,persist, owner, meta:()=>clone(metadata),
    bind:()=>Core.bind(metadata,owner,persist),
    sync: remote=>Core.synchronize({ownerId:owner,metadata,local,remote,persist}),
    protect:id=>cached=id,
    remove(kind,id){ assert.ok(Core.rememberDeletion(metadata,kind,local.get(kind,id),persist));
      state[kind] = state[kind].filter(v=>v.id!==id); }};
}

test('explicit binding required, owner mismatch fails before any data transfer', async () => {
  const server=createServer(), a=device('userA',undefined,[doc('A1','0124-01')]);
  await assert.rejects(a.sync(server.adapter('userA')), /PARTE_OWNER_MISMATCH/);
  assert.equal(server.writes(),0);
  a.bind();
  await assert.rejects(a.sync(server.adapter('userB')), /PARTE_AUTH_REQUIRED/);
  assert.equal(server.writes(),0);
  assert.throws(()=>Core.bind(a.meta(),'userB',a.persist),/PARTE_OWNER_MISMATCH/);
  assert.throws(()=>Core.bind(Core.emptyMetadata(),'userA',()=>false),/PARTE_LOCAL_STORAGE_REQUIRED/);
});

test('import preserves identity, exact number, dates, and all local records; idempotent retry', async ()=>{
  const server=createServer(), a=device('userA',undefined,[doc('A1','020124-01')]);
  a.bind(); const before=clone(a.state);
  const first=await a.sync(server.adapter('userA')); assert.equal(first.pushed,2); assert.deepEqual(a.state,before);
  const row=[...server.rows.values()].find(v=>v.kind==='document');assert.deepEqual(row.payload,before.document[0]);
  const replay=await a.sync(server.adapter('userA'));assert.equal(replay.pushed,0);assert.equal(server.writes(),2);
});

test('second device pulls same owner only; unrelated authenticated user cannot see their records', async ()=>{
  const server=createServer(), a=device('userA',undefined,[doc('A1','020124-01')]);
  a.bind();await a.sync(server.adapter('userA'));
  const b=device('userA');b.bind();const result=await b.sync(server.adapter('userA'));
  assert.equal(result.pulled,1);assert.deepEqual(b.state.document,a.state.document);
  const other=device('userB');other.bind();await other.sync(server.adapter('userB'));
  assert.equal(other.state.document.length,0);assert.equal((await server.adapter('userB').list('userB')).filter(r=>r.kind==='document').length,0);
});

test('conflicting concurrent edits keep both versions and never overwrite unrelated records', async ()=>{
  const server=createServer(), a=device('userA',undefined,[doc('A1','020124-01')]);a.bind();await a.sync(server.adapter('userA'));
  const b=device('userA');b.bind();await b.sync(server.adapter('userA'));
  a.state.document[0].fields.clientName='Edit A';b.state.document[0].fields.clientName='Edit B';
  await a.sync(server.adapter('userA'));const conflicted=await b.sync(server.adapter('userA'));
  assert.equal(conflicted.conflicts[0].reason,'VERSION_CONFLICT');
  assert.equal(b.state.document[0].fields.clientName,'Edit B');
  assert.equal((await server.adapter('userA').list('userA')).find(r=>r.kind==='document').payload.fields.clientName,'Edit A');
});

test('two devices allocate same visible number independently: collision retains both local and cloud', async ()=>{
  const server=createServer(), a=device('userA'),b=device('userA');a.bind();b.bind();
  await a.sync(server.adapter('userA'));await b.sync(server.adapter('userA'));
  a.state.document.push(doc('A1','020124-01'));b.state.document.push(doc('B1','020124-01'));
  await a.sync(server.adapter('userA'));const result=await b.sync(server.adapter('userA'));
  assert.ok(result.conflicts.some(c=>c.reason==='NUMBER_CONFLICT'));
  assert.equal(b.state.document.length,1);assert.equal(b.state.document[0].id,'B1');
  const docs=(await server.adapter('userA').list('userA')).filter(r=>r.kind==='document');assert.equal(docs.length,1);assert.equal(docs[0].entity_id,'A1');
});

test('historical duplicate numbers are each retained locally without an arbitrary cloud winner', async ()=>{
  const server=createServer(), a=device('userA',undefined,[doc('A1','legacy-01'),doc('A2','legacy-01')]);a.bind();
  const result=await a.sync(server.adapter('userA'));
  assert.deepEqual(result.conflicts.map(c=>c.reason),['LOCAL_NUMBER_COLLISION','LOCAL_NUMBER_COLLISION']);
  assert.equal(a.state.document.length,2);assert.equal((await server.adapter('userA').list('userA')).filter(r=>r.kind==='document').length,0);
});

test('offline save remains local and is discovered on retry, with exact original dates',async ()=>{
  const server=createServer(), a=device('userA');a.bind();await a.sync(server.adapter('userA'));
  a.state.document.push(doc('A1','020124-01'));const before=clone(a.state);
  await assert.rejects(a.sync({...server.adapter('userA'),list:async()=>{throw Error('offline')}}),/offline/);
  assert.deepEqual(a.state,before);
  const retry=await a.sync(server.adapter('userA'));assert.equal(retry.pushed,1);
  assert.equal([...server.rows.values()].find(r=>r.kind==='document').payload.createdAt,'2024-01-02T03:04:05Z');
});

test('local deletion requires an explicit marker; cloud tombstones do not remove other local versions',async ()=>{
  const server=createServer(), a=device('userA',undefined,[doc('A1','020124-01')]);a.bind();await a.sync(server.adapter('userA'));
  const b=device('userA');b.bind();await b.sync(server.adapter('userA'));
  a.remove('document','A1');const result=await a.sync(server.adapter('userA'));assert.equal(result.deleted,1);
  const remote=[...server.rows.values()].find(r=>r.kind==='document');assert.ok(remote.deleted_at);
  const bsync=await b.sync(server.adapter('userA'));assert.equal(bsync.conflicts[0].reason,'REMOTE_DELETED');assert.equal(b.state.document.length,1);
  // A number reserved by a tombstone cannot be reused; a new local record is retained.
  a.state.document.push(doc('A2','020124-01'));const collision=await a.sync(server.adapter('userA'));assert.ok(collision.conflicts.some(c=>c.reason==='NUMBER_CONFLICT'));assert.equal(a.state.document.length,1);
});

test('unrecorded local missing record and open documents are not silently modified',async ()=>{
  const server=createServer(),a=device('userA',undefined,[doc('A1','020124-01')]);a.bind();await a.sync(server.adapter('userA'));
  const b=device('userA');b.bind();await b.sync(server.adapter('userA'));
  b.protect('A1');a.state.document[0].fields.clientName='New cloud';
  await a.sync(server.adapter('userA'));let result=await b.sync(server.adapter('userA'));
  assert.equal(result.conflicts[0].reason,'LOCAL_CHANGED_OR_OPEN');assert.equal(b.state.document[0].fields.clientName,'A1');
  b.protect(null);result=await b.sync(server.adapter('userA'));assert.equal(result.pulled,1);
  b.state.document=[];result=await b.sync(server.adapter('userA'));assert.equal(result.conflicts[0].reason,'LOCAL_MISSING');assert.equal([...server.rows.values()].find(r=>r.kind==='document').deleted_at,null);
});

test('different initial company profile is retained, and its documents do not upload under the wrong profile',async ()=>{
  const server=createServer(), a=device('userA',[company('Cloud profile')]);a.bind();await a.sync(server.adapter('userA'));
  const b=device('userA',[company('Local profile')],[doc('A1','020124-01')]);b.bind();
  const result=await b.sync(server.adapter('userA'));
  assert.deepEqual(result.conflicts.map(c=>c.reason),['INITIAL_CONFLICT','COMPANY_CONFLICT']);
  assert.equal(b.state.company[0].name,'Local profile');assert.equal(b.state.document.length,1);assert.equal(server.writes(),1);
});

test('duplicate historical IDs and a lost acknowledgement do not select a winner or duplicate a record',async ()=>{
 const server=createServer(), a=device('userA',undefined,[doc('same','one'),doc('same','two')]);a.bind();
 let r=await a.sync(server.adapter('userA'));assert.equal(r.conflicts[0].reason,'LOCAL_ID_COLLISION');assert.equal(a.state.document.length,2);
 a.state.document=[doc('A1','020124-01')];const adapter=server.adapter('userA');
 await assert.rejects(a.sync({...adapter,put:async(...args)=>{await adapter.put(...args);throw Error('response lost')}}),/response lost/);
 assert.equal(a.state.document.length,1);
 r=await a.sync(adapter);assert.equal(r.pushed,0);assert.equal([...server.rows.values()].filter(row=>row.kind==='document').length,1);
});

test('first access validation requires a user-selected matching strong password and an email',()=>{
  assert.equal(Core.validateEnrollment('dummy@example.invalid','12characters!','12characters!'),true);
  assert.equal(Core.validateEnrollment('dummy@example.invalid','short','short'),false);
  assert.equal(Core.validateEnrollment('dummy@example.invalid','12characters!','different!'),false);
  assert.equal(Core.validateEnrollment('not-an-email','12characters!','12characters!'),false);
});

test('fresh factory placeholder adopts an existing shared company and receives its documents',async()=>{
  const server=createServer(), source=device('userA',[company('Personalized company')],[doc('A1','020124-01')]);
  source.bind();await source.sync(server.adapter('userA'));
  const fresh=device('userA',[company('Factory default')]);
  fresh.local.isPristineCompany=(id,record)=>id==='A'&&record.name==='Factory default'&&fresh.state.document.length===0;
  fresh.bind();const result=await fresh.sync(server.adapter('userA'));
  assert.equal(result.conflicts.length,0);
  assert.equal(result.pulled,2);
  assert.deepEqual(fresh.state.company,source.state.company);
  assert.deepEqual(fresh.state.document,source.state.document);
});

test('new-only activation preserves old local records and synchronizes new records across devices',async()=>{
 const server=createServer(),a=device('owner',undefined,[doc('old','old-01')]);
 Core.bind(a.meta(),'owner',a.persist,['old']);
 await a.sync(server.adapter('owner'));
 assert.equal([...server.rows.values()].filter(x=>x.kind==='document').length,0);
 assert.equal(a.state.document[0].id,'old');
 a.state.document.push(doc('fresh','new-01'));
 await a.sync(server.adapter('owner'));
 const b=device('owner');b.bind();await b.sync(server.adapter('owner'));
 assert.deepEqual(b.state.document.map(x=>x.id),['fresh']);
 assert.equal(a.state.document.length,2);
});

test('new cloud documents with issuer snapshot pull during independent company conflict',async()=>{
 const server=createServer(),a=device('owner',[company('Cloud company')],[{...doc('one','new-01'),issuerSnapshot:{id:'A',name:'Cloud company'}},{...doc('two','new-02'),issuerSnapshot:{id:'A',name:'Cloud company'}}]);
 a.bind();await a.sync(server.adapter('owner'));const b=device('owner',[company('Local company')]);b.bind();
 const result=await b.sync(server.adapter('owner'));assert.equal(result.pulled,2);assert.deepEqual(result.conflicts.map(x=>x.reason),['INITIAL_CONFLICT']);assert.deepEqual(b.state.document,a.state.document);assert.equal(b.state.company[0].name,'Local company');
 const again=await b.sync(server.adapter('owner'));assert.deepEqual(again.conflicts.map(x=>x.reason),['INITIAL_CONFLICT']);
});
test('cloud revision-only change is not a competing payload edit',async()=>{
 const server=createServer(),a=device('owner');a.bind();await a.sync(server.adapter('owner'));
 [...server.rows.values()][0].revision++;a.state.company[0].name='Local edit';
 const result=await a.sync(server.adapter('owner'));assert.equal(result.pushed,1);assert.equal(result.conflicts.length,0);assert.equal([...server.rows.values()][0].payload.name,'Local edit');
});
test('snapshot without matching issuer ID stays blocked',async()=>{
 const server=createServer(),a=device('owner',[company('Cloud company')],[{...doc('one','new-01'),issuerSnapshot:{id:'OTHER',name:'Cloud company'}}]);a.bind();await a.sync(server.adapter('owner'));
 const b=device('owner',[company('Local company')]);b.bind();const result=await b.sync(server.adapter('owner'));assert.equal(result.pulled,0);assert.equal(b.state.document.length,0);assert.deepEqual(result.conflicts.map(x=>x.reason),['INITIAL_CONFLICT','COMPANY_CONFLICT']);
});

test('enrolling one explicitly edited legacy document leaves all other historical documents local',async()=>{
 const server=createServer(),a=device('owner',undefined,[doc('old1','old-01'),doc('old2','old-02')]);
 Core.bind(a.meta(),'owner',a.persist,['old1','old2']);await a.sync(server.adapter('owner'));
 a.state.document[0].fields.clientName='Edited client';
 assert.equal(Core.enrollEditedDocument(a.meta(),'wrong-owner',a.state.document[0],a.persist),false);
 assert.equal(Core.enrollEditedDocument(a.meta(),'owner',a.state.document[0],()=>false),false);
 assert.deepEqual(a.meta().excludedDocumentIds,['old1','old2']);
 assert.equal(Core.enrollEditedDocument(a.meta(),'owner',a.state.document[0],a.persist),true);
 assert.deepEqual(a.meta().excludedDocumentIds,['old2']);
 assert.equal(await Core.documentSyncStatus(a.meta(),a.state.document[0]),'pending');
 assert.equal(await Core.documentSyncStatus(a.meta(),a.state.document[1]),'local');
 await a.sync(server.adapter('owner'));const b=device('owner');b.bind();await b.sync(server.adapter('owner'));
 assert.deepEqual(b.state.document,[a.state.document[0]]);
 assert.equal(await Core.documentSyncStatus(a.meta(),a.state.document[0]),'synced');
});
test('explicit enrollment never overwrites a shared document with the same number',async()=>{
 const server=createServer(),cloud=device('owner',undefined,[doc('cloud','same-number')]);cloud.bind();await cloud.sync(server.adapter('owner'));
 const a=device('owner',undefined,[doc('old','same-number')]);Core.bind(a.meta(),'owner',a.persist,['old']);
 assert.equal(Core.enrollEditedDocument(a.meta(),'owner',a.state.document[0],a.persist),true);
 const result=await a.sync(server.adapter('owner'));assert.ok(result.conflicts.some(x=>x.reason==='NUMBER_CONFLICT'));
 assert.deepEqual([...server.rows.values()].filter(x=>x.kind==='document').map(x=>x.payload.id),['cloud']);
 assert.equal(a.state.document[0].id,'old');
});

test('cached cloud documents are visible only to the verified matching viewer, local remains visible',()=>{
 const remote=doc('cached','old-01'),local=doc('local','old-02'),pending=doc('pending','old-03');
 const meta={...Core.emptyMetadata(),ownerId:'owner',excludedDocumentIds:['local'],baselines:{'document:cached':{revision:1,hash:'prior',deleted:false}}};
 assert.equal(Core.documentVisible(meta,local,null),true);
 assert.equal(Core.documentVisible(meta,pending,null),true);
 assert.equal(Core.documentVisible(meta,remote,null),false);
 assert.equal(Core.documentVisible(meta,remote,'other'),false);
 assert.equal(Core.documentVisible(meta,remote,'owner'),true);
 assert.equal(Core.documentVisible(meta,pending,null,true),false);
 assert.equal(Core.documentVisible(meta,pending,'owner',true),true);
 assert.equal(Core.documentVisible({},remote,'owner'),false);
});