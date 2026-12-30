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
 // Historic Plantillas PDFs don't have a signature widget. Identify the exact
 // empty paired signature boxes emitted by our jsPDF renderer, never guess from
 // a loose label or a fixed page number. Unknown layouts retain the annex only.
 const MM=72/25.4,close=(a,b)=>Math.abs(a-b)<.3;
 function findClientSignatureBox(lib,doc){
  try{
   if(doc.getProducer()!=='jsPDF 2.5.1'||doc.getPageCount()<1||doc.getPageCount()>2)return null;
   const page=doc.getPage(doc.getPageCount()-1),size=page.getSize(),crop=page.getCropBox(),media=page.getMediaBox();
   if(page.getRotation().angle!==0||!close(size.width,210*MM)||!close(size.height,297*MM)||![crop,media].every(b=>close(b.x,0)&&close(b.y,0)&&close(b.width,size.width)&&close(b.height,size.height)))return null;
   const contents=page.node.Contents();
   const streams=contents instanceof lib.PDFArray?contents.asArray().map(r=>doc.context.lookup(r)):[doc.context.lookup(contents)];
   const num='(-?\\d+(?:\\.\\d+)?)';
   const rect=[num,num,num,num].join('\\s+')+'\\s+re\\s+S\\s+';
   const label=t=>'BT\\s+\\/F2\\s+6\\.2\\s+Tf\\s+[^\\n]*\\s+TL\\s+[^\\n]*\\s+rg\\s+'+num+'\\s+'+num+'\\s+Td\\s+\\('+t+'\\)\\s+Tj\\s+ET\\s+';
   const pair=new RegExp(rect+label('FIRMA DEL CLIENTE')+'0\\.73\\s+0\\.78\\s+0\\.75\\s+RG\\s+[^\\n]*\\s+w\\s+'+rect+label('RECIBÍ / FIRMA DEL TÉCNICO'),'g');
   const found=[];
   for(const stream of streams){
    if(!(stream instanceof lib.PDFRawStream))continue;
    const raw=new TextDecoder('windows-1252').decode(lib.decodePDFRawStream(stream).decode());
    if((raw.match(/\(FIRMA DEL CLIENTE\) Tj/g)||[]).length>1)return null;
    for(const m of raw.matchAll(pair)){
     const [x,top,w,h,lx,ly,x2,t2,w2,h2,l2x,l2y]=m.slice(1).map(Number);
     if(close(x,7*MM)&&close(w,96.5*MM)&&close(h,-15.5*MM)&&close(lx,x+2.5*MM)&&close(ly,top-3.8*MM)&&close(x2,x+w+3*MM)&&close(t2,top)&&close(w2,w)&&close(h2,h)&&close(l2x,x2+2.5*MM)&&close(l2y,ly)&&top+h>0&&top<=size.height)found.push({page,x,top,width:w,height:-h});
    }
   }
   return found.length===1?found[0]:null;
  }catch(_){return null;}
 }
 function fitNameLines(name,width,measure){
  const chars=Array.from(String(name).trim()),lines=[];let line='';
  for(const char of chars){
   if(line&&measure(line+char)>width){
    lines.push(line.trimEnd());line='';
    if(lines.length===2){
     const suffix='… (ver anexo)';let last=lines[1];while(last&&measure(last+suffix)>width)last=Array.from(last).slice(0,-1).join('');
     lines[1]=last.trimEnd()+suffix;return lines;
    }
   }
   line+=char;
  }
  if(line)lines.push(line.trimEnd());return lines;
 }
 async function putSignatureInBox(doc,box,detail,normal,png,ink){
  if(!box)return;
  const {page,x,top,width,height}=box,bottom=top-height,left=x+7,available=176,size=7;
  const draw=(text,y)=>page.drawText(text,{x:left,y,size,font:normal,color:ink});
  let nameLines;
  try{
   normal.encodeText(String(detail.signer));
   nameLines=fitNameLines(String(detail.signer),available,t=>normal.widthOfTextAtSize(t,size));
   nameLines.forEach((line,i)=>draw(line,top-18-i*7.5));
  }catch(_){
   // Non-WinAnsi names are rendered as text on a transparent canvas; full name also appears in the annex.
   if(typeof document==='undefined')draw('Nombre: ver anexo',top-18);
   else{
    const c=document.createElement('canvas');c.width=704;c.height=64;const ctx=c.getContext('2d');ctx.font='28px sans-serif';ctx.fillStyle='#192e26';ctx.textBaseline='top';
    const lines=fitNameLines(String(detail.signer),700,t=>ctx.measureText(t).width);
    lines.forEach((line,i)=>ctx.fillText(line,0,i*30));const embedded=await doc.embedPng(c.toDataURL('image/png'));
    page.drawImage(embedded,{x:left,y:top-27,width:176,height:16});
   }
  }
  draw('DNI/NIE: '+(detail.signer_dni||'No facilitado'),top-33);
  draw('Fecha: '+time(detail.accepted_at),top-40);
  const maxW=width-190,maxH=height-15,scale=Math.min(maxW/png.width,maxH/png.height),w=png.width*scale,h=png.height*scale;
  page.drawImage(png,{x:x+183+(maxW-w)/2,y:bottom+3+(maxH-h)/2,width:w,height:h});
 }
 async function signedPdf(detail){
  const bytes=await checkPdf(detail);
  if(detail.status!=='accepted'||!detail.accepted_at||!detail.signer||!detail.signature)throw Error('La autorización aún no está firmada.');
  const lib=await pdfLib(),doc=await lib.PDFDocument.load(bytes,{updateMetadata:false}),box=findClientSignatureBox(lib,doc),page=doc.addPage([595.28,841.89]);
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
  const png=await doc.embedPng(from64(detail.signature));await putSignatureInBox(doc,box,detail,normal,png,ink);const scale=Math.min(480/png.width,170/png.height);page.drawRectangle({x:42,y:251,width:511,height:181,borderColor:lib.rgb(.71,.76,.73),borderWidth:1});page.drawImage(png,{x:50,y:255,width:png.width*scale,height:png.height*scale});
  text('Huella SHA-256 del PDF original aceptado:',221,11,bold);
  text(detail.pdf_hash,199,9,normal,muted);
  text('Este anexo vincula la aceptación a la copia original conservada.',160,11);
  text('Firma electrónica mediante enlace privado; identidad declarada, sin certificado cualificado.',139,10,normal,muted);
  return doc.save();
 }
 return {MAX_PDF,token,validToken,digest,to64,from64,link,checkPdf,statusLabel,time,fileName,download,signedPdf,findClientSignatureBox,fitNameLines};
});
