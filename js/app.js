import { iniciarModos, pintarEstado, sincronizarModo } from './modos.js';
import { estado, esAdmin } from './estado.js';
import { iniciarM365, mantenimiento } from './m365.js';
import { vistaHoras } from './vistas/horas.js';
import { iniciarDB } from './db.js';
import { aviso } from './utilidades.js';
import { albaranes } from './vistas/albaranes.js';
import { editor } from './vistas/editor.js';
import { detalle } from './vistas/detalle.js';
import { clientes, cliente } from './vistas/clientes.js';
import { tarifas, tarifa } from './vistas/tarifas.js';
import { ajustes } from './vistas/ajustes.js';
import { pantallaFirma } from './firma.js';
const trazos={horas:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 4v5l3 2',albaranes:'M7 3h10v18H5V3h2m2 5h6M9 12h6M9 16h4',clientes:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-3.87M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m8-7a4 4 0 0 1 0 7.75',tarifas:'M20 13l-7 7L3 10V3h7l10 10ZM7 7h.01',ajustes:'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6'};
const nombres={horas:'Horas',albaranes:'Albaranes',clientes:'Clientes',tarifas:'Tarifas',ajustes:'Ajustes'};
let limpiar, revision=0;
async function ruta(){const turno=++revision;if(limpiar){limpiar();limpiar=null;}const [vista='albaranes',id]=location.hash.slice(1).split('/');const seccion=['editor','detalle','firma'].includes(vista)?'albaranes':vista==='cliente'?'clientes':vista==='tarifa'?'tarifas':vista;document.getElementById('navegacion').innerHTML=Object.entries(nombres).map(([v,n])=>`<a href="#${v}" ${seccion===v?'aria-current="page"':''}><svg class="icono" viewBox="0 0 24 24" aria-hidden="true"><path d="${trazos[v]}"></path></svg>${n}</a>`).join('');
  document.body.classList.toggle('editando',vista==='editor');const contenedor=document.getElementById('contenido');contenedor.innerHTML='<p class="muted">Cargando…</p>';
  // Cada ruta prepara su vista fuera del DOM para no pisar una navegación posterior.
  const espacio=document.createElement('div');
  try{const acciones={horas:vistaHoras,albaranes,editor,detalle,clientes,cliente,tarifas,tarifa,ajustes,firma:pantallaFirma};const resultado=await (acciones[vista]||albaranes)(espacio,id);if(turno!==revision){if(typeof resultado==='function')resultado();return;}if(estado.modo==='carpeta'&&!esAdmin()&&['tarifas','tarifa'].includes(vista)){espacio.querySelectorAll('button,input,select,textarea').forEach(e=>e.disabled=true);espacio.querySelectorAll('a[href^="#tarifa/categoria-"]').forEach(a=>a.remove());espacio.querySelectorAll('a[href^="#tarifa/"]').forEach(a=>a.removeAttribute('href'));espacio.insertAdjacentHTML('afterbegin','<p class="nota">Solo lectura · Solo el administrador puede cambiar las tarifas.</p>');}contenedor.replaceChildren(espacio);limpiar=resultado;window.scrollTo(0,0);contenedor.focus({preventScroll:true});if(espacio.querySelector('[data-firma]'))espacio.querySelector('[data-firma]').dispatchEvent(new Event('montado'));}catch(e){if(turno!==revision)return;contenedor.innerHTML='<div class="vacio"><h1>No se pudo abrir esta pantalla</h1><p>Vuelve a intentarlo o recupera tu copia desde Ajustes.</p><a class="btn" href="#albaranes">Ir al inicio</a></div>';aviso(e.message,true);}}
function red(){const el=document.getElementById('conexion');pintarEstado();el.classList.toggle('sin-red',!navigator.onLine);}
window.addEventListener('error',e=>aviso(e.message||'Se ha producido un error.',true));window.addEventListener('unhandledrejection',e=>{aviso(e.reason?.message||'No se pudo completar la operación.',true);e.preventDefault();});
async function arrancar(){try{await iniciarDB();await iniciarModos();try{await iniciarM365();}catch(e){aviso('No se pudo conectar con Microsoft 365: '+e.message,true);}window.addEventListener('hashchange',async()=>{if(location.hash.startsWith('#config=')){try{await iniciarM365();}catch(e){aviso(e.message,true);}}await ruta();});window.addEventListener('online',()=>{red();void mantenimiento();});window.addEventListener('offline',red);red();await ruta();void sincronizarModo().catch(e=>aviso(e.message,true));void mantenimiento();window.addEventListener('subidas-actualizadas',()=>{if(location.hash.startsWith('#detalle/')||!location.hash||location.hash==='#albaranes')void ruta();});if('serviceWorker'in navigator){try{const registro=await navigator.serviceWorker.register('./sw.js');prepararActualizaciones(registro);await navigator.serviceWorker.ready;}catch(e){/* Algunos navegadores (modo privado, vistas integradas) no permiten el modo sin conexión: la app sigue funcionando. */console.warn('Modo sin conexión no disponible:',e);}}}catch(e){document.getElementById('contenido').innerHTML='<div class="vacio"><h1>No se pudo abrir el almacenamiento</h1><p>Comprueba que el navegador permite guardar datos y que hay espacio disponible.</p><button class="btn" onclick="location.reload()">Reintentar</button></div>';aviso(e.message,true);}}
// Versiones nuevas: la app trabaja desde su copia guardada (para ir sin cobertura). Cuando hay una versión nueva
// se aplica sola al abrir la app; si ya se está trabajando, se ofrece con un aviso para no perder lo que se esté escribiendo.
const inicio=Date.now();
function prepararActualizaciones(registro){
  if(!navigator.serviceWorker.controller)return; // Primera instalación: ya es la última versión.
  const editando=()=>document.body.classList.contains('editando');
  const avisar=accion=>{document.querySelector('.aviso-version')?.remove();
    const caja=document.createElement('div');caja.className='aviso-version';caja.setAttribute('role','status');caja.innerHTML='<span>Hay una versión nueva de la app.</span><button type="button" class="btn pequeno">Actualizar</button>';
    caja.querySelector('button').onclick=()=>{if(editando()&&!confirm('Se recargará la app. Guarda antes el albarán si no quieres perder los cambios. ¿Actualizar ahora?'))return;accion();};
    document.body.append(caja);};
  // Otra pestaña puede aplicar la versión nueva: esta solo se recarga sola si no se está editando un albarán.
  let recargando=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(recargando)return;if(editando()){avisar(()=>{recargando=true;location.reload();});return;}recargando=true;location.reload();});
  const aplicar=trabajador=>trabajador.postMessage('actualizar');
  const ofrecer=trabajador=>{if(!trabajador)return;
    if(Date.now()-inicio<15000&&!editando()){aplicar(trabajador);return;}
    avisar(()=>aplicar(trabajador));};
  if(registro.waiting)ofrecer(registro.waiting);
  registro.addEventListener('updatefound',()=>{const nuevo=registro.installing;nuevo?.addEventListener('statechange',()=>{if(nuevo.state==='installed'&&navigator.serviceWorker.controller)ofrecer(nuevo);});});
  // Busca versiones nuevas al abrir y cada vez que se vuelve a la app.
  const buscar=()=>registro.update().catch(()=>{});buscar();
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')buscar();});
}
arrancar();
