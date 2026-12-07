import { estado } from './estado.js';
import { obtener, listar, guardar, eliminar, reemplazarTablas, copia } from './db.js';
import { generarPDF, nombrePDF } from './pdf.js';
import { hoy, aviso } from './utilidades.js';

const scopes=()=>estado.modo==='gestion'?['https://graph.microsoft.com/Sites.Manage.All','https://graph.microsoft.com/Files.ReadWrite']:['https://graph.microsoft.com/Files.ReadWrite','https://graph.microsoft.com/Files.ReadWrite.All'];
const BASE='https://graph.microsoft.com/v1.0';
export const predeterminada={id:1,clientId:'',tenantId:'',siteId:'',listas:{Clientes:'',Bonos:'',Albaranes:'',Servicios:'',Ajustes:''},tecnico:'',subirAGestion:false,carpetaOneDrive:null,subirPdfSharePoint:false,carpetaSharePoint:'Albaranes app',demo:false};
let configuracion,msalApp,procesando=false;
export async function config(){return configuracion||(configuracion={...predeterminada,listas:{...predeterminada.listas},...await obtener('ajustesM365',1)});}
export function validarConfig(c){
  if(!c||typeof c!=='object'||Array.isArray(c))throw new Error('Configuración Microsoft 365 no válida.');
  const salida={...predeterminada};
  for(const k of ['clientId','tenantId','siteId','tecnico','carpetaSharePoint'])if(c[k]!==undefined){if(typeof c[k]!=='string'||c[k].length>500)throw new Error('Revisa el campo '+k);salida[k]=c[k].trim();}
  for(const k of ['demo','subirAGestion','subirPdfSharePoint'])if(c[k]!==undefined){if(typeof c[k]!=='boolean')throw new Error('Revisa '+k);salida[k]=c[k];}
  salida.listas={...predeterminada.listas};for(const k of Object.keys(salida.listas))if(c.listas?.[k]!==undefined){if(typeof c.listas[k]!=='string'||c.listas[k].length>200)throw new Error('Lista no válida');salida.listas[k]=c.listas[k].trim();}
  if(c.carpetaOneDrive){if(typeof c.carpetaOneDrive.id!=='string')throw new Error('Carpeta no válida');salida.carpetaOneDrive={id:c.carpetaOneDrive.id,nombre:String(c.carpetaOneDrive.nombre||''),ruta:String(c.carpetaOneDrive.ruta||''),driveId:String(c.carpetaOneDrive.driveId||'')};}
  if(salida.tenantId&&!/^[a-zA-Z0-9.-]+$/.test(salida.tenantId))throw new Error('Tenant no válido.');
  if(salida.carpetaSharePoint.split('/').some(s=>s==='..'||s==='.'||/[\\:*?"<>|]/.test(s)))throw new Error('Ruta de SharePoint no válida.');
  return salida;
}
export async function guardarConfig(c){if(estado.sincronizando)throw new Error('Espera a que termine la sincronización de la carpeta.');const nueva=validarConfig(c),anterior=await config();if(procesando)throw new Error('Espera a que termine la subida.');if(anterior.demo!==nueva.demo||anterior.siteId!==nueva.siteId||JSON.stringify(anterior.listas)!==JSON.stringify(nueva.listas)){if((await listar('colaSubida')).length)throw new Error('Hay subidas pendientes. Resuélvelas antes de cambiar de entorno.');await reemplazarTablas({spClientes:[],spBonos:[],spAlbaranes:[],spServicios:[],spMeta:[]});}await guardar('ajustesM365',nueva);configuracion=nueva;if(anterior.demo!==nueva.demo||anterior.clientId!==nueva.clientId||anterior.tenantId!==nueva.tenantId)msalApp=null;marcarDemo();}
function marcarDemo(){document.getElementById('modo-demo')?.remove();if(configuracion?.demo){const d=document.createElement('div');d.id='modo-demo';d.textContent='MODO DEMOSTRACIÓN';document.querySelector('header').after(d);}}
export async function importarEnlace(){if(!location.hash.startsWith('#config='))return;try{const texto=location.hash.slice(8).replace(/-/g,'+').replace(/_/g,'/');const c=validarConfig(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(texto),c=>c.charCodeAt(0)))));if(confirm(`Conectar con: ${c.demo?'MODO DEMOSTRACIÓN':'sitio GestionTQM'}\nSitio: ${c.siteId||'sin configurar'}\nListas: ${Object.entries(c.listas).map(([k,v])=>k+': '+(v||'sin configurar')).join('\n')}\n¿Guardar esta configuración?`))await guardarConfig(c);}catch(e){aviso(e.message,true);}finally{history.replaceState(null,'',location.pathname+location.search+'#ajustes');}}
export async function enlaceConfig(){const c={...await config()};delete c.tecnico;delete c.carpetaOneDrive;delete c.id;const bytes=new TextEncoder().encode(JSON.stringify(c));return location.origin+location.pathname+'#config='+btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
export async function iniciarM365(){await config();await importarEnlace();marcarDemo();const c=await config();if(c.demo)await prepararDemo();if(!c.demo&&c.clientId&&c.tenantId){msalApp=new window.msal.PublicClientApplication({auth:{clientId:c.clientId,authority:'https://login.microsoftonline.com/'+c.tenantId,redirectUri:location.origin+location.pathname,navigateToLoginRequestUrl:false},cache:{cacheLocation:'localStorage'}});await msalApp.initialize();const r=await msalApp.handleRedirectPromise();if(r?.account){msalApp.setActiveAccount(r.account);if(r.state?.startsWith('#')&&!r.state.startsWith('#config='))history.replaceState(null,'',location.pathname+location.search+r.state);}else if(!msalApp.getActiveAccount())msalApp.setActiveAccount(msalApp.getAllAccounts()[0]||null);}}
export function cuenta(){return configuracion?.demo?{username:'Técnico de demostración'}:msalApp?.getActiveAccount();}
export async function conectar(){if((await config()).demo){if(estado.modo==='gestion')await sincronizar();return;}if(!msalApp){await iniciarM365();if(!msalApp)throw new Error('Configura primero clientId y tenantId en Avanzado.');}await msalApp.loginRedirect({scopes:scopes(),prompt:'select_account',state:location.hash||'#ajustes'});}
export async function desconectar(){if((await config()).demo)return;await msalApp?.logoutRedirect({account:cuenta(),postLogoutRedirectUri:location.origin+location.pathname});}
async function token(){if(!msalApp||!cuenta())throw new Error('Conecta con Microsoft 365 para continuar.');try{return (await msalApp.acquireTokenSilent({scopes:scopes(),account:cuenta()})).accessToken;}catch(e){if(e instanceof window.msal.InteractionRequiredAuthError){await msalApp.acquireTokenRedirect({scopes:scopes(),account:cuenta(),state:location.hash});throw new Error('Completa el inicio de sesión.');}throw e;}}
export async function graph(ruta,{method='GET',body,headers={}}={}){
  if((await config()).demo)return graphDemo(ruta,{method,body});
  const url=ruta.startsWith('https://')?new URL(ruta):new URL(BASE+ruta);
  if(url.origin!=='https://graph.microsoft.com'||!url.pathname.startsWith('/v1.0/'))throw new Error('Dirección Graph no permitida.');
  const acceso=await token();
  for(let intento=0;intento<5;intento++){
    const r=await fetch(url,{method,headers:{Authorization:'Bearer '+acceso,...(body instanceof Blob?{'Content-Type':body.type||'application/octet-stream'}:body?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?undefined:body instanceof Blob?body:JSON.stringify(body)});
    if([429,503].includes(r.status)&&intento<4){const retry=r.headers.get('Retry-After');const espera=retry?(Number.isFinite(Number(retry))?Number(retry)*1000:Math.max(0,Date.parse(retry)-Date.now())):1000*2**intento;await new Promise(ok=>setTimeout(ok,espera));continue;}
    if(!r.ok){const datos=await r.json().catch(()=>({}));const e=new Error([401,403].includes(r.status)?'Tu cuenta no tiene acceso al sitio GestionTQM':`Microsoft 365 (${r.status}): ${datos.error?.message||'No se pudo completar la operación.'}`);e.status=r.status;throw e;}
    return r.status===204?null:r.json();
  }
}
export async function paginas(ruta,opciones){const filas=[];while(ruta){const r=await graph(ruta,opciones);filas.push(...r.value);ruta=r['@odata.nextLink'];}return filas;}
const enc=encodeURIComponent;
function lista(c,n){if(!c.siteId||!c.listas[n])throw new Error('Configura el sitio y la lista '+n+' en Ajustes.');return `/sites/${enc(c.siteId)}/lists/${enc(c.listas[n])}`;}
export function leerReglasCobro(ajustes){try{const a=ajustes.find(a=>a.Title==='ReglasCobro');const texto=typeof a?.ValorLargo==='string'&&a.ValorLargo.trim()?a.ValorLargo:a?.Valor;const reglas=JSON.parse(texto);if(reglas?.version!==1||!reglas.planes||typeof reglas.planes!=='object'||Array.isArray(reglas.planes)||Object.values(reglas.planes).some(p=>!p||typeof p!=='object'||Array.isArray(p)||['horas','salidas','precioHora','precioSalida'].some(k=>p[k]!=null&&(typeof p[k]!=='number'||!Number.isFinite(p[k])||p[k]<0))))return null;return reglas;}catch{return null;}}
export async function sincronizar(){if(estado.modo!=='gestion')throw new Error('Selecciona el modo Conectada a Gestión TQM.');const c=await config();if(c.demo)await prepararDemo();const columnas={};for(const n of ['Clientes','Bonos','Albaranes','Servicios','Ajustes']){columnas[n]=(await paginas(lista(c,n)+'/columns')).flatMap(x=>x.lookup?[x.name,x.name+'LookupId']:[x.name]) /* Graph llama «Servicio» a la columna de búsqueda; su valor se escribe como «ServicioLookupId». */;}
  const datos={};for(const n of ['Clientes','Bonos','Albaranes','Servicios','Ajustes'])datos[n]=(await paginas(lista(c,n)+'/items?expand=fields')).map(x=>({...x.fields,id:String(x.id)}));
  const precio=Number(datos.Ajustes.find(a=>a.Title==='PrecioHora')?.Valor)||45;
  if(await config()!==c)throw new Error('La configuración cambió durante la actualización. Vuelve a actualizar.');
  await reemplazarTablas({spClientes:datos.Clientes.filter(c=>![false,0,'No','false'].includes(c.Activo)),spBonos:datos.Bonos,spAlbaranes:datos.Albaranes,spServicios:datos.Servicios.filter(s=>s.Estado==='Activo'),spMeta:[{id:1,ultimaSincronizacion:new Date().toISOString(),columnas,precioHora:precio,reglasCobro:leerReglasCobro(datos.Ajustes)}]});
  window.dispatchEvent(new Event('gestion-actualizada'));aviso('Datos de Gestión TQM actualizados.');
}
export async function mantenimiento(){if(estado.modo!=='gestion')return;if(!cuenta())return;try{const m=await obtener('spMeta',1);if(navigator.onLine&&(!m||Date.now()-Date.parse(m.ultimaSincronizacion)>1800000))await sincronizar();await procesarCola();}catch(e){aviso(e.message,true);}}

export async function encolar(id){const c=await config(),a=await obtener('albaranes',id);if(!c.subirAGestion||!a?.spClienteId||a.estado!=='firmado')return;await guardar('colaSubida',{id:a.id,version:a.modificado,entorno:c.demo?'demo':c.siteId,intentos:0});await guardar('albaranes',{...a,estadoSubida:'Pendiente de subir',errorSubida:''});}
export function camposSubida(a,c,columnas){
  // Lista explícita: nunca enviar Importe ni Desplazamiento (saldo de Support).
  const url=a.pdfSharePointUrl||a.pdfOneDriveUrl||'';
  const f={Title:a.numero,Fecha:new Date(a.fecha+'T12:00:00').toISOString(),ClienteLookupId:String(a.spClienteId),Tecnico:c.tecnico,Horas:Number(a.horasComputar)||0,Notas:`Albarán de la app Albaranes TQM · ${a.tipoCobro||'Facturable'} · ${(a.trabajoRealizado||'').slice(0,400)} · PDF: ${url}`};
  if(a.tipoCobro==='Bono')f.BonoLookupId=String(a.bonoId);else if(a.spAlbaranId)f.BonoLookupId=null;
  if(columnas.includes('ServicioLookupId'))f.ServicioLookupId=a.tipoCobro==='Contrato'?String(a.servicioId):null;
  for(const [k,v] of Object.entries({TipoCobro:a.tipoCobro||'Facturable',Origen:'App Albaranes',EnlacePDF:url,Actuacion:a.actuacionNombre||'',Salida:!!a.salida,HorasFacturables:Number(a.horasFacturables)||0,SalidaFacturable:!!a.salidaFacturable,ImporteFacturable:Number(a.importeFacturable)||0}))if(columnas.includes(k))f[k]=v;
  return f;
}
async function subirDocumento(a){const c=await config();if(a.spEntorno&&a.spEntorno!==(c.demo?'demo':c.siteId))throw new Error('Este albarán pertenece a otro entorno Microsoft 365.');if(!c.tecnico.trim())throw new Error('Configura el nombre del técnico en Microsoft 365.');let meta=await obtener('spMeta',1);if(!meta){await sincronizar();meta=await obtener('spMeta',1);}const base=lista(c,'Albaranes');
  const encontrados=await paginas(base+"/items?expand=fields&$filter="+enc("fields/Title eq '"+a.numero.replace(/'/g,"''")+"'"),{headers:{Prefer:'HonorNonIndexedQueriesWarningMayFailRandomly'}});
  if(encontrados.length>1)throw new Error('Ese número aparece duplicado en Gestión TQM. Revisa la lista en oficina.');
  const encontrado=encontrados[0];if(encontrado&&String(encontrado.id)!==String(a.spAlbaranId)&&encontrado.fields.Origen!=='App Albaranes'&&!String(encontrado.fields.Notas||'').includes('Albaranes TQM'))throw new Error('Ese número ya existe en Gestión TQM; cambia la serie en Ajustes');
  if(!a.spAlbaranId&&encontrado)a.spAlbaranId=String(encontrado.id);
  const pdf=await generarPDF(a,await obtener('empresa',1)),nombre=nombrePDF(a),year=a.fecha.slice(0,4);
  if(c.subirPdfSharePoint){const r=await subirArchivo(`/sites/${enc(c.siteId)}/drive`,null,[...c.carpetaSharePoint.split('/').filter(Boolean),year],nombre,pdf);a.pdfSharePointUrl=r.webUrl;await guardar('albaranes',a);}
  if(c.carpetaOneDrive){const r=await subirArchivo(c.carpetaOneDrive.driveId?'/drives/'+enc(c.carpetaOneDrive.driveId):'/me/drive',c.carpetaOneDrive.id,[year],nombre,pdf);a.pdfOneDriveUrl=r.webUrl;await guardar('albaranes',a);}
  const fields=camposSubida(a,c,meta.columnas.Albaranes||[]);
  if(a.spAlbaranId)await graph(base+'/items/'+enc(a.spAlbaranId)+'/fields',{method:'PATCH',body:fields});else {const r=await graph(base+'/items',{method:'POST',body:{fields}});a.spAlbaranId=String(r.id);}
  await guardar('spAlbaranes',{id:a.spAlbaranId,...fields});
  await guardar('albaranes',{...a,subidoEn:new Date().toISOString(),estadoSubida:'Subido a Gestión TQM',errorSubida:''});
}
export async function procesarCola(){if(navigator.locks)return navigator.locks.request('tqm-cola-subida',{ifAvailable:true},lock=>lock?procesarColaInterna():undefined);return procesarColaInterna();}
async function procesarColaInterna(){if(estado.modo!=='gestion')return;if(procesando||(!navigator.onLine&&!(await config()).demo)||!cuenta()||!(await config()).subirAGestion)return;procesando=true;try{for(const tarea of await listar('colaSubida')){const a=await obtener('albaranes',tarea.id);if(!a||a.estado!=='firmado'||a.modificado!==tarea.version){await eliminar('colaSubida',tarea.id);continue;}try{const c=await config();if(tarea.entorno!==(c.demo?'demo':c.siteId))throw new Error('La subida pertenece a otra configuración.');await subirDocumento(a);await eliminar('colaSubida',tarea.id);}catch(e){const actual=await obtener('albaranes',a.id);await guardar('albaranes',{...actual,estadoSubida:'Error al subir (ver)',errorSubida:e.message});await guardar('colaSubida',{...tarea,intentos:tarea.intentos+1,error:e.message});}}}finally{procesando=false;window.dispatchEvent(new Event('subidas-actualizadas'));}}
export async function subirArchivo(base,parentId,carpetas,nombre,blob){let id=parentId;for(const nombreCarpeta of carpetas){const padre=id?base+'/items/'+enc(id):base+'/root';let r;try{r=await graph(padre+':/'+enc(nombreCarpeta));}catch(e){if(e.status!==404)throw e;try{r=await graph(padre+'/children',{method:'POST',body:{name:nombreCarpeta,folder:{},'@microsoft.graph.conflictBehavior':'fail'}});}catch(error){if(error.status!==409)throw error;r=await graph(padre+':/'+enc(nombreCarpeta));}}if(!r.folder)throw new Error('La ruta contiene un archivo en lugar de una carpeta.');id=r.id;}
  return graph((id?base+'/items/'+enc(id):base+'/root')+':/'+enc(nombre)+':/content',{method:'PUT',body:blob});}
export async function copiaOneDrive(){const c=await config();if(!c.carpetaOneDrive)throw new Error('Elige primero una carpeta de OneDrive.');return subirArchivo(c.carpetaOneDrive.driveId?'/drives/'+enc(c.carpetaOneDrive.driveId):'/me/drive',c.carpetaOneDrive.id,[],'albaranes-tqm-copia-'+hoy()+'.json',new Blob([JSON.stringify(await copia())],{type:'application/json'}));}

// El simulador persiste separado de las listas reales y jamás hace solicitudes de red.
export async function prepararDemo(){
  const c=await config();if(!c.demo)return;for(const n of Object.keys(c.listas))c.listas[n]=n;c.siteId='demo';const fecha=hoy();let d=await obtener('demoGraph','datos');
  if(!d)d={id:'datos',Clientes:[{id:'1',Title:'Taller Ejemplo',NIF:'DEMO-1',Activo:true},{id:'2',Title:'Comercio Ejemplo',Activo:true},{id:'3',Title:'Oficina Ejemplo',Activo:true}],Bonos:[{id:'1',Title:'Bono 12 horas',ClienteLookupId:'1',HorasContratadas:12,FechaCompra:fecha,Estado:'Activo'}],Servicios:[],Albaranes:[],Ajustes:[{id:'1',Title:'PrecioHora',Valor:'45'}],carpetas:[{id:'root',name:'OneDrive de ejemplo',folder:{}}]};
  if(d.Ajustes.some(a=>a.Title==='ReglasCobro'))return;
  const planes={'101':{tipoId:'10',tipo:'Sistemas',plan:'Estándar',bono:false,horas:1,salidas:1,periodo:'Mensual',precioHora:35,precioSalida:10},'102':{tipoId:'10',tipo:'Sistemas',plan:'Básico',bono:false,horas:0,salidas:0,periodo:'Mensual',precioHora:40,precioSalida:12},'103':{tipoId:'10',tipo:'Sistemas',plan:'Bono de horas',bono:true,horas:null,salidas:null,periodo:'Mensual',precioHora:null,precioSalida:10}};
  d.Ajustes.push({id:String(Math.max(0,...d.Ajustes.map(a=>Number(a.id)||0))+1),Title:'ReglasCobro',Valor:JSON.stringify({version:1,planes})});
  // Conserva los albaranes y compras del simulador anterior. Retira solo sus contratos de ejemplo del cálculo.
  for(const s of d.Servicios)if((s.Title==='Mantenimiento mensual'&&s.ClienteLookupId==='1'&&s.HorasIncluidas===10)||(s.Title==='Soporte anual'&&s.ClienteLookupId==='3'&&s.HorasIncluidas===30))s.Mantenimiento='No';
  for(const [cliente,modalidad] of [['1','Estándar'],['2','Básico']])if(!d.Servicios.some(s=>s.ClienteLookupId===cliente&&s.TipoServicioLookupId==='10'&&s.Modalidad===modalidad)){const id=String(Math.max(0,...d.Servicios.map(s=>Number(s.id)||0))+1);d.Servicios.push({id,Title:'Sistemas '+modalidad,ClienteLookupId:cliente,Estado:'Activo',Modalidad:modalidad,TipoServicioLookupId:'10',Mantenimiento:true});}
  await guardar('demoGraph',d);
}
async function graphDemo(ruta,{method,body}){if(ruta.startsWith('/drives/demo-drive/'))ruta=ruta.replace('/drives/demo-drive/','/me/drive/');await prepararDemo();const d=await obtener('demoGraph','datos');const nombre=ruta.match(/\/lists\/([^/]+)/)?.[1];if(nombre){if(ruta.endsWith('/columns'))return {value:(nombre==='Servicios'?['HorasIncluidas','SalidasIncluidas','PeriodoHoras','Modalidad','TipoServicioLookupId','Mantenimiento']:nombre==='Albaranes'?['Servicio','TipoCobro','Origen','EnlacePDF','Actuacion','Salida','HorasFacturables','SalidaFacturable','ImporteFacturable']:[]).map(name=>name==='Servicio'?{name,lookup:{listId:'servicios'}}:{name})};if(method==='GET'){let items=d[nombre];const filtro=new URL(BASE+ruta).searchParams.get('$filter');if(filtro){const title=filtro.match(/fields\/Title eq '((?:''|[^'])*)'/)?.[1]?.replace(/''/g,"'");items=items.filter(a=>a.Title===title);}return {value:items.map(a=>({id:a.id,fields:a}))};}if(method==='POST'){const id=String(Math.max(0,...d[nombre].map(a=>Number(a.id)))+1);d[nombre].push({id,...body.fields});await guardar('demoGraph',d);return {id};}if(method==='PATCH'){const id=ruta.match(/\/items\/([^/]+)/)[1];Object.assign(d[nombre].find(a=>a.id===id),body);await guardar('demoGraph',d);return null;}}
  if(ruta==='/me/drive')return {id:'demo-drive'};if(ruta.startsWith('/shares/'))return {id:'root',name:'Carpeta compartida de ejemplo',folder:{},parentReference:{driveId:'demo-drive'}};if(ruta==='/me/drive/root')return {...d.carpetas[0],parentReference:{driveId:'demo-drive'}};
  if(method==='PUT')return {id:'pdf',webUrl:'https://example.invalid/albaranes/'+enc(ruta.split('/').at(-2)||'demo.pdf')};
  if(ruta.endsWith('/children')){if(method==='POST'){const r={id:'folder-'+d.carpetas.length,name:body.name,folder:{},parent: ruta.match(/items\/([^/]+)/)?.[1]||'root'};d.carpetas.push(r);await guardar('demoGraph',d);return r;}const id=ruta.match(/items\/([^/]+)/)?.[1]||'root';return {value:d.carpetas.filter(f=>f.parent===id)};}
  const parent=ruta.match(/items\/([^/:]+)/)?.[1]||'root',nom=decodeURIComponent(ruta.split(':/')[1]||'');const folder=d.carpetas.find(f=>f.parent===parent&&f.name===nom);if(folder)return folder;const e=new Error('Carpeta no encontrada');e.status=404;throw e;
}
