/* Opt-in cloud UI. Private email/password login; new records sync after authorization. */
(function () {
  'use strict';
  const metaKey = 'parte-digital.cloud-sync.v1';
  const config = window.PARTE_CLOUD_CONFIG || {};
  const Core = window.ParteCloudCore;
  const sdkUrl = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
  const sdkIntegrity = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';
  let vendorPromise;
  const noop = { notifyChange() {}, beforeDelete() { return true; }, documentStatus() { return Promise.resolve('local'); } };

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
    button.setAttribute('aria-label','Nube · Sin sesión');
    button.dataset.status='signed-out';
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 18h11a4.5 4.5 0 0 0 .6-9 6.5 6.5 0 0 0-12.4-.7A4.9 4.9 0 0 0 6.5 18Z"/></svg><span id="parteCloudButtonText">Nube</span>';
    const host=document.querySelector('nav.appbar__actions[aria-label="Acciones del documento"]');
    const appbar=host?.closest('.appbar');
    const pdfButton=document.getElementById('pdfBtn');
    if (!host || !appbar || !pdfButton) return noop;
    host.insertBefore(button,pdfButton);
    appbar.classList.add('has-cloud-sync');
    const stylesheet=document.createElement('link'); stylesheet.rel='stylesheet'; stylesheet.href='/cloud-sync.css?v=5';
    document.head.append(stylesheet);
    const panel=document.createElement('dialog'); panel.id='parteCloudPanel'; panel.setAttribute('aria-labelledby','parteCloudTitle');
    panel.innerHTML='<header class="parte-cloud-heading"><div class="parte-cloud-brand"><span class="parte-cloud-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6.5 18h11a4.5 4.5 0 0 0 .6-9 6.5 6.5 0 0 0-12.4-.7A4.9 4.9 0 0 0 6.5 18Z"/></svg></span><div><span class="parte-cloud-eyebrow">PARTE DIGITAL</span><h2 id="parteCloudTitle">Tu cuenta</h2></div></div><button type="button" data-action="close" aria-label="Cerrar">×</button></header>'
      +'<nav id="parteCloudModes" class="parte-cloud-tabs" aria-label="Acceso a la cuenta"><button type="button" data-action="login" id="parteCloudModeLogin" aria-pressed="true">Iniciar sesión</button><button type="button" data-action="enroll" id="parteCloudEnroll" aria-pressed="false">Registrarse</button></nav>'
      +'<form id="parteCloudLogin"><h3 id="parteCloudFormTitle">Bienvenido de nuevo</h3><p id="parteCloudLoginHelp">Accede con tu correo y contraseña.</p><label id="parteCloudEmailLabel">Correo electrónico<input type="email" name="email" autocomplete="username" placeholder="tu@correo.es" required></label><label id="parteCloudPasswordLabel">Contraseña<span class="parte-cloud-password"><input type="password" name="password" autocomplete="current-password" required minlength="8"><button type="button" data-action="show-password" id="parteCloudShowPassword" aria-label="Mostrar contraseña">Ver</button></span></label><label id="parteCloudPasswordConfirm" hidden>Repite la contraseña<input type="password" name="passwordConfirm" autocomplete="new-password" minlength="8"></label><button type="button" data-action="reset" id="parteCloudReset" class="parte-cloud-text-link">¿Olvidaste tu contraseña?</button><button type="submit" id="parteCloudLoginSubmit">Iniciar sesión</button><button type="button" data-action="login" id="parteCloudBack" class="parte-cloud-text-link" hidden>Volver a iniciar sesión</button></form>'
      +'<section id="parteCloudWorkspace" hidden><div class="parte-cloud-profile"><span class="parte-cloud-profile-icon" aria-hidden="true">✓</span><div><strong>Cuenta conectada</strong><p id="parteCloudAccount"></p></div></div><p>Los documentos nuevos se guardan en móvil y ordenador al pulsar Guardar.</p><div class="parte-cloud-actions"><button type="button" id="parteCloudSync" data-action="sync" hidden>Sincronizar ahora</button><button type="button" data-action="logout">Cerrar sesión</button></div><section id="parteCloudConsent" hidden><button type="button" data-action="activate">Activar guardado automático</button></section><button type="button" data-action="backup" class="parte-cloud-text-link">Descargar copia local</button><div id="parteCloudConflicts" aria-live="polite"></div></section>'
      +'<div id="parteCloudState" class="parte-cloud-status" role="status" aria-live="polite">Sin sesión</div><p class="parte-cloud-footnote">Tus documentos locales se conservan.</p>';
    document.body.append(panel);
    // Static content only; private values and record IDs are displayed with textContent.
    const $=id=>document.getElementById(id);
    const stateEl=$('parteCloudState'), accountEl=$('parteCloudAccount'), login=$('parteCloudLogin');
    const workspace=$('parteCloudWorkspace'), consent=$('parteCloudConsent'), syncBtn=$('parteCloudSync');
    const conflictBox=$('parteCloudConflicts');
    const loginSubmit=$('parteCloudLoginSubmit'), enrollBtn=$('parteCloudEnroll');
    let mode='login',recovering=String(location.hash||'').includes('type=recovery');
    let sdk, client, owner=null, busy=false, timer, rerun=false, backupFingerprint=null, conflicts=[], suppressAuto=false, lastRemoteStamp=null, polling=false;
    const report = (text,tone=owner?'connected':'signed-out') => {
      stateEl.textContent=text;stateEl.dataset.status=tone;button.dataset.status=tone;button.title=text;
      const label={connected:'Conectada',warning:'Pendiente',syncing:'Sincronizando', 'signed-out':'Sin sesión'}[tone]||'Sin sesión';
      button.setAttribute('aria-label','Nube · '+label);const caption=$('parteCloudButtonText');if(caption)caption.textContent=tone==='connected'?'Nube activa':'Nube';
    };
    function setMode(value) {
      mode=value; recovering=value==='recovery';
      const signup=value==='signup', reset=value==='reset', change=value==='recovery';
      const password=login.elements.password, confirm=login.elements.passwordConfirm;
      password.value='';password.type='password';confirm.value='';
      login.elements.email.required=!change;$('parteCloudEmailLabel').hidden=change;
      $('parteCloudPasswordLabel').hidden=reset;password.required=!reset;password.disabled=reset;
      password.autocomplete=signup||change?'new-password':'current-password';
      $('parteCloudPasswordConfirm').hidden=!(signup||change);confirm.required=signup||change;
      $('parteCloudReset').hidden=value!=='login';$('parteCloudBack').hidden=!(reset||change);
      $('parteCloudModes').hidden=reset||change||!!owner;
      $('parteCloudModeLogin').setAttribute('aria-pressed',String(value==='login'));enrollBtn.setAttribute('aria-pressed',String(signup));
      $('parteCloudFormTitle').textContent={login:'Bienvenido de nuevo',signup:'Crea tu cuenta',reset:'Recupera tu contraseña',recovery:'Nueva contraseña'}[value];
      $('parteCloudLoginHelp').textContent={login:'Accede con tu correo y contraseña.',signup:'Solo para el primer acceso. Mínimo 8 caracteres.',reset:'Te enviaremos un enlace a tu correo.',recovery:'Elige una contraseña de al menos 8 caracteres.'}[value];
      loginSubmit.textContent={login:'Iniciar sesión',signup:'Crear cuenta',reset:'Enviar enlace',recovery:'Guardar contraseña'}[value];
      $('parteCloudShowPassword').textContent='Ver';$('parteCloudShowPassword').setAttribute('aria-label','Mostrar contraseña');
    }
    setMode(recovering?'recovery':'login');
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
      login.hidden=!!owner&&!recovering;workspace.hidden=!owner||recovering;
      $('parteCloudModes').hidden=!!owner||mode==='reset'||recovering;
      accountEl.textContent=owner?owner.email||'Espacio privado':'';
      if(recovering){report('Introduce tu nueva contraseña.','signed-out');return;}
      let bound;
      try {bound=readMeta().data.ownerId;} catch (_){report('No se puede sincronizar la copia local.','warning');consent.hidden=true;syncBtn.hidden=true;return;}
      const compatible=owner && (!bound||bound===owner.id);
      consent.hidden=!compatible||!!bound;
      syncBtn.hidden=!compatible||!bound;
      if (owner&&!compatible) report('Este navegador está vinculado a otra cuenta.','warning');
      else if (owner&&!bound) report('Activando guardado automático…','syncing');
      else if (owner) report('Sesión iniciada · sincronización activa');
      else report('Sin sesión','signed-out');
    }
    async function ensureClient() {
      if(client)return client;
      sdk=await loadVendor();
      client=sdk.createClient(config.url, config.publishableKey, {
        auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'parte-digital.supabase.auth.v1'}
      });
      client.auth.onAuthStateChange((event,session)=>{
        // Do not await network inside auth callback.
        if(event==='PASSWORD_RECOVERY'){owner=null;setMode('recovery');renderAccount();if(!panel.open)panel.showModal();}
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
      if(!value)login.elements.password.disabled=mode==='reset';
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
    function closeAfterLogin() {
      // Dialog close/keyboard dismissal can restore focus deep in the template on iOS.
      // Return focus to the cloud control without scrolling and reset the sheet position.
      if (panel.open) panel.close();
      try { button.focus?.({ preventScroll: true }); } catch (_) {}
      const top = () => {
        window.scrollTo?.({ top: 0, left: 0, behavior: 'auto' });
        if (document.documentElement) document.documentElement.scrollTop = 0;
        if (document.body) document.body.scrollTop = 0;
      };
      top();
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { top(); requestAnimationFrame(top); });
      setTimeout(top, 180);
    }

    async function activate() {
      if(!owner)return;
      const current=readMeta();
      if(!current.data.ownerId) Core.bind(current.data,owner.id,persistence(current.raw),local.list('document').map(d=>d.id));
      else if(current.data.ownerId!==owner.id)throw Error('PARTE_OWNER_MISMATCH');
      renderAccount();
    }
    async function run() {
      if(recovering)return;
      if(busy){rerun=true;return;}
      if(!navigator.onLine){report('Sin conexión · guardado local','warning');return;}
      let current;
      try {current=readMeta();}catch(_){report('No se puede leer la copia de control local.','warning');return;}
      if(!current.data.ownerId)return;
      setBusy(true);rerun=false;report('Sincronizando…','syncing');
      try {
        await verifyOwner(current.data.ownerId);
        let observedStamp=null;
        const result=await Core.synchronize({ownerId:owner.id, metadata:current.data,local,remote:remoteAdapter(value=>observedStamp=value),persist:persistence(current.raw)});
        lastRemoteStamp=observedStamp;
        conflicts=result.conflicts;showConflicts();renderAccount();
        report(conflicts.length?'Sincronización parcial · '+conflicts.length+' pendientes sin sobrescribir':
          'Sincronización al día', conflicts.length?'warning':'connected');
      }catch(error){
        lastRemoteStamp=null;
        if(error.message==='PARTE_AUTH_REQUIRED'||error.message==='PARTE_ACCOUNT_NOT_ALLOWED'){owner=null;suppressAuto=true;renderAccount();report('Inicia sesión de nuevo. Los documentos locales siguen intactos.');}
        else report('Sincronización pendiente · guardado local','warning');
      }finally{
        setBusy(false);
        local.onSyncStatusChange?.();
        if(rerun){rerun=false;notifyChange();}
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
    login.addEventListener('submit',async event=>{
      event.preventDefault();if(busy)return;
      const input=login.elements.password, email=login.elements.email.value.trim(), submittedMode=mode;
      if(submittedMode!=='recovery'&&!email){report('Introduce tu correo electrónico.','signed-out');return;}
      if(submittedMode!=='reset'&&input.value.length<8){report('Mínimo 8 caracteres.','signed-out');return;}
      if(['signup','recovery'].includes(submittedMode)&&input.value!==login.elements.passwordConfirm.value){report('Las contraseñas no coinciden.','signed-out');return;}
      setBusy(true);report('Un momento…','syncing');
      try{
        const c=await ensureClient();
        if(submittedMode==='reset'){
          const result=await c.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname+'?nube=1'});if(result.error)throw result.error;
          setMode('login');report('Revisa tu correo para cambiar la contraseña.','signed-out');return;
        }
        if(submittedMode==='recovery'){
          const result=await c.auth.updateUser({password:input.value});if(result.error)throw result.error;
          setMode('login');
        }else if(submittedMode==='signup'){
          const result=await c.auth.signUp({email,password:input.value,options:{emailRedirectTo:location.origin+location.pathname+'?nube=1'}});
          if(result.error)throw result.error;
          if(result.data?.session){await c.auth.signOut({scope:'local'});throw Error('PARTE_CONFIRMATION_REQUIRED');}
          setMode('login');report('Confirma tu correo y después inicia sesión.','signed-out');return;
        }else{
          const result=await c.auth.signInWithPassword({email,password:input.value});if(result.error)throw result.error;
        }
        await verifyOwner();await activate();renderAccount();setBusy(false);await run();closeAfterLogin();
      }catch(error){
        if(submittedMode!=='reset'&&!recovering&&client)try{await client.auth.signOut({scope:'local'});}catch(_){}
        owner=null;renderAccount();
        const message=error.message==='PARTE_OWNER_MISMATCH'?'Este navegador pertenece a otra cuenta.':error.message==='PARTE_ACCOUNT_NOT_ALLOWED'?'Correo no autorizado.':submittedMode==='reset'?'No se pudo enviar el enlace. Inténtalo de nuevo.':error.code==='email_not_confirmed'?'Confirma tu correo antes de entrar.':'No se pudo completar el acceso. Revisa tus datos.';
        report(message,'signed-out');
      }finally{input.value='';login.elements.passwordConfirm.value='';setBusy(false);}
    });
    panel.addEventListener('click',async event=>{
      const action=event.target.closest('[data-action]')?.dataset.action;
      if(action==='close'){panel.close();return;}
      if(busy)return;
      if(action==='login'||action==='enroll'||action==='reset'){
        if(recovering&&action==='login'){try{await client?.auth.signOut({scope:'local'});}catch(_){}owner=null;}
        setMode(action==='enroll'?'signup':action==='reset'?'reset':'login');report('Sin sesión','signed-out');
      }
      if(action==='show-password'){
        const input=login.elements.password;const visible=input.type==='password';input.type=visible?'text':'password';
        $('parteCloudShowPassword').textContent=visible?'Ocultar':'Ver';$('parteCloudShowPassword').setAttribute('aria-label',visible?'Ocultar contraseña':'Mostrar contraseña');
      }
      if(action==='backup')downloadBackup();
      if(action==='activate'){try{await activate();await run();}catch(_){report('No se activó el guardado. Los datos locales se conservan.','warning');}}
      if(action==='sync')await run();
      if(action==='logout'){
        setBusy(true);
        try{const response=await client?.auth.signOut({scope:'local'});if(response?.error)throw Error('logout');owner=null;suppressAuto=true;backupFingerprint=null;setMode('login');conflicts=[];showConflicts();renderAccount();}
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
      if(recovering||busy||polling||document.hidden||!navigator.onLine||suppressAuto&&!owner)return;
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
      open().then(()=>{if(owner&&!recovering&&panel.open)closeAfterLogin();}).catch(()=>{});
    }
    return {
      notifyChange,beforeDelete,
      documentStatus(record) {
        try { return Core.documentSyncStatus(readMeta().data, record).then(status =>
          status !== 'local' && conflicts.some(entry => entry.kind === 'document' && entry.id === record.id) ? 'pending' : status); }
        catch (_) { return Promise.resolve('local'); }
      }
    };
  }
  window.ParteCloudUI={mount};
})();
