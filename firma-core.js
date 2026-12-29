(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ParteFirma=api;})(typeof globalThis==='object'?globalThis:this,()=>{
 'use strict';
 const MAX_PDF=4*1024*1024;
 const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 const token=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
 const validToken=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
 async function digest(data){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof data==='string'?new TextEncoder().encode(data):data)));}
 function to64(bytes){let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s);}
 function from64(value){const s=atob(value),out=new Uint8Array(s.length);for(let i=0;i<s.length;i++)out[i]=s.charCodeAt(i);return out;}
 function link(raw){if(!validToken(raw))throw Error('Enlace no válido.');return new URL('/firma-cliente.html#'+raw,location.origin).href;}
 async function checkPdf(detail){
  if(typeof detail?.pdf!=='string'||detail.pdf.length>5592410||!validToken(detail.pdf_hash))throw Error('El PDF no está disponible.');
  const bytes=from64(detail.pdf);
  if(bytes.length>MAX_PDF||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-'||await digest(bytes)!==detail.pdf_hash)throw Error('No se pudo verificar el PDF original. No firmes este documento.');
  return bytes;
 }
 const statusLabel=s=>({accepted:'Autorizado',pending:'Pendiente de firma',canceled:'Enlace anulado',expired:'Enlace caducado'})[s]||'Sin solicitud de firma';
 const time=s=>s?new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'}).format(new Date(s)):'';
 function fileName(detail,accepted=false){return ((detail.document_type||'Documento')+'_'+(detail.document_number||'')).replace(/[^\p{L}\p{N}_.-]+/gu,'_').slice(0,130)+(accepted?'_autorizado':'')+'.pdf';}
 function download(bytes,name){const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 let pdfLibPromise;
 async function pdfLib(){
  if(globalThis.PDFLib?.PDFDocument)return globalThis.PDFLib;
  if(!pdfLibPromise)pdfLibPromise=new Promise((resolve,reject)=>{
   const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';s.integrity='sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI';s.crossOrigin='anonymous';s.referrerPolicy='no-referrer';
   s.onload=()=>globalThis.PDFLib?.PDFDocument?resolve(globalThis.PDFLib):reject(Error('No se cargó el generador de PDF firmado.'));
   s.onerror=()=>reject(Error('No se cargó el generador de PDF firmado.'));document.head.append(s);
  }).catch(e=>{pdfLibPromise=null;throw e;});
  return pdfLibPromise;
 }
 function drawEvidenceName(name){const c=document.createElement('canvas');c.width=1000;c.height=100;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#162d24';ctx.font='36px sans-serif';ctx.textBaseline='middle';ctx.fillText(String(name),4,50,992);return c.toDataURL('image/png');}
 async function signedPdf(detail){
  const bytes=await checkPdf(detail);
  if(detail.status!=='accepted'||!detail.accepted_at||!detail.signer||!detail.signature)throw Error('La autorización aún no está firmada.');
  const lib=await pdfLib(),doc=await lib.PDFDocument.load(bytes,{updateMetadata:false}),page=doc.addPage([595.28,841.89]);
  const normal=await doc.embedFont(lib.StandardFonts.Helvetica),bold=await doc.embedFont(lib.StandardFonts.HelveticaBold),ink=lib.rgb(.1,.18,.15),green=lib.rgb(.12,.42,.27),muted=lib.rgb(.28,.35,.32);
  const text=(s,y,size=12,font=normal,color=ink)=>page.drawText(s,{x:42,y,size,font,color,maxWidth:511,lineHeight:size*1.35});
  page.drawRectangle({x:0,y:780,width:595,height:62,color:green});
  page.drawText('AUTORIZACIÓN DEL CLIENTE',{x:42,y:806,size:19,font:bold,color:lib.rgb(1,1,1)});
  text('Aceptación electrónica del documento adjunto',742,14,bold);
  text('Documento: '+String(detail.document_type).replace(/[^\x20-\x7eÀ-ÿ]/g,'?'),714,12,bold);
  text('N.º '+String(detail.document_number).replace(/[^\x20-\x7eÀ-ÿ]/g,'?').slice(0,120),692);
  text('Fecha de aceptación (Madrid): '+time(detail.accepted_at),665);
  text('Firmante (nombre indicado por el cliente):',633,12,bold);
  try{normal.encodeText(String(detail.signer));text(String(detail.signer),605,16,normal);}
  catch(_){const name=await doc.embedPng(drawEvidenceName(detail.signer));page.drawImage(name,{x:42,y:579,width:510,height:51});}
  text('DNI/NIE indicado: '+(detail.signer_dni||'No facilitado'),563,11);
  text('Declaración de aceptación:',536,12,bold);
  text(String(detail.consent),514,12);
  text('Firma trazada por el cliente:',450,12,bold);
  const png=await doc.embedPng(from64(detail.signature));const scale=Math.min(480/png.width,170/png.height);page.drawRectangle({x:42,y:251,width:511,height:181,borderColor:lib.rgb(.71,.76,.73),borderWidth:1});page.drawImage(png,{x:50,y:255,width:png.width*scale,height:png.height*scale});
  text('Huella SHA-256 del PDF original aceptado:',221,11,bold);
  text(detail.pdf_hash,199,9,normal,muted);
  text('Este anexo vincula la aceptación a la copia original conservada.',160,11);
  text('Firma electrónica mediante enlace privado; identidad declarada, sin certificado cualificado.',139,10,normal,muted);
  return doc.save();
 }
 return {MAX_PDF,token,validToken,digest,to64,from64,link,checkPdf,statusLabel,time,fileName,download,signedPdf};
});
