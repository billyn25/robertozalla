(()=>{'use strict';
 const F=window.ParteFirma, cfg=window.PARTE_CLOUD_CONFIG||{}, $=id=>document.getElementById(id);
 const raw=location.hash.slice(1),form=$('acceptForm'),c=$('signature'),ctx=c.getContext('2d');let detail=null,ink=false,drawing=false,viewed=false,pdfUrl='';
 const message=t=>{$('message').textContent=t||'';};
 function reset(){ctx.clearRect(0,0,c.width,c.height);ink=false;drawing=false;update();}
 function update(){$('accept').disabled=!ink||!viewed||!$('signer').value.trim()||form.dataset.busy==='yes';}
 function point(e){const r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height];}
 c.addEventListener('pointerdown',e=>{if(e.button!==0&&e.pointerType==='mouse')return;e.preventDefault();drawing=true;c.setPointerCapture(e.pointerId);const [x,y]=point(e);ctx.beginPath();ctx.moveTo(x,y);ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=3.5;ctx.strokeStyle='#1b2b23';});
 c.addEventListener('pointermove',e=>{if(!drawing)return;const [x,y]=point(e);ctx.lineTo(x,y);ctx.stroke();ink=true;update();});['pointerup','pointercancel','lostpointercapture'].forEach(n=>c.addEventListener(n,()=>{drawing=false;}));
 $('clear').onclick=reset;$('signer').oninput=update;
 for(const id of ['openPdf','downloadOriginal'])$(id).addEventListener('click',()=>{viewed=true;update();});
 async function request(name,body){
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.url||'')||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(cfg.publishableKey||''))throw Error('El servicio de firma no está disponible.');
  const r=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:cfg.publishableKey,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('No se pudo completar la solicitud. Comprueba tu conexión e inténtalo de nuevo.');
  return r.json();
 }
 async function show(result){
  if(!result){$('subtitle').textContent='Este enlace ya no está disponible.';message('Pide al instalador un nuevo enlace.');return;}
  const bytes=await F.checkPdf(result);detail=result;if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  $('openPdf').href=pdfUrl;$('downloadOriginal').href=pdfUrl;$('downloadOriginal').download=F.fileName(result);
  $('documentTitle').textContent=result.document_type+' · '+result.document_number;$('subtitle').textContent='Revisa el documento antes de autorizarlo.';$('expiry').textContent='Enlace disponible hasta '+F.time(result.expires_at);$('document').hidden=false;
  if(result.status==='accepted'){form.hidden=true;$('accepted').hidden=false;$('acceptedDetails').textContent='Firmado por '+result.signer+(result.signer_dni?' · DNI/NIE indicado: '+result.signer_dni:'')+' · '+F.time(result.accepted_at);$('subtitle').textContent='La autorización está guardada correctamente.';reset();message('');return;}
  if(result.status!=='pending')throw Error('El documento no está pendiente de autorización.');
  $('consent').textContent=result.consent;form.hidden=false;update();
 }
 form.addEventListener('submit',async e=>{e.preventDefault();if(!detail||!ink||!viewed||form.dataset.busy==='yes'||!form.reportValidity())return;form.dataset.busy='yes';update();message('Guardando tu autorización…');
  try{const result=await request('parte_firma_accept',{p_token:raw,p_pdf_hash:detail.pdf_hash,p_signer:$('signer').value.trim(),p_dni:$('signerDni').value.trim()||null,p_signature:c.toDataURL('image/png').split(',')[1]});if(!result||result.status!=='accepted')throw Error('El enlace ha caducado o se ha anulado.');await show(result);}
  catch(error){message(error.message||'No se pudo guardar.');}
  finally{form.dataset.busy='no';update();}
 });
 $('signedDownload').onclick=async()=>{if(!detail)return;$('signedDownload').disabled=true;try{message('Preparando copia autorizada…');F.download(await F.signedPdf(detail),F.fileName(detail,true));message('');}catch(e){message(e.message+' Tu firma sigue guardada. Puedes volver a intentarlo.');}finally{$('signedDownload').disabled=false;}};
 window.addEventListener('pagehide',()=>{if(pdfUrl)URL.revokeObjectURL(pdfUrl);});
 (async()=>{try{if(!F.validToken(raw))return show(null);await show(await request('parte_firma_open',{p_token:raw}));}catch(e){$('subtitle').textContent='No se pudo abrir el documento.';message(e.message);}})();
})();
