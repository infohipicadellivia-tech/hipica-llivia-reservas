/* Hípica de Llívia | Acceso por enlace, modo seguro de preproducción.
   NO habilitar el envío de firma real antes de pruebas end-to-end. */
(() => {
 'use strict';
 const p=new URLSearchParams(location.search),token=p.get('boarding_sign_token');
 if(token===null)return;
 p.delete('boarding_sign_token');history.replaceState(history.state,'',location.pathname+(p.toString()?'?'+p:'')+location.hash);
 const init=()=>{
  const app=document.getElementById('app');if(app)app.hidden=true;
  const root=document.createElement('main');root.id='boardingSigning';
  root.style.cssText='font-family:system-ui;max-width:760px;margin:24px auto;padding:24px;line-height:1.5';
  const title=document.createElement('h1');title.textContent='Hípica de Llívia · Contrato de pupilaje';
  const msg=document.createElement('p');msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');
  const info=document.createElement('div');const pdfBtn=document.createElement('button');pdfBtn.type='button';pdfBtn.textContent='Consultar PDF';pdfBtn.disabled=true;
  const signNote=document.createElement('p');signNote.textContent='La firma está deshabilitada hasta completar la prueba de aceptación, archivo y recuperación de errores.';
  root.append(title,msg,info,pdfBtn,signNote);document.body.appendChild(root);
  if(!/^[0-9a-f]{64}$/.test(token)){msg.textContent='Enlace inválido.';return;}
  const invoke=async()=>{
   if(typeof db==='undefined'||!db?.functions?.invoke)throw new Error('CLIENT_NOT_READY');
   const {data,error}=await db.functions.invoke('view-boarding-contract-for-signing',{body:{token}});
   if(error){let code='DOCUMENT_UNAVAILABLE';try{const body=await error.context?.json();code=body?.error||code;}catch{}throw new Error(code);}
   if(!data?.success||!data.pdf_url)throw new Error(data?.error||'DOCUMENT_UNAVAILABLE');return data;
  };
  let signedUrl=null,expires=0;
  const load=async()=>{msg.textContent='Validando enlace…';try{const r=await invoke();signedUrl=r.pdf_url;expires=Date.now()+Math.min(Number(r.pdf_url_expires_in)||60,60)*1000;info.textContent=`Caballo: ${r.horse_name||''} · Propietario: ${r.owner_name||''} · Versión: ${r.contract_version}`;pdfBtn.disabled=false;msg.textContent='Documento disponible para consulta.';return true;}catch(e){msg.textContent=e.message==='TOKEN_INVALID_OR_EXPIRED'?'Enlace inválido, caducado o revocado.':'No se pudo consultar el documento. Solicita ayuda a Administración.';pdfBtn.disabled=true;return false;}};
  pdfBtn.addEventListener('click',async()=>{const w=window.open('about:blank','_blank');if(w)w.opener=null;if(!signedUrl||Date.now()>expires-5000){if(!await load()){w?.close();return;}}if(w)w.location.replace(signedUrl);else{const a=document.createElement('a');a.href=signedUrl;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Abrir PDF';root.append(a);}});
  load();
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
