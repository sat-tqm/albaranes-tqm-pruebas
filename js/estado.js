// Estado de sesión de la app; nunca contiene credenciales de Microsoft.
export const estado={modo:'dispositivo',tecnico:null,espacio:'',pendientes:false,revision:0};
export const nombresModo={dispositivo:'Solo este dispositivo',carpeta:'Carpeta compartida en OneDrive',gestion:'Conectada a Gestión TQM'};
export function esAdmin(){return estado.modo!=='carpeta'||estado.tecnico?.rol==='admin';}
export function exigirPermiso(tabla,registro){
  if(registro?.soloLectura)throw new Error('Los albaranes de otros técnicos son de solo lectura.');
  if(estado.modo==='carpeta'){
    if(!estado.tecnico)throw new Error('Pide al administrador que te dé de alta.');
    if(['empresa','actuaciones','planes','tecnicos','categoriasTarifa'].includes(tabla)&&!esAdmin())throw new Error('Solo el administrador puede cambiar estos datos.');
    if(tabla==='albaranes'&&registro?.tecnicoId&&registro.tecnicoId!==estado.tecnico.id)throw new Error('Este albarán pertenece a otro técnico.');
  }
  if(estado.modo==='gestion'&&['planes','bonosLocales'].includes(tabla))throw new Error('Viene de Gestión TQM.');
}
export function marcarCambio(){estado.pendientes=true;estado.revision++;window.dispatchEvent(new Event('datos-locales'));}
export function metadatos(datos){return {...datos,uid:datos.uid||(typeof datos.id==='string'?datos.id:crypto.randomUUID()),modificado:new Date().toISOString(),modificadoPor:estado.tecnico?.id||'dispositivo',...(estado.modo==='carpeta'?{espacio:estado.espacio}:{})};}
