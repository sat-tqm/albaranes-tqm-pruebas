import { graph, paginas, config } from './m365.js';
import { obtener, guardar, listar } from './db.js';
const enc=encodeURIComponent;
const errorEstado=(status,mensaje)=>Object.assign(new Error(mensaje),{status});

// Contrato de proveedor: leer, escribir (eTag obligatorio), listar y carpeta.
// Google Drive podrá implementar este mismo contrato sin cambiar el sincronizador.
export function proveedorGoogle(){throw new Error('Google Drive: Próximamente.');}
export async function proveedorArchivos(){
  const c=await config();if(c.demo)return proveedorDemo();
  const raiz=c.carpetaOneDrive;if(!raiz?.driveId||!raiz?.id)throw new Error('Elige de nuevo una carpeta: necesita driveId e itemId.');
  const base='/drives/'+enc(raiz.driveId)+'/items/';
  return {
    raiz:raiz.id,
    async listar(id){return paginas(base+enc(id)+'/children');},
    async leer(id,nombre){try{const meta=await graph(base+enc(id)+':/'+enc(nombre));return {datos:await graph(base+enc(meta.id)+'/content'),eTag:meta.eTag};}catch(e){if(e.status===404)return null;throw e;}},
    async escribir(id,nombre,datos,eTag){
      // Alta atómica con conflicto fail; las actualizaciones exigen el eTag leído.
      const destino=base+enc(id)+':/'+enc(nombre)+':/content'+(eTag?'':'?@microsoft.graph.conflictBehavior=fail');
      try{return await graph(destino,{method:'PUT',body:datos instanceof Blob?datos:new Blob([JSON.stringify(datos)],{type:'application/json'}),headers:eTag?{'If-Match':eTag}:{}});}
      catch(e){if(!eTag&&e.status===409)throw errorEstado(412,'Otro usuario acaba de crear el archivo.');throw e;}
    },
    async carpeta(id,nombre){const archivos=await this.listar(id),existente=archivos.find(x=>x.name===nombre&&x.folder);if(existente)return existente.id;try{return (await graph(base+enc(id)+'/children',{method:'POST',body:{name:nombre,folder:{},'@microsoft.graph.conflictBehavior':'fail'}})).id;}catch(e){if(e.status!==409)throw e;return (await this.listar(id)).find(x=>x.name===nombre&&x.folder)?.id;}}
  };
}
function proveedorDemo(){return {
  raiz:'raiz',
  async listar(id){return (await listar('archivosDemo')).filter(x=>x.parent===id).map(x=>({id:x.id,name:x.nombre,folder:x.folder?{}:undefined,eTag:String(x.version)}));},
  async leer(id,nombre){const x=(await listar('archivosDemo')).find(x=>x.parent===id&&x.nombre===nombre);return x?{datos:structuredClone(x.datos),eTag:String(x.version)}:null;},
  async escribir(id,nombre,datos,eTag){const clave=id+'/'+nombre,x=await obtener('archivosDemo',clave),choque=await obtener('archivosDemo','forzar412');
    if(choque&&nombre==='albaranes-comun.json'){const {reemplazarTablas}=await import('./db.js');const filas=(await listar('archivosDemo')).filter(x=>x.id!=='forzar412');if(x){const externo={id:'cliente-externo',uid:'cliente-externo',nombre:'Alta concurrente',cif:'',direccion:'',poblacion:'',telefono:'',email:'',contacto:'',notas:'',creado:new Date().toISOString(),modificado:new Date().toISOString(),modificadoPor:'luis'};const actual=filas.find(f=>f.id===clave);actual.datos.clientes.push(externo);actual.version++;}await reemplazarTablas({archivosDemo:filas});throw errorEstado(412,'Choque simulado');}
    if((x&&String(x.version)!==eTag)||(!x&&eTag))throw errorEstado(412,'El archivo ha cambiado.');
    const r={id:clave,parent:id,nombre,datos:datos instanceof Blob?{pdf:true,tamano:datos.size}:structuredClone(datos),version:(x?.version||0)+1};await guardar('archivosDemo',r);return {id:clave,eTag:String(r.version)};},
  async carpeta(id,nombre){const clave=id+'/'+nombre;if(!await obtener('archivosDemo',clave))await guardar('archivosDemo',{id:clave,parent:id,nombre,folder:true,version:1});return clave;}
};}
