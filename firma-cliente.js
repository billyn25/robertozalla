(()=>{'use strict';
 const F=window.ParteFirma, cfg=window.PARTE_CLOUD_CONFIG||{}, $=id=>document.getElementById(id);
 const raw=location.hash.slice(1),form=$('acceptForm'),c=$('signature'),ctx=c.getContext('2d');let detail=null,ink=false,drawing=false,pdfUrl='',pdfBytes=null,previewDoc=null,previewPromise=null,viewerPromise=null,workerUrl='',page=1,renderGeneration=0,loading=false;
 const message=t=>{$('message').textContent=t||'';};
 const signatureDialog=$('signatureDialog');let draftInk=false,activePointer=null,savedSignature='',savedPixels=null;
 function reset(){ctx.clearRect(0,0,c.width,c.height);ink=false;draftInk=false;drawing=false;activePointer=null;savedSignature='';savedPixels=null;update();}
 function update(){const ready=!!detail&&detail.status==='pending'&&ink&&$('signer').value.trim().length>=2;
  $('accept').disabled=!ready||form.dataset.busy==='yes';$('acceptHint').hidden=!!ready;$('acceptHint').textContent=!$('signer').value.trim()?'Escribe tu nombre y pulsa Firmar para continuar.':$('signer').value.trim().length<2?'Escribe tu nombre completo.':!ink?'Pulsa Firmar para continuar.':'';
  $('startSignature').disabled=form.dataset.busy==='yes';$('startSignature').textContent=ink?'✓ Firma añadida · Editar':'Firmar';$('startSignature').classList.toggle('has-signature',ink);$('signatureInfo').textContent=ink?'Firma guardada. Puedes editarla antes de aceptar.':'Pulsa Firmar para abrir el recuadro.';
  $('saveSignature').disabled=!draftInk||drawing;
 }
 function point(e){const r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height];}
 function openSignature(){if(!detail||detail.status!=='pending'||form.dataset.busy==='yes'||signatureDialog.open)return;
  ctx.clearRect(0,0,c.width,c.height);if(savedPixels)ctx.putImageData(savedPixels,0,0);draftInk=ink;drawing=false;activePointer=null;update();signatureDialog.showModal();document.body.classList.add('signature-modal-open');}
 function closeSignature(){if(signatureDialog.open)signatureDialog.close();drawing=false;activePointer=null;draftInk=false;ctx.clearRect(0,0,c.width,c.height);document.body.classList.remove('signature-modal-open');update();}
 $('startSignature').onclick=openSignature;$('cancelSignature').onclick=closeSignature;signatureDialog.addEventListener('cancel',e=>{e.preventDefault();closeSignature();});
 signatureDialog.addEventListener('close',()=>{document.body.classList.remove('signature-modal-open');$('startSignature').focus();});
 $('saveSignature').onclick=()=>{if(!signatureDialog.open||!draftInk||drawing)return;savedSignature=c.toDataURL('image/png').split(',')[1];savedPixels=ctx.getImageData(0,0,c.width,c.height);ink=true;closeSignature();};
 c.addEventListener('pointerdown',e=>{if(!signatureDialog.open||activePointer!==null||e.isPrimary===false||(e.button!==0&&e.pointerType==='mouse'))return;e.preventDefault();activePointer=e.pointerId;drawing=true;c.setPointerCapture(e.pointerId);const [x,y]=point(e);ctx.beginPath();ctx.moveTo(x,y);ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=3.5;ctx.strokeStyle='#1b2b23';update();});
 c.addEventListener('pointermove',e=>{if(!signatureDialog.open||!drawing||activePointer!==e.pointerId)return;const [x,y]=point(e);ctx.lineTo(x,y);ctx.stroke();draftInk=true;update();});
 ['pointerup','pointercancel','lostpointercapture'].forEach(n=>c.addEventListener(n,e=>{if(activePointer!==e.pointerId)return;drawing=false;activePointer=null;update();}));
 $('clear').onclick=()=>{if(!signatureDialog.open)return;ctx.clearRect(0,0,c.width,c.height);draftInk=false;drawing=false;activePointer=null;update();};$('signer').oninput=update;
 // The original is always available, but a separate viewer click is not an acceptance requirement.
 const CDN='https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/legacy/build/';
 function viewer(){
  if(!viewerPromise)viewerPromise=Promise.all([new Promise((resolve,reject)=>{
   if(window.pdfjsLib?.getDocument)return resolve(window.pdfjsLib);
   const script=document.createElement('script');script.type='module';script.src=CDN+'pdf.min.mjs';script.integrity='sha384-8Nzt4NtLKsO5Ksqwrdc+JzLh0297H8590bi0lcBPKcMRxReio/DNZsRsiBMZydqe';script.crossOrigin='anonymous';script.referrerPolicy='no-referrer';
   script.onload=()=>window.pdfjsLib?.getDocument?resolve(window.pdfjsLib):reject(Error('Vista previa no disponible.'));script.onerror=()=>{script.remove();reject(Error('Vista previa no disponible.'));};document.head.append(script);
  }),fetch(CDN+'pdf.worker.min.mjs',{integrity:'sha384-h2OX4gf3I6e1sZFfB/7wpAKzqaygzUba1e7GWT5x1gZqWrNDRIrSERQHlEFPSfu+',credentials:'omit',referrerPolicy:'no-referrer'}).then(async r=>{if(!r.ok)throw Error('Vista previa no disponible.');return new Blob([await r.arrayBuffer()],{type:'text/javascript'});})]).then(([lib,worker])=>{if(workerUrl)URL.revokeObjectURL(workerUrl);workerUrl=URL.createObjectURL(worker);lib.GlobalWorkerOptions.workerSrc=workerUrl;return lib;}).catch(e=>{viewerPromise=null;throw e;});
  return viewerPromise;
 }
 async function getPreview(){if(!previewPromise)previewPromise=viewer().then(async lib=>{previewDoc=await lib.getDocument({data:pdfBytes.slice(),isEvalSupported:false,useSystemFonts:true,useWasm:false,disableFontFace:false}).promise;return previewDoc;}).catch(e=>{previewPromise=null;throw e;});return previewPromise;}
 async function renderPage(number){
  const gen=++renderGeneration;$('previewStatus').textContent='Preparando vista previa…';$('pageControls').hidden=true;$('zoomPreview').hidden=true;$('openPdf').disabled=true;
  try{const doc=await getPreview();if(gen!==renderGeneration)return;page=Math.max(1,Math.min(doc.numPages,number));const p=await doc.getPage(page);if(gen!==renderGeneration)return;
   const vp0=p.getViewport({scale:1}),width=Math.max(250,$('previewPage').clientWidth||320),zoom=$('previewPage').classList.contains('is-zoomed')?1.8:1,scale=Math.min(3,width*zoom*Math.min(devicePixelRatio||1,2)/vp0.width),vp=p.getViewport({scale});const canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);canvas.setAttribute('aria-label','Página '+page+' de '+doc.numPages);
   await p.render({canvasContext:canvas.getContext('2d'),canvas,viewport:vp}).promise;if(gen!==renderGeneration)return;$('previewPage').replaceChildren(canvas);$('pageNumber').textContent=page+' / '+doc.numPages;$('prevPage').disabled=page===1;$('nextPage').disabled=page===doc.numPages;$('pageControls').hidden=doc.numPages===1;$('previewStatus').textContent='Página '+page+' de '+doc.numPages+($('previewPage').classList.contains('is-zoomed')?' · Desliza para ver el resto':'');$('zoomPreview').hidden=false;
  }catch(e){if(gen===renderGeneration){$('previewStatus').textContent='No se pudo mostrar la vista previa. Pulsa Descargar para revisarlo.';$('previewPage').replaceChildren();}}
  finally{if(gen===renderGeneration)$('openPdf').disabled=false;}
 }
 function documentLabel(){return detail?.document_type==='Presupuesto'?'presupuesto':'documento';}
 function setZoom(zoom){$('previewPage').classList.toggle('is-zoomed',zoom);$('zoomPreview').setAttribute('aria-pressed',String(zoom));$('zoomPreview').textContent=zoom?'Reducir':'Ampliar';if(!zoom)$('previewPage').scrollLeft=0;}
 $('zoomPreview').onclick=()=>{setZoom($('zoomPreview').getAttribute('aria-pressed')!=='true');void renderPage(page);};
 function closePreview(){setZoom(false);renderGeneration++;$('preview').hidden=true;$('openPdf').setAttribute('aria-expanded','false');$('openPdf').disabled=false;$('openPdf').textContent='Ver '+documentLabel();}
 $('openPdf').onclick=()=>{if(!$('preview').hidden){closePreview();return;}if(!pdfBytes)return;$('preview').hidden=false;$('openPdf').setAttribute('aria-expanded','true');$('openPdf').textContent='Ocultar '+documentLabel();void renderPage(page);};
 $('closePreview').onclick=closePreview;$('prevPage').onclick=()=>void renderPage(page-1);$('nextPage').onclick=()=>void renderPage(page+1);
 async function request(name,body){
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.url||'')||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(cfg.publishableKey||''))throw Error('El servicio de firma no está disponible.');
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);let r;try{r=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:cfg.publishableKey,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});if(!r.ok)throw Error('No se pudo completar la solicitud. Comprueba tu conexión e inténtalo de nuevo.');return await r.json();}catch(e){if(e.name==='AbortError')throw Error('La conexión tarda más de lo esperado. Vuelve a intentarlo.');throw e;}finally{clearTimeout(timeout);}

 }
 async function show(result){
  if(!result){$('subtitle').textContent='Este enlace ya no está disponible.';message('Pide al instalador un nuevo enlace.');return;}
  const bytes=await F.checkPdf(result);detail=result;if(!pdfBytes){pdfBytes=bytes;pdfUrl=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));}
  $('openPdf').textContent='Ver '+documentLabel();$('signedDownload').textContent='Descargar '+documentLabel()+' firmado';$('downloadOriginal').href=pdfUrl;$('downloadOriginal').download=F.fileName(result);
  $('documentTitle').textContent=result.document_type+' · '+result.document_number;$('pageTitle').textContent='Revisar y firmar';$('subtitle').textContent='Revisa el '+documentLabel()+' antes de aceptarlo.';$('expiry').textContent='Enlace disponible hasta '+F.time(result.expires_at);$('document').hidden=false;
  if(result.status==='accepted'){form.hidden=true;$('accepted').hidden=false;$('document').classList.add('is-accepted');$('pageTitle').textContent='Firma completada';$('acceptedTitle').textContent='✓ '+(documentLabel()==='presupuesto'?'Presupuesto firmado':'Documento firmado');$('acceptedDetails').textContent='Firmado por '+result.signer+(result.signer_dni?' · DNI/NIE indicado: '+result.signer_dni:'')+' · '+F.time(result.accepted_at);$('subtitle').textContent='Tu aceptación se ha registrado correctamente.';reset();message('');$('acceptedTitle').setAttribute('tabindex','-1');$('acceptedTitle').focus({preventScroll:true});window.scrollTo(0,0);return;}
  if(result.status!=='pending')throw Error('El documento no está pendiente de autorización.');
  $('document').classList.remove('is-accepted');$('consent').textContent=result.consent;form.hidden=false;update();
 }
 form.addEventListener('submit',e=>e.preventDefault());
 $('accept').addEventListener('click',async()=>{if(!detail||detail.status!=='pending'||!ink||!savedSignature||signatureDialog.open||form.dataset.busy==='yes'||!form.reportValidity())return;form.dataset.busy='yes';$('accept').textContent='Guardando aceptación…';update();message('Guardando tu autorización…');
  try{const result=await request('parte_firma_accept',{p_token:raw,p_pdf_hash:detail.pdf_hash,p_signer:$('signer').value.trim(),p_dni:$('signerDni').value.trim()||null,p_signature:savedSignature});if(!result||result.status!=='accepted')throw Error('El enlace ha caducado o se ha anulado.');await show(result);}
  catch(error){message(error.message||'No se pudo guardar.');}
  finally{form.dataset.busy='no';$('accept').textContent='Aceptar y firmar';update();}
 });
 $('signedDownload').onclick=async()=>{if(!detail)return;$('signedDownload').disabled=true;try{message('Preparando copia autorizada…');F.download(await F.signedPdf(detail),F.fileName(detail,true));message('');}catch(e){message(e.message+' Tu firma sigue guardada. Puedes volver a intentarlo.');}finally{$('signedDownload').disabled=false;}};
 // Keep blob URLs valid through Safari's PDF viewer and back/forward cache; the browser releases them when the document is destroyed.
 async function load(){if(loading)return;loading=true;$('loading').hidden=false;$('retry').hidden=true;message('');$('subtitle').textContent='Cargando el documento privado…';
  const slow=setTimeout(()=>{$('loading').lastChild.textContent=' La conexión está tardando un poco…';},4000);
  try{if(!F.validToken(raw)){await show(null);return;}await show(await request('parte_firma_open',{p_token:raw}));}
  catch(e){$('subtitle').textContent='No se pudo abrir el documento.';message(e.message||'Comprueba tu conexión.');$('retry').hidden=false;}
  finally{clearTimeout(slow);$('loading').hidden=true;$('loading').lastChild.textContent=' Preparando documento…';loading=false;}}
 $('retry').onclick=load;void load();
})();
