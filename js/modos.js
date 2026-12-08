import { listar, obtener, guardar, reemplazarTablas, migrarIdentidades, bloqueoDatos } from './db.js';
import { estado, nombresModo, esAdmin } from './estado.js';
import { config, cuenta, guardarConfig, mantenimiento } from './m365.js';
import { proveedorArchivos } from './archivos.js';
import { aviso } from './utilidades.js';
import { generarPDF, nombrePDF } from './pdf.js';

const tablas={clientes:'clientes',tarifas:'actuaciones',planes:'planes',bonos:'bonosLocales',tecnicos:'tecnicos'};
const comunes=['clientes','tarifas','planes','bonos','tecnicos','categoriasTarifa'];
let ajustes={id:'actual',modo:'dispositivo'},temporizador,ocupado=false;
export const modo=()=>estado.modo;
export const ajustesModo=()=>ajustes;
export async function guardarModo(datos){ajustes={...ajustes,...datos,id:'actual'};await guardar('modoTrabajo',ajustes);}
export async function iniciarModos(){
  ajustes=await obtener('modoTrabajo','actual')||{id:'actual',modo:'dispositivo'};estado.modo=ajustes.modo;estado.espacio=ajustes.espacio||'';estado.tecnico=ajustes.tecnico||null;estado.pendientes=!!ajustes.pendientes;
  window.addEventListener('datos-locales',()=>{void guardarModo({pendientes:true});pintarEstado();clearTimeout(temporizador);temporizador=setTimeout(()=>void sincronizarModo().catch(e=>{aviso(e.message,true);}),3000);});
  window.addEventListener('online',()=>void sincronizarModo().catch(e=>aviso(e.message,true)));
  window.addEventListener('subidas-actualizadas',()=>void actualizarEstadoGestion());window.addEventListener('gestion-actualizada',()=>void actualizarEstadoGestion());window.addEventListener('offline',pintarEstado);setInterval(pintarEstado,60000);pintarEstado();
  if(!ajustes.asistente){location.hash='ajustes';}

}
async function actualizarEstadoGestion(){if(estado.modo!=='gestion')return;const meta=await obtener('spMeta',1);estado.pendientes=(await listar('colaSubida')).length>0;await guardarModo({pendientes:estado.pendientes,ultimaSincronizacion:meta?.ultimaSincronizacion||null});pintarEstado();}
export function pintarEstado(){const el=document.getElementById('conexion');if(!el)return;el.textContent=nombresModo[estado.modo]+' · '+(!navigator.onLine?'Sin conexión':estado.modo==='dispositivo'?'En el dispositivo':estado.pendientes?'Cambios pendientes':ajustes.ultimaSincronizacion?'Sincronizado hace '+Math.max(0,Math.floor((Date.now()-Date.parse(ajustes.ultimaSincronizacion))/60000))+' min':'En el dispositivo');}
export async function cambiarModo(nuevo,opciones={}){return bloqueoDatos(()=>cambiarModoDatos(nuevo,opciones));}
async function cambiarModoDatos(nuevo,{subirLocales=false}={}){
  if(!Object.hasOwn(nombresModo,nuevo))throw new Error('Modo no válido.');
  const c=await config(),espacio=nuevo==='carpeta'?(c.demo?'demo':c.carpetaOneDrive?.driveId+':'+c.carpetaOneDrive?.id):'';
  if((nuevo!==estado.modo||espacio!==estado.espacio)&&!confirm('¿Cambiar a «'+nombresModo[nuevo]+'»? Se conservarán todos los datos locales.'))return false;
  if(nuevo==='carpeta'&&!c.demo&&!c.carpetaOneDrive?.driveId)throw new Error('Selecciona antes una carpeta en OneDrive.');
  await guardarModo({modo:nuevo,asistente:true,subirLocales,espacio,ultimaSincronizacion:nuevo===estado.modo?ajustes.ultimaSincronizacion:null,tecnico:nuevo==='carpeta'&&espacio===ajustes.espacio?ajustes.tecnico:null,pendientes:true});estado.modo=nuevo;estado.espacio=espacio;estado.tecnico=ajustes.tecnico;estado.pendientes=true;pintarEstado();return true;
}
export function fusionarComun(a,b){
  const resultado={formato:'albaranes-tqm-comun',version:1};
  resultado.borrados=[...new Map([...(a.borrados||[]),...(b.borrados||[])].sort((a,b)=>a.fecha.localeCompare(b.fecha)).map(x=>[x.tabla+':'+x.id,x])).values()];
  for(const tabla of comunes){const mapa=new Map();for(const r of [...(a[tabla]||[]),...(b[tabla]||[])]){const anterior=mapa.get(String(r.id));if(!anterior||String(r.modificado)>String(anterior.modificado))mapa.set(String(r.id),r);}resultado[tabla]=[...mapa.values()].filter(r=>!resultado.borrados.some(d=>d.tabla===tabla&&String(d.id)===String(r.id)&&d.fecha>=r.modificado));}
  resultado.empresa=String(a.empresa?.modificado)>String(b.empresa?.modificado)?a.empresa:b.empresa;
  return resultado;
}
function validarComun(d){if(d?.formato!=='albaranes-tqm-comun'||d.version!==1||comunes.some(t=>!Array.isArray(d[t]))||!d.empresa||!Array.isArray(d.borrados))throw new Error('El archivo común no tiene un formato compatible.');for(const t of comunes){const ids=new Set();for(const r of d[t]){if(typeof r.id!=='string'||!r.id||ids.has(r.id)||!Number.isFinite(Date.parse(r.modificado)))throw new Error('Registro no válido o duplicado en '+t);ids.add(r.id);}}const series=new Set(),emails=new Set();for(const t of d.tecnicos){if(!['admin','tecnico'].includes(t.rol)||!/^[-A-Za-z0-9]{1,12}$/.test(t.serie)||!t.email||series.has(t.serie.toUpperCase())||emails.has(t.email.toLowerCase()))throw new Error('Los técnicos deben tener email y serie únicos.');series.add(t.serie.toUpperCase());emails.add(t.email.toLowerCase());}}
const compartible=r=>r.espacio===estado.espacio||ajustes.subirLocales&&!r.espacio;
async function comunLocal(){
  const e=await obtener('empresa',1),clientes=await listar('clientes'),empresa={...e,id:e.uid};for(const k of ['serie','siguienteNumero','emailOficina','asuntoOficina','firmaTecnico','tecnicoPorDefecto','firmasTecnicos','listaTecnicos','contadores'])delete empresa[k];if((empresa.logo?.length||0)*.75>1048576)empresa.logo='';
  const d={formato:'albaranes-tqm-comun',version:1,empresa,borrados:[],categoriasTarifa:(e.categoriasTarifa||[]).map(c=>({...c,id:String(c.id),modificado:c.modificado||e.modificado,modificadoPor:c.modificadoPor||e.modificadoPor}))};
  for(const [k,t] of Object.entries(tablas))d[k]=(await listar(t)).filter(compartible).map(r=>{const x={...r,id:r.uid||String(r.id)};delete x.espacio;if(k==='bonos')x.clienteId=r.clienteUid||clientes.find(c=>c.id===r.clienteId)?.uid||String(r.clienteId);return x;});
  d.borrados=(await listar('borrados')).filter(x=>x.espacio===estado.espacio).map(x=>({tabla:Object.entries(tablas).find(([,t])=>t===x.tabla)?.[0]||x.tabla,id:String(x.idRegistro),fecha:x.fecha}));return d;
}
async function aplicarComun(d){
  const datos={},clientes=await listar('clientes');
  for(const [k,t] of Object.entries(tablas)){
    const anteriores=await listar(t),numerica=['clientes','actuaciones'].includes(t);let siguiente=Math.max(0,...anteriores.map(r=>Number(r.id)||0))+1;
    const filas=d[k].map(r=>{const previo=anteriores.find(x=>x.uid===r.id);return {...r,uid:r.id,id:numerica?(previo?.id||siguiente++):r.id,espacio:estado.espacio};});
    const uids=new Set(filas.map(x=>x.uid));datos[t]=anteriores.filter(r=>!uids.has(r.uid)&&!d.borrados.some(b=>b.tabla===k&&b.id===r.uid&&b.fecha>=r.modificado)).concat(filas);
  }
  for(const b of datos.bonosLocales){const c=datos.clientes.find(c=>c.uid===b.clienteId||c.uid===b.clienteUid)||clientes.find(c=>c.id===b.clienteId);if(c){b.clienteUid=c.uid;b.clienteId=c.id;}}
  const empresa=await obtener('empresa',1);datos.empresa=[{...empresa,...d.empresa,id:1,espacio:estado.espacio,serie:empresa.serie,siguienteNumero:empresa.siguienteNumero,emailOficina:empresa.emailOficina,asuntoOficina:empresa.asuntoOficina,firmaTecnico:empresa.firmaTecnico,tecnicoPorDefecto:empresa.tecnicoPorDefecto,firmasTecnicos:empresa.firmasTecnicos,listaTecnicos:empresa.listaTecnicos,contadores:empresa.contadores,categoriasTarifa:d.categoriasTarifa}];
  await reemplazarTablas(datos);
}
async function aplicarDocumentos(docs){
  const anteriores=await listar('albaranes'),clientes=await listar('clientes'),tarifas=await listar('actuaciones');let siguiente=Math.max(0,...anteriores.map(a=>a.id))+1;const mapa=new Map(anteriores.map(a=>[a.uid,a]));
  const borrados=await listar('borrados');for(const archivo of docs){if(archivo.formato!=='albaranes-tqm-tecnico'||archivo.version!==1||!Array.isArray(archivo.albaranes))throw new Error('Archivo de técnico incompatible.');if(archivo.tecnico!==estado.tecnico.id){const presentes=new Set(archivo.albaranes.map(a=>a.uid));for(const [uid,a] of mapa)if(a.espacio===estado.espacio&&a.tecnicoId===archivo.tecnico&&!presentes.has(uid))mapa.delete(uid);}for(const a of archivo.albaranes){if(borrados.some(b=>b.tabla==='albaranes'&&b.idRegistro===a.uid&&b.espacio===estado.espacio&&b.fecha>=a.modificado))continue;if(a.tecnicoId!==archivo.tecnico||typeof a.uid!=='string')throw new Error('Autor del albarán no válido.');const previo=mapa.get(a.uid);if(previo&&previo.modificado>=a.modificado)continue;const c=clientes.find(c=>c.uid===a.clienteUid);if(!c)throw new Error('Un albarán compartido no tiene su cliente en el común. Pide al administrador que lo restaure.');const lineas=a.lineas.map(l=>({...l,actuacionId:tarifas.find(t=>t.uid===l.tarifaUid)?.id??l.actuacionId}));mapa.set(a.uid,{...a,id:previo?.id||siguiente++,clienteId:c.id,actuacionId:tarifas.find(t=>t.uid===a.actuacionUid)?.id??a.actuacionId,desplazamientoId:tarifas.find(t=>t.uid===a.desplazamientoUid)?.id??a.desplazamientoId,lineas,espacio:estado.espacio,soloLectura:a.tecnicoId!==estado.tecnico.id});}}
  for(const a of mapa.values())if(a.espacio===estado.espacio)a.soloLectura=a.tecnicoId!==estado.tecnico.id;
  await reemplazarTablas({albaranes:[...mapa.values()]});
}
async function perfilTecnico(remoto){
  const id='perfil-'+estado.espacio+'-'+estado.tecnico.id,guardado=await obtener('modoTrabajo',id),e=await obtener('empresa',1);
  const maximo=Math.max(0,...(await listar('albaranes')).filter(a=>a.numero.startsWith(estado.tecnico.serie+'-')).map(a=>Number(a.numero.split('-').at(-1))||0));
  const perfil=guardado||{id,correo:remoto?.correo||{},firmaTecnico:remoto?.firmaTecnico||'',numeracion:remoto?.numeracion||{siguienteNumero:1}};
  await guardar('modoTrabajo',perfil);await reemplazarTablas({empresa:[{...e,serie:estado.tecnico.serie,tecnicoPorDefecto:estado.tecnico.nombre,siguienteNumero:Math.max(maximo+1,perfil.numeracion?.siguienteNumero||1,remoto?.numeracion?.siguienteNumero||1),emailOficina:perfil.correo?.emailOficina||'',asuntoOficina:perfil.correo?.asuntoOficina||'',firmaTecnico:perfil.firmaTecnico||''}]});
}
export async function guardarPersonal(datos){if(estado.modo!=='carpeta')return;const id='perfil-'+estado.espacio+'-'+estado.tecnico.id;await guardar('modoTrabajo',{id,correo:{emailOficina:datos.emailOficina,asuntoOficina:datos.asuntoOficina},firmaTecnico:datos.firmaTecnico||'',numeracion:{siguienteNumero:datos.siguienteNumero}});}
export async function sincronizarModo(){if(estado.modo==='gestion'){await mantenimiento();return;}if(estado.modo!=='carpeta'||ocupado||!navigator.onLine)return;const ejecutar=()=>bloqueoDatos(()=>sincronizarCarpeta());return navigator.locks?navigator.locks.request('tqm-carpeta',ejecutar):ejecutar();}
async function sincronizarCarpeta(){
  ocupado=true;estado.sincronizando=true;try{
    const revision=estado.revision,c=await config(),p=await proveedorArchivos(),email=(c.demo?(ajustes.demoTecnico==='luis'?'luis@ejemplo.invalid':'ana@ejemplo.invalid'):cuenta()?.username||'').toLowerCase();if(!email)throw new Error('Inicia sesión con Microsoft para sincronizar.');if(estado.espacio!==(c.demo?'demo':c.carpetaOneDrive?.driveId+':'+c.carpetaOneDrive?.id))throw new Error('La carpeta elegida ha cambiado. Confirma de nuevo el modo de trabajo antes de sincronizar.');
    await migrarIdentidades();let remoto=await p.leer(p.raiz,'albaranes-comun.json'),local=await comunLocal();
    if(!remoto){const id=c.demo?'ana':crypto.randomUUID(),ahora=new Date().toISOString();const admin={id,uid:id,nombre:c.demo?'Ana':cuenta()?.name||email,email,rol:'admin',serie:c.demo?'AN':'A',activo:true,modificado:ahora,modificadoPor:id};local.tecnicos=[admin];if(c.demo)local.tecnicos.push({id:'luis',uid:'luis',nombre:'Luis',email:'luis@ejemplo.invalid',rol:'tecnico',serie:'LU',activo:true,modificado:ahora,modificadoPor:id});}
    const empresaLocal=await obtener('empresa',1);let combinado;
    for(let intento=0;intento<3;intento++){
      if(remoto)validarComun(remoto.datos);const origen=remoto?.datos||local;
      const tecnico=origen.tecnicos.find(t=>t.email.toLowerCase()===email&&t.activo);if(!tecnico){estado.tecnico=null;await guardarModo({tecnico:null});throw new Error('Pide al administrador que te dé de alta.');}estado.tecnico=tecnico;
      if(remoto&&!ajustes.subirLocales&&empresaLocal.espacio!==estado.espacio){local.empresa=origen.empresa;local.categoriasTarifa=origen.categoriasTarifa;}
      for(const t of comunes)for(const r of local[t])if(!r.modificadoPor||r.modificadoPor==='dispositivo')r.modificadoPor=tecnico.id;if(!local.empresa.modificadoPor||local.empresa.modificadoPor==='dispositivo')local.empresa.modificadoPor=tecnico.id;
      // Los cambios administrativos de un técnico nunca se publican desde su caché.
      if(!esAdmin()){for(const t of ['empresa','tecnicos','tarifas','planes','categoriasTarifa'])local[t]=origen[t];local.borrados=local.borrados.filter(x=>['clientes','bonos'].includes(x.tabla));}
      combinado=remoto?fusionarComun(remoto.datos,local):local;validarComun(combinado);
      try{await p.escribir(p.raiz,'albaranes-comun.json',combinado,remoto?.eTag);break;}catch(e){if(e.status!==412||intento===2)throw e;remoto=await p.leer(p.raiz,'albaranes-comun.json');}
    }
    if(revision!==estado.revision)throw new Error('Hay cambios nuevos. Se sincronizarán en el siguiente intento.');
    await aplicarComun(combinado);const carpeta=await p.carpeta(p.raiz,'tecnicos'),archivos=(await p.listar(carpeta)).filter(x=>x.name.endsWith('.json')),documentos=[];let propio;
    for(const f of archivos){const r=await p.leer(carpeta,f.name);if(r){documentos.push(r.datos);if(r.datos.tecnico===estado.tecnico.id)propio=r;}}
    if(revision!==estado.revision)throw new Error('Hay cambios nuevos pendientes.');
    await aplicarDocumentos(documentos);await perfilTecnico(propio?.datos);
    const e=await obtener('empresa',1),clientes=await listar('clientes'),tarifas=await listar('actuaciones'),albaranes=(await listar('albaranes')).filter(a=>!a.soloLectura&&(a.tecnicoId===estado.tecnico.id&&a.espacio===estado.espacio||ajustes.subirLocales&&!a.tecnicoId&&!a.spClienteId)).map(a=>({...a,id:a.uid,modificadoPor:a.modificadoPor&&a.modificadoPor!=='dispositivo'?a.modificadoPor:estado.tecnico.id,actuacionUid:tarifas.find(t=>t.id===a.actuacionId)?.uid,desplazamientoUid:tarifas.find(t=>t.id===a.desplazamientoId)?.uid,tecnicoId:estado.tecnico.id,clienteUid:clientes.find(c=>c.id===a.clienteId)?.uid,lineas:a.lineas.map(l=>({...l,tarifaUid:tarifas.find(t=>t.id===l.actuacionId)?.uid}))}));
    const propioNuevo={formato:'albaranes-tqm-tecnico',version:1,tecnico:estado.tecnico.id,albaranes,numeracion:{serie:estado.tecnico.serie,siguienteNumero:e.siguienteNumero},correo:{emailOficina:e.emailOficina||'',asuntoOficina:e.asuntoOficina||''},firmaTecnico:e.firmaTecnico||''};
    await p.escribir(carpeta,estado.tecnico.id+'.json',propioNuevo,propio?.eTag);await guardarPersonal(e);await aplicarDocumentos([propioNuevo]);
    if(ajustes.subirPDF){for(const a of albaranes.filter(a=>a.estado==='firmado')){const raizPDF=await p.carpeta(p.raiz,'pdf'),tecnicoPDF=await p.carpeta(raizPDF,estado.tecnico.id),ano=await p.carpeta(tecnicoPDF,a.fecha.slice(0,4)),nombre=nombrePDF(a),anterior=(await p.listar(ano)).find(x=>x.name===nombre);await p.escribir(ano,nombre,await generarPDF(a,e),anterior?.eTag);}}
    estado.pendientes=revision!==estado.revision;await guardarModo({tecnico:estado.tecnico,pendientes:estado.pendientes,ultimaSincronizacion:new Date().toISOString()});window.dispatchEvent(new Event('modo-sincronizado'));
  }catch(e){estado.pendientes=true;await guardarModo({pendientes:true});throw e;}finally{ocupado=false;estado.sincronizando=false;pintarEstado();}
}
export async function demoCarpeta(){await guardarModo({demoTecnico:'ana'});await guardarConfig({...await config(),demo:true});await cambiarModo('carpeta',{subirLocales:true});await sincronizarModo();}
export async function cambiarTecnicoDemo(){await sincronizarModo();await guardarModo({demoTecnico:ajustes.demoTecnico==='luis'?'ana':'luis',tecnico:null});estado.tecnico=null;await sincronizarModo();}
