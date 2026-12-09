/* Opt-in cloud UI. Private email/password login; new records sync after authorization. */
(function () {
  'use strict';
  const metaKey = 'parte-digital.cloud-sync.v1';
  const config = window.PARTE_CLOUD_CONFIG || {};
  const Core = window.ParteCloudCore;
  const sdkUrl = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
  const sdkIntegrity = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';
  let vendorPromise;
  const noop = { notifyChange() {}, beforeDelete() { return true; } };

  function safeConfig() {
    return config.enabled === true && Core && window.crypto?.subtle
      && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(config.url || '')
      && /^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey || '')
      ;
  }
  function loadVendor() {
    if (window.supabase?.createClient) return Promise.resolve(window.supabase);
    if (!vendorPromise) vendorPromise = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = sdkUrl; script.integrity = sdkIntegrity; script.crossOrigin = 'anonymous';
      script.onload = () => window.supabase?.createClient ? resolve(window.supabase) : reject(Error('PARTE_SDK_MISSING'));
      script.onerror = () => reject(Error('PARTE_SDK_MISSING'));
      document.head.append(script);
    }).catch(error => { vendorPromise = null; throw error; });
    return vendorPromise;
  }

  function mount(local) {
    if (!safeConfig()) return noop;
    let storageReady;
    try {
      localStorage.setItem(metaKey + '.probe','1');
      localStorage.removeItem(metaKey + '.probe');
      storageReady = true;
    } catch (_) { storageReady = false; }
    if (!storageReady) return noop;

    const button=document.createElement('button');
    button.type='button'; button.className='action-button action-button--quiet'; button.id='cloudSyncBtn';
    button.setAttribute('aria-label','Nube');
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 18h11a4.5 4.5 0 0 0 .6-9 6.5 6.5 0 0 0-12.4-.7A4.9 4.9 0 0 0 6.5 18Z"/></svg><span>Nube</span>';
    const host=document.querySelector('nav.appbar__actions[aria-label="Acciones del documento"]');
    const appbar=host?.closest('.appbar');
    const pdfButton=document.getElementById('pdfBtn');
    if (!host || !appbar || !pdfButton) return noop;
    host.insertBefore(button,pdfButton);
    appbar.classList.add('has-cloud-sync');
    const stylesheet=document.createElement('link'); stylesheet.rel='stylesheet'; stylesheet.href='/cloud-sync.css?v=4';
    document.head.append(stylesheet);
    const panel=document.createElement('dialog'); panel.id='parteCloudPanel'; panel.setAttribute('aria-labelledby','parteCloudTitle');
    panel.innerHTML='<section class="parte-cloud-heading"><div><h2 id="parteCloudTitle">Copia privada en la nube</h2><p id="parteCloudState" role="status" aria-live="polite">Acceso privado</p></div><button type="button" data-action="close" aria-label="Cerrar">×</button></section>'
      +'<p>Los documentos siguen guardados en este dispositivo. La sincronización es opcional y no reemplaza una versión distinta sin aviso.</p>'
      +'<form id="parteCloudLogin"><p>Usa el mismo correo y contraseña en móvil y ordenador. Los documentos nuevos se guardarán automáticamente.</p><label>Correo electrónico<input type="email" name="email" autocomplete="username" required></label><label>Contraseña<input type="password" name="password" autocomplete="current-password" required minlength="8"></label><button type="submit" id="parteCloudLoginSubmit">Iniciar sesión</button><button type="button" data-action="enroll" id="parteCloudEnroll">Primer acceso · crear contraseña</button><button type="button" data-action="reset">He olvidado mi contraseña</button></form>'
      +'<section id="parteCloudWorkspace" hidden><p id="parteCloudAccount"></p><div class="parte-cloud-actions"><button type="button" data-action="backup">Descargar copia local</button><button type="button" data-action="logout">Cerrar sesión</button></div>'
      +'<section id="parteCloudConsent" hidden><p>Los documentos antiguos quedan en este dispositivo. Se compartirán los documentos nuevos y las empresas.</p><button type="button" data-action="activate">Activar guardado automático</button></section>'
      +'<button type="button" id="parteCloudSync" data-action="sync" hidden>Sincronizar ahora</button><div id="parteCloudConflicts" aria-live="polite"></div></section>';
    document.body.append(panel);
    // Static content only; private values and record IDs are displayed with textContent.
    const $=id=>document.getElementById(id);
    const stateEl=$('parteCloudState'), accountEl=$('parteCloudAccount'), login=$('parteCloudLogin');
    const workspace=$('parteCloudWorkspace'), consent=$('parteCloudConsent'), syncBtn=$('parteCloudSync');
    const conflictBox=$('parteCloudConflicts');
    const loginSubmit=$('parteCloudLoginSubmit'), enrollBtn=$('parteCloudEnroll');
    let enrolling=false,recovering=String(location.hash||'').includes('type=recovery');
    let sdk, client, owner=null, busy=false, timer, rerun=false, backupFingerprint=null, conflicts=[], suppressAuto=false, lastRemoteStamp=null, polling=false;
    const report = text => {stateEl.textContent=text;button.title=text;};
    const same = (a,b) => Core.canonical(a)===Core.canonical(b);
    function readMeta() {
      const raw=localStorage.getItem(metaKey);
      return {raw, data:Core.normalizeMetadata(raw===null?null:JSON.parse(raw))};
    }
    function persistence(initialRaw) {
      let expected=initialRaw;
      return next => {
        try {
          if (localStorage.getItem(metaKey)!==expected) return false;
          const raw=JSON.stringify(next);
          localStorage.setItem(metaKey,raw); expected=raw; return true;
        } catch (_) {return false;}
      };
    }
    const reasonText = {
      INITIAL_CONFLICT:'Versiones diferentes en el primer enlace',
      VERSION_CONFLICT:'Se editaron dos versiones', NUMBER_CONFLICT:'Número ya utilizado',
      LOCAL_NUMBER_COLLISION:'Número repetido en documentos históricos', LOCAL_ID_COLLISION:'Identificador repetido en documentos históricos',
      REMOTE_DELETED:'Retirado en otro dispositivo', LOCAL_CHANGED_OR_OPEN:'Cierra o recupera la hoja antes de sincronizar',
      COMPANY_CONFLICT:'Revisa antes la empresa', COMPANY_REQUIRED:'Falta la empresa',
      LOCAL_MISSING:'Documento local ausente', REMOTE_MISSING:'Registro de nube ausente',
      DELETE_CONFLICT:'La versión cambió antes de eliminar'
    };
    function showConflicts() {
      conflictBox.replaceChildren();
      if (!conflicts.length) return;
      const heading=document.createElement('h3');heading.textContent='Pendientes de revisar ('+conflicts.length+')';conflictBox.append(heading);
      const description=document.createElement('p');description.textContent='Los registros con diferencias no se han sobrescrito. Puedes revisar la copia local y volver a sincronizar.';conflictBox.append(description);
      const list=document.createElement('ul');
      for (const entry of conflicts) {
        const row=document.createElement('li');
        const record=local.get(entry.kind,entry.id);
        const label=entry.kind==='company' ? record?.name || entry.id : record?.fields?.documentNumber || entry.id;
        const message=document.createElement('span');message.textContent=label+': '+(reasonText[entry.reason]||'Revisión necesaria');row.append(message);
        if (['INITIAL_CONFLICT','VERSION_CONFLICT','LOCAL_MISSING'].includes(entry.reason)) {
          const resolve=document.createElement('button');resolve.type='button';resolve.textContent='Adoptar copia de nube';
          resolve.addEventListener('click',()=>adoptCloud(entry));row.append(resolve);
        }
        list.append(row);
      }
      conflictBox.append(list);
    }
    function renderAccount() {
      login.hidden=!!owner;workspace.hidden=!owner;
      accountEl.textContent=owner?'Sesión iniciada · espacio privado':'';
      let bound;
      try {bound=readMeta().data.ownerId;} catch (_){report('Copia de control local dañada; no se sincronizará.');consent.hidden=true;syncBtn.hidden=true;return;}
      const compatible=owner && (!bound||bound===owner.id);
      consent.hidden=!compatible||!!bound;
      syncBtn.hidden=!compatible||!bound;
      if (owner&&!compatible) report('Este navegador está vinculado a otro espacio privado. No se enviará ningún documento.');
      else if (owner&&!bound) report('Sesión autorizada. Activando guardado automático.');
      else if (owner) report('Sesión iniciada · sincronización activa');
      else report('Inicia sesión · documentos locales conservados');
    }
    async function ensureClient() {
      if(client)return client;
      sdk=await loadVendor();
      client=sdk.createClient(config.url, config.publishableKey, {
        auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'parte-digital.supabase.auth.v1'}
      });
      client.auth.onAuthStateChange((event,session)=>{
        // Do not await network inside auth callback.
        if(event==='PASSWORD_RECOVERY'){recovering=true;enrolling=false;loginSubmit.textContent='Guardar nueva contraseña';login.elements.email.required=false;login.elements.email.hidden=true;enrollBtn.hidden=true;login.elements.password.autocomplete='new-password';if(!panel.open)panel.showModal();}
        if(event==='SIGNED_OUT'||!session?.user||owner&&owner.id!==session.user.id) {
          owner=null;backupFingerprint=null;renderAccount();
        }
      });
      return client;
    }
    async function verifyOwner(expected) {
      const c=await ensureClient();
      const {data,error}=await c.auth.getUser();
      if(error||!data?.user||data.user.is_anonymous) throw Error('PARTE_AUTH_REQUIRED');
      if(expected&&data.user.id!==expected) throw Error('PARTE_AUTH_REQUIRED');
      // RLS alone cannot distinguish an empty allowed workspace from a forbidden account.
      const access=await c.rpc('parte_sync_can_use');
      if(access.error||access.data!==true) throw Error('PARTE_ACCOUNT_NOT_ALLOWED');
      owner=data.user;suppressAuto=false;
      return owner;
    }
    function remoteAdapter(observeList) {
      const adapter={
        assertOwner:async expected=>{
          // A verified login is required at start. Expected owner is also enforced inside RPC.
          if (!owner||owner.id!==expected) throw Error('PARTE_AUTH_REQUIRED');
        },
        async list(expected) {
          await adapter.assertOwner(expected);
          const rows=[],limit=200;
          for(let offset=0;;offset+=limit) {
            const {data,error}=await client.from('parte_sync_records').select('*').eq('owner_id',expected)
              .order('kind',{ascending:true}).order('entity_id',{ascending:true}).range(offset,offset+limit-1);
            if(error) throw Error('PARTE_REMOTE_UNAVAILABLE');
            rows.push(...(data||[])); if(!data||data.length<limit)break;
          }
          if(observeList)observeList(rows.reduce((latest,row)=>String(row.server_updated_at||'')>latest?String(row.server_updated_at):latest,''));
          return rows;
        },
        async put(expected,kind,payload,revision,remove) {
          await adapter.assertOwner(expected);
          const {data,error}=await client.rpc('parte_sync_put',{
            p_expected_owner:expected,p_kind:kind,p_entity_id:payload.id,
            p_company_id:kind==='company'?payload.id:payload.companyId,
            p_document_number:kind==='document'?Core.numberOf(payload):null,
            p_expected_revision:revision,p_payload:payload,p_delete:remove
          });
          if(error) {
            const allowed=['PARTE_VERSION_CONFLICT','PARTE_NUMBER_CONFLICT','PARTE_DELETED_CONFLICT','PARTE_IDENTITY_CONFLICT','PARTE_COMPANY_REQUIRED','PARTE_COMPANY_IN_USE','PARTE_AUTH_REQUIRED'];
            throw Error(allowed.includes(error.message)?error.message:'PARTE_REMOTE_UNAVAILABLE');
          }
          const result=Array.isArray(data)?data[0]:data;
          if(!result)throw Error('PARTE_REMOTE_UNAVAILABLE');
          return result;
        }
      };
      return adapter;
    }
    function setBusy(value) {
      busy=value;
      for(const el of panel.querySelectorAll('button,input')) if(el.type!=='button'||el.dataset.action!=='close')el.disabled=value;
    }
    function fingerprint(snapshot) {
      return Core.canonical({companies:snapshot.companies,documents:snapshot.documents,counters:snapshot.counters});
    }
    function currentBackup() {
      return backupFingerprint !== null && backupFingerprint === fingerprint(local.snapshot());
    }
    function downloadBackup() {
      const snapshot=local.snapshot();
      const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='parte-digital-copia-local-'+new Date().toISOString().slice(0,10)+'.json';
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      backupFingerprint=fingerprint(snapshot);
    }
    async function activate() {
      if(!owner)return;
      const current=readMeta();
      if(!current.data.ownerId) Core.bind(current.data,owner.id,persistence(current.raw),local.list('document').map(d=>d.id));
      else if(current.data.ownerId!==owner.id)throw Error('PARTE_OWNER_MISMATCH');
      renderAccount();
    }
    async function run() {
      if(busy){rerun=true;return;}
      if(!navigator.onLine){report('Sin conexión · cambios conservados en este dispositivo');return;}
      let current;
      try {current=readMeta();}catch(_){report('No se puede leer la copia de control local.');return;}
      if(!current.data.ownerId)return;
      setBusy(true);rerun=false;report('Comprobando documentos…');
      try {
        await verifyOwner(current.data.ownerId);
        let observedStamp=null;
        const result=await Core.synchronize({ownerId:owner.id, metadata:current.data,local,remote:remoteAdapter(value=>observedStamp=value),persist:persistence(current.raw)});
        lastRemoteStamp=observedStamp;
        conflicts=result.conflicts;showConflicts();renderAccount();
        report(conflicts.length?'Sincronización parcial · '+conflicts.length+' pendientes sin sobrescribir':
          'Sincronización al día · '+result.pushed+' enviados, '+result.pulled+' recuperados');
      }catch(error){
        lastRemoteStamp=null;
        if(error.message==='PARTE_AUTH_REQUIRED'||error.message==='PARTE_ACCOUNT_NOT_ALLOWED'){owner=null;suppressAuto=true;renderAccount();report('Inicia sesión de nuevo. Los documentos locales siguen intactos.');}
        else report('Sincronización pendiente · los documentos locales se conservan');
      }finally{
        setBusy(false); if(rerun){rerun=false;notifyChange();}
      }
    }
    async function adoptCloud(entry) {
      if(busy||!owner)return;
      const localBefore=local.get(entry.kind,entry.id);
      if(!currentBackup()) {report('Descarga una copia local actual antes de adoptar la versión de nube.');return;}
      if(!confirm('Confirma que has guardado el respaldo descargado y quieres adoptar la versión de nube de este registro. La versión actual de este dispositivo seguirá incluida en el respaldo.'))return;
      setBusy(true);
      try {
        const expected=owner.id;await verifyOwner(expected);
        const current=readMeta();if(current.data.ownerId!==expected)throw Error('PARTE_OWNER_MISMATCH');
        const row=(await remoteAdapter().list(expected)).find(r=>r.kind===entry.kind&&r.entity_id===entry.id&&!r.deleted_at);
        if(!row||row.owner_id!==expected||row.payload?.id!==entry.id||row.kind!==entry.kind||row.company_id!==(entry.kind==='company'?entry.id:row.payload.companyId))throw Error('PARTE_REMOTE_MISSING');
        if(entry.kind==='document'&&Core.numberOf(row.payload)&&local.list('document').some(d=>d.id!==entry.id&&d.companyId===row.company_id&&Core.numberOf(d)===Core.numberOf(row.payload)))throw Error('PARTE_NUMBER_CONFLICT');
        if(entry.kind==='document'&&!local.get('company',row.company_id))throw Error('PARTE_COMPANY_REQUIRED');
        if(!local.replace(entry.kind,entry.id,localBefore?Core.canonical(localBefore):null,row.payload))throw Error('PARTE_LOCAL_CHANGED_OR_OPEN');
      }catch(_){report('No se sustituyó la copia local. Cierra la hoja y revisa el conflicto.');return;}
      finally{setBusy(false);}
      await run();
    }
    async function open() {
      if(!panel.open)panel.showModal();
      if(busy)return;
      setBusy(true);
      try {await ensureClient();await client.auth.getSession();if(!recovering){await verifyOwner();await activate();}}
      catch(_){owner=null;}
      finally{setBusy(false);renderAccount();}
      if(owner&&!recovering)await run();
    }
    function enrollmentMode(value){
      enrolling=value;
      login.elements.password.value='';
      login.elements.password.autocomplete=value?'new-password':'current-password';
      loginSubmit.textContent=value?'Crear contraseña':'Iniciar sesión';
      enrollBtn.textContent=value?'Ya tengo cuenta':'Primer acceso · crear contraseña';
    }
    login.addEventListener('submit',async event=>{
      event.preventDefault();if(busy)return;
      const input=login.elements.password, email=login.elements.email.value.trim();
      if(input.value.length<8){report('La contraseña debe tener al menos 8 caracteres.');return;}
      setBusy(true);report('Comprobando acceso…');
      try{
        const c=await ensureClient();
        if(recovering){
          const result=await c.auth.updateUser({password:input.value});if(result.error)throw result.error;
          recovering=false;login.elements.email.required=true;login.elements.email.hidden=false;enrollBtn.hidden=false;enrollmentMode(false);
        }else if(enrolling){
          const result=await c.auth.signUp({email,password:input.value,options:{emailRedirectTo:location.origin+location.pathname+'?nube=1'}});
          if(result.error)throw result.error;
          if(result.data?.session){await c.auth.signOut({scope:'local'});throw Error('PARTE_CONFIRMATION_REQUIRED');}
          enrollmentMode(false);report('Revisa tu correo para confirmar el acceso. Después inicia sesión con tu contraseña.');return;
        }else{
          const result=await c.auth.signInWithPassword({email,password:input.value});if(result.error)throw result.error;
        }
        await verifyOwner();await activate();renderAccount();setBusy(false);await run();panel.close();
      }catch(error){
        if(!recovering&&client)try{await client.auth.signOut({scope:'local'});}catch(_){}
        owner=null;renderAccount();
        report(error.message==='PARTE_OWNER_MISMATCH'?'Este navegador está vinculado a otro espacio. Los datos no se han modificado.':error.message==='PARTE_ACCOUNT_NOT_ALLOWED'?'Correo no autorizado.':'No se pudo completar el acceso. Comprueba el correo, contraseña y conexión.');
      }finally{input.value='';setBusy(false);}
    });
    panel.addEventListener('click',async event=>{
      const action=event.target.closest('[data-action]')?.dataset.action;
      if(action==='close'){panel.close();return;}
      if(busy)return;
      if(action==='enroll'&&!recovering)enrollmentMode(!enrolling);
      if(action==='reset'){
        const email=login.elements.email.value.trim();
        if(!email){report('Escribe primero tu correo electrónico.');return;}
        setBusy(true);
        try{const c=await ensureClient();const result=await c.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname+'?nube=1'});if(result.error)throw result.error;report('Revisa tu correo para cambiar tu contraseña.');}
        catch(_){report('No se pudo solicitar el cambio de contraseña. Vuelve a intentarlo.');}finally{setBusy(false);}
      }
      if(action==='backup')downloadBackup();
      if(action==='activate'){try{await activate();await run();}catch(_){report('No se activó el guardado. Los datos locales se conservan.');}}
      if(action==='sync')await run();
      if(action==='logout'){
        setBusy(true);
        try{const response=await client?.auth.signOut({scope:'local'});if(response?.error)throw Error('logout');owner=null;suppressAuto=true;backupFingerprint=null;login.elements.password.value='';conflicts=[];showConflicts();renderAccount();}
        catch(_){report('No se pudo cerrar la sesión.');}finally{setBusy(false);}
      }
    });
    function notifyChange() {
      clearTimeout(timer);
      if(busy){rerun=true;return;}
      if(suppressAuto&&!owner)return;
      try{if(!readMeta().data.ownerId)return;}catch(_){return;}
      timer=setTimeout(run,1200);
    }
    async function pollRemote() {
      if(busy||polling||document.hidden||!navigator.onLine||suppressAuto&&!owner)return;
      let bound;
      try {bound=readMeta().data.ownerId;}catch(_){return;}
      if(!bound)return;
      if(lastRemoteStamp===null||!owner||owner.id!==bound){notifyChange();return;}
      polling=true;
      try{
        // Small remote change marker, not the complete history every minute.
        const result=await client.from('parte_sync_records').select('server_updated_at')
          .eq('owner_id',bound).order('server_updated_at',{ascending:false}).limit(1);
        if(!owner||owner.id!==bound||suppressAuto)return;
        if(result.error)throw Error('PARTE_REMOTE_UNAVAILABLE');
        if(String(result.data?.[0]?.server_updated_at||'')!==lastRemoteStamp)notifyChange();
      }catch(_){lastRemoteStamp=null;notifyChange();}
      finally{polling=false;}
    }
    function beforeDelete(kind,record) {
      // Persist the tombstone intent before changing local records; avoid metadata races.
      if(busy){report('Espera a que termine la comprobación de nube antes de eliminar.');return false;}
      try {const current=readMeta();return Core.rememberDeletion(current.data,kind,record,persistence(current.raw));}
      catch(_){return false;}
    }
    button.addEventListener('click',open);
    window.addEventListener('online',notifyChange);
    window.addEventListener('focus',notifyChange);
    setInterval(pollRemote,60000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)notifyChange();});
    if(new URLSearchParams(location.search).get('nube')==='1'||String(location.hash||'').includes('type=recovery')) {
      open();
    }else{
      open().then(()=>{if(owner&&!recovering&&panel.open)panel.close();}).catch(()=>{});
    }
    return {notifyChange,beforeDelete};
  }
  window.ParteCloudUI={mount};
})();
