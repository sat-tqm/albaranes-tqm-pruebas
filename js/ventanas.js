// Ventanas dentro de una misma pantalla: un menú con un resumen de cada apartado y cada apartado a pantalla completa.
// No cambia el # ni vuelve a pintar la vista, así que no se pierde nada de lo escrito en los formularios.
// El botón «atrás» del móvil vuelve al menú (history.pushState). Tras recargar la página se reabre el apartado que estaba abierto.
//
// apartados: [{clave, titulo, nodo:()=>Element|null, resumen:()=>texto, fijos:true|false}]
//   nodo se busca cada vez, porque algunos paneles se vuelven a pintar solos.
// fijos: elementos (por ejemplo, los botones de guardar) que se ven en el menú y en los apartados con fijos:true.
export function ventanasEnPagina(raiz,{apartados,antesDe,fijos=[],volverTexto='‹ Volver'}){
  const poner=(n,v)=>{if(n&&n.textContent!==v)n.textContent=v;};
  const menu=document.createElement('nav');menu.className='menu-ajustes menu-albaran';menu.setAttribute('aria-label','Apartados');
  const volver=document.createElement('button');volver.type='button';volver.className='volver volver-boton oculto-ajuste';volver.textContent=volverTexto;
  // La flecha del apartado va arriba del todo, donde está la de la pantalla anterior (que se oculta mientras tanto).
  antesDe.before(menu);raiz.prepend(volver);
  let abierta=null;
  const presentes=()=>apartados.filter(a=>a.nodo());
  const pintarMenu=()=>{const lista=presentes(),claves=lista.map(a=>a.clave).join('|');if(menu.dataset.claves!==claves){menu.innerHTML='<div class="menu-grupo">'+lista.map(a=>`<button type="button" data-ventana="${a.clave}"><span class="apartado-texto"><strong></strong><small></small></span><span aria-hidden="true">›</span></button>`).join('')+'</div>';menu.dataset.claves=claves;}
    for(const a of lista){const b=menu.querySelector(`[data-ventana="${a.clave}"]`);poner(b.querySelector('strong'),a.titulo);poner(b.querySelector('small'),a.resumen?.()||'');}};
  const aplicar=()=>{const actual=apartados.find(a=>a.clave===abierta);
    for(const a of apartados){const n=a.nodo();if(n)n.classList.toggle('oculto-ajuste',a!==actual);}
    for(const n of fijos)n.classList.toggle('oculto-ajuste',!!actual&&!actual.fijos);
    menu.classList.toggle('oculto-ajuste',!!actual);volver.classList.toggle('oculto-ajuste',!actual);
    // Con un apartado abierto, la flecha de volver lleva al menú: se oculta la de la pantalla anterior.
    raiz.classList.toggle('ventana-abierta',!!actual);
    if(!actual)pintarMenu();};
  const mostrar=clave=>{abierta=apartados.some(a=>a.clave===clave)?clave:null;aplicar();};
  const abrir=clave=>{if(abierta===clave)return;if(abierta===null)history.pushState({ventana:clave},'');else history.replaceState({ventana:clave},'');mostrar(clave);window.scrollTo(0,0);};
  menu.onclick=e=>{const b=e.target.closest('[data-ventana]');if(b)abrir(b.dataset.ventana);};
  volver.onclick=()=>{if(history.state?.ventana!==undefined)history.back();else mostrar(null);};
  const alVolver=()=>{mostrar(history.state?.ventana??null);window.scrollTo(0,0);};
  window.addEventListener('popstate',alVolver);
  // Si falta un dato obligatorio en un apartado cerrado, se abre ese apartado para que el navegador lo señale.
  const alInvalido=e=>{const a=apartados.find(a=>a.nodo()?.contains(e.target));if(a&&abierta!==a.clave)abrir(a.clave);};
  raiz.addEventListener('invalid',alInvalido,true);
  const alCambiar=()=>{if(abierta===null)pintarMenu();};raiz.addEventListener('input',alCambiar);raiz.addEventListener('change',alCambiar);
  // Los paneles que se vuelven a pintar solos pierden la clase: se reaplica.
  let pendiente=false;const vigia=new MutationObserver(()=>{if(pendiente)return;pendiente=true;queueMicrotask(()=>{pendiente=false;aplicar();});});
  vigia.observe(raiz,{childList:true,subtree:true});
  mostrar(history.state?.ventana??null);
  return ()=>{vigia.disconnect();window.removeEventListener('popstate',alVolver);raiz.removeEventListener('invalid',alInvalido,true);};
}
