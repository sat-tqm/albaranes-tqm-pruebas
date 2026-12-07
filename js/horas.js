import { estado } from './estado.js';
import { listar, obtener } from './db.js';
import { decimal, escapar, fecha, redondear, moneda } from './utilidades.js';

export function saldoBono(b, documentos) {
  const total=Number(b.HorasContratadas)||0;
  const ligados=documentos.filter(a=>String(a.BonoLookupId)===String(b.id)).sort((a,b)=>String(a.Fecha).localeCompare(String(b.Fecha))||Number(a.id)-Number(b.id));
  const consumido=redondear(ligados.reduce((n,a)=>n+(Number(a.Horas)||0),0));
  if(!total)return {total,consumido,libres:0,usadas:0,pct:100,n:1,ligados};
  const terminados=Math.floor(consumido/total+1e-9),usadas=redondear(consumido-terminados*total);
  return {total,consumido,usadas,libres:redondear(total-usadas),pct:Math.round(usadas/total*100),n:terminados+1,ligados};
}
export function periodoHoras(tipo,fecha=new Date()) {
  const y=fecha.getFullYear(),m=fecha.getMonth(),inicio=new Date(y,tipo==='Anual'?0:tipo==='Trimestral'?Math.floor(m/3)*3:m,1),fin=new Date(y,inicio.getMonth()+(tipo==='Anual'?12:tipo==='Trimestral'?3:1),1);
  const iso=f=>`${f.getFullYear()}-${String(f.getMonth()+1).padStart(2,'0')}-01`;
  return {inicio:iso(inicio),fin:iso(fin),etiqueta:tipo==='Anual'?'año':tipo==='Trimestral'?'trimestre':'mes'};
}
export const normalizar=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
const positivo=v=>Math.max(0,Number(v)||0);
const tieneValor=v=>v!==undefined&&v!==null&&String(v).trim()!=='';
export const verdadero=v=>v===true||v===1||['si','true','1'].includes(normalizar(v));
export function contratosCliente(servicios,documentos,reglas,clienteId,fecha=new Date()){
  const planes=Object.values(reglas?.planes||{});
  return servicios.filter(s=>String(s.ClienteLookupId)===String(clienteId)&&s.Estado==='Activo'&&![false,0].includes(s.Mantenimiento)&&!['no','false'].includes(normalizar(s.Mantenimiento))).map(s=>{
    const plan=planes.find(p=>!p.bono&&tieneValor(p.tipoId)&&tieneValor(s.TipoServicioLookupId)&&tieneValor(s.Modalidad)&&String(p.tipoId)===String(s.TipoServicioLookupId)&&normalizar(p.plan)===normalizar(s.Modalidad));
    const horas=tieneValor(s.HorasIncluidas)?positivo(s.HorasIncluidas):positivo(plan?.horas),salidas=tieneValor(s.SalidasIncluidas)?positivo(s.SalidasIncluidas):positivo(plan?.salidas),periodo=periodoHoras(s.PeriodoHoras||plan?.periodo||'Mensual',fecha);
    const ligados=documentos.filter(a=>String(a.ServicioLookupId)===String(s.id)&&a.Fecha?.slice(0,10)>=periodo.inicio&&a.Fecha.slice(0,10)<periodo.fin);
    const usadas=redondear(ligados.reduce((n,a)=>n+positivo(a.Horas),0)),salidasUsadas=ligados.filter(a=>verdadero(a.Salida)).length;
    return {...s,plan,horas,salidas,HorasIncluidas:horas,SalidasIncluidas:salidas,usadas,horasUsadas:usadas,salidasUsadas,libres:redondear(horas-usadas),periodo,esContrato:!!plan||horas>0||salidas>0};
  }).filter(s=>s.esContrato);
}
export async function controlCliente(clienteId,excluirId=null,fecha=new Date()) {
  if(estado.modo!=='gestion')return controlLocal(clienteId,excluirId,fecha);
  const [bonos,servicios,remotos,locales,meta]=await Promise.all(['spBonos','spServicios','spAlbaranes','albaranes'].map(listar).concat(obtener('spMeta',1)));
  const local=locales.filter(a=>a.id!==excluirId&&String(a.spClienteId)===String(clienteId));
  const sustituidos=new Set(local.filter(a=>a.spAlbaranId).map(a=>String(a.spAlbaranId)));
  const excluido=locales.find(a=>a.id===excluirId);if(excluido?.spAlbaranId)sustituidos.add(String(excluido.spAlbaranId));
  const documentos=remotos.filter(a=>!sustituidos.has(String(a.id))).concat(local.map(a=>({id:'local-'+a.id,Title:a.numero,Fecha:a.fecha,Horas:a.horasComputar||0,Salida:!!a.salida,BonoLookupId:a.tipoCobro==='Bono'?a.bonoId:null,ServicioLookupId:a.tipoCobro==='Contrato'?a.servicioId:null,pendiente:a.estadoSubida!=='Subido a Gestión TQM'})));
  const b=bonos.filter(b=>String(b.ClienteLookupId)===String(clienteId)&&normalizar(b.Estado)!=='cerrado').sort((a,b)=>String(b.FechaCompra).localeCompare(String(a.FechaCompra))||Number(b.id)-Number(a.id))[0];
  return {bono:b?{...b,...saldoBono(b,documentos)}:null,contratos:contratosCliente(servicios,documentos,meta?.reglasCobro,clienteId,fecha),reglaBono:Object.values(meta?.reglasCobro?.planes||{}).find(p=>p.bono===true)||null,documentos};
}
// Cálculo puro: las líneas del técnico se conservan aparte de las automáticas.
export function calcularCobro({control,actuacion,desplazamiento,horas=0,sinCargo=false,servicioId,preferencia,lineas=[]}){
  const contrato=control.contratos.find(s=>String(s.id)===String(servicioId))||control.contratos[0],bono=control.bono;
  const tipoCobro=sinCargo?'Sin cargo':contrato&&!(preferencia==='Bono'&&bono?.libres>0)?'Contrato':bono?'Bono':'Facturable';
  const h=positivo(horas),s=tipoCobro==='Contrato'?contrato:null,plan=s?.plan;
  const horasIncluidas=tipoCobro==='Contrato'?Math.min(h,Math.max(0,s.libres)):tipoCobro==='Bono'?(estado.modo==='gestion'?h:Math.min(h,bono.libres)):0;
  const horasFacturables=sinCargo?0:redondear(h-horasIncluidas),salida=!!desplazamiento;
  const salidaIncluida=!!(s&&salida&&s.salidasUsadas<s.salidas),salidaFacturable=salida&&!sinCargo&&!salidaIncluida;
  const precioHora=positivo(plan?.precioHora??actuacion?.precio),precioSalida=positivo((tipoCobro==='Bono'?control.reglaBono?.precioSalida:plan?.precioSalida)??desplazamiento?.precio);
  const automaticas=[],nombrePlan=plan?[plan.tipo,plan.plan].filter(Boolean).join(' '):s?.Title;
  const agregar=(t,descripcion,cantidad,precio)=>{if(cantidad>0)automaticas.push({auto:true,actuacionId:t.id,referencia:t.referencia||'',descripcion,cantidad,precio,iva:t.iva});};
  if(actuacion){if(normalizar(actuacion.unidad)==='h'){
    if(horasIncluidas)agregar(actuacion,`${actuacion.nombre} · ${decimal(horasIncluidas)} h incluidas en ${tipoCobro==='Bono'?'bono':nombrePlan}`,horasIncluidas,0);
    if(horasFacturables)agregar(actuacion,`${actuacion.nombre} · horas facturables`,horasFacturables,precioHora);
    if(sinCargo)agregar(actuacion,`${actuacion.nombre} · sin cargo`,h,0);
  }else agregar(actuacion,actuacion.nombre,1,sinCargo||tipoCobro==='Bono'?0:positivo(actuacion.precio));}
  if(desplazamiento)agregar(desplazamiento,`${desplazamiento.nombre} · ${sinCargo?'sin cargo':salidaIncluida?`salida incluida (${s.salidasUsadas+1} de ${s.salidas} este ${s.periodo.etiqueta})`:'salida facturable'}`,1,salidaFacturable?precioSalida:0);
  const manuales=lineas.filter(l=>!l.auto).map(l=>{const precio=l.precioSinCargo??l.precio;return {...l,precio:sinCargo?0:precio,...(sinCargo?{precioSinCargo:precio}:{})};});
  const todas=[...automaticas,...manuales],importeFacturable=sinCargo?0:redondear(todas.reduce((n,l)=>n+redondear(l.cantidad*l.precio),0));
  const conceptos=[];if(actuacion&&normalizar(actuacion.unidad)==='h'&&horasFacturables&&precioHora>0)conceptos.push(`${decimal(horasFacturables)} h a ${moneda(precioHora)}/h`);
  if(actuacion&&normalizar(actuacion.unidad)!=='h'&&!sinCargo&&tipoCobro!=='Bono'&&actuacion.precio>0)conceptos.push(`${actuacion.nombre} a ${moneda(actuacion.precio)}`);
  if(salidaFacturable&&precioSalida>0)conceptos.push(`la salida a ${moneda(precioSalida)}`);
  const material=redondear(manuales.reduce((n,l)=>n+redondear(l.cantidad*l.precio),0));if(material>0)conceptos.push(`otras líneas por ${moneda(material)}`);
  const avisoFacturacion=importeFacturable>0?`Se facturarán ${conceptos.join(' y ')} (total ${moneda(importeFacturable)} sin IVA)`:'';
  return {tipoCobro,servicioId:s?.id||null,bonoId:tipoCobro==='Bono'?bono.id:null,actuacionId:actuacion?.id||null,actuacionNombre:actuacion?.nombre||'',desplazamientoId:desplazamiento?.id||null,salida,horasIncluidas:redondear(horasIncluidas),horasFacturables,salidaIncluida,salidaFacturable,importeFacturable,sinCargo,lineas:todas,avisoFacturacion};
}
export function resumenCobro(a){if(a.horasIncluidas===undefined)return '';return `${decimal(a.horasIncluidas)} h incluidas · ${decimal(a.horasFacturables)} h facturables · ${a.salida?(a.sinCargo?'salida sin cargo':a.salidaIncluida?'salida incluida':'salida facturable'):'sin desplazamiento'}${a.importeFacturable!==undefined?` · ${moneda(a.importeFacturable)} sin IVA`:''}`;}
export function barra(pct){return `<progress class="${pct<75?'verde':pct<100?'ambar':'rojo'}" max="100" value="${Math.min(100,Math.max(0,pct))}" aria-label="Horas consumidas">${Math.round(pct)} %</progress>`;}
export function tarjetaHoras(control){const b=control.bono;return (b?`<article class="saldo"><h3>Bono ${b.n}: quedan ${decimal(b.libres)} h de ${decimal(b.total)} h</h3>${barra(b.pct)}<p>Compra: ${escapar(fecha(b.FechaCompra))}</p><small>${b.ligados.filter(a=>a.pendiente).length} albaranes pendientes de subir</small></article>`:'')+control.contratos.map(s=>{const nombre=s.plan?[s.plan.tipo,s.plan.plan].filter(Boolean).join(' '):s.Title;return `<article class="saldo"><h3>${escapar(nombre)}: ${s.horas||s.salidas?`${decimal(s.usadas)} de ${decimal(s.horas)} h · ${decimal(s.salidasUsadas)} de ${decimal(s.salidas)} salidas este ${escapar(s.periodo.etiqueta)}`:`sin horas incluidas${s.plan?.precioHora!=null?' · hora a '+moneda(s.plan.precioHora):''}${s.plan?.precioSalida!=null?' · salida a '+moneda(s.plan.precioSalida):''}`}</h3>${s.horas||s.salidas?barra(Math.max(s.horas?s.usadas/s.horas*100:0,s.salidas?s.salidasUsadas/s.salidas*100:0)):''}</article>`;}).join('');}
export function propuestaHoras(inicio,fin){if(!inicio||!fin)return 0;const minutos=t=>Number(t.slice(0,2))*60+Number(t.slice(3));let n=minutos(fin)-minutos(inicio);if(n<0)n+=1440;return Math.ceil(n/15)/4;}
export function avisoHoras(control,tipo,h,servicioId){if(tipo==='Bono'&&estado.modo!=='gestion'&&control.bono&&h>=control.bono.libres)return 'Este trabajo agota el bono. Las horas que superen el saldo se facturarán aparte.';if(tipo==='Bono'&&control.bono&&h>=control.bono.libres)return `Este trabajo agota el bono. ${decimal(Math.max(0,h-control.bono.libres))} h pasan al bono siguiente; avisa a la oficina para renovarlo`;const s=control.contratos.find(s=>String(s.id)===String(servicioId));if(tipo==='Contrato'&&s&&h>s.libres)return `Se superan las horas del contrato en ${decimal(h-s.libres)} h: se facturarán aparte`;return '';}

async function controlLocal(clienteId,excluirId,fecha){
  const [cliente,planes,bonos,albaranes]=await Promise.all([obtener('clientes',clienteId),listar('planes'),listar('bonosLocales'),listar('albaranes')]);
  if(!cliente)return {bono:null,contratos:[],documentos:[]};
  const documentos=albaranes.filter(a=>a.id!==excluirId&&!a.spClienteId&&a.clienteId===cliente.id&&(!a.espacio||estado.modo!=='carpeta'||a.espacio===estado.espacio)).map(a=>({id:a.uid,Title:a.numero,Fecha:a.fecha,Horas:a.tipoCobro==='Sin cargo'?0:a.horasComputar||0,Salida:a.tipoCobro!=='Sin cargo'&&!!a.salida,ServicioLookupId:cliente.uid,BonoLookupId:a.tipoCobro==='Bono'?a.bonoId:null}));
  const plan=planes.find(p=>p.id===cliente.planId&&p.activo),periodo=periodoHoras(cliente.periodo||plan?.periodo||'Mensual',fecha),ligados=documentos.filter(a=>a.Fecha>=periodo.inicio&&a.Fecha<periodo.fin);
  const horas=tieneValor(cliente.horasIncluidas)?positivo(cliente.horasIncluidas):positivo(plan?.horas),salidas=tieneValor(cliente.salidasIncluidas)?positivo(cliente.salidasIncluidas):positivo(plan?.salidas),usadas=ligados.reduce((n,a)=>n+positivo(a.Horas),0),salidasUsadas=ligados.filter(a=>a.Salida).length;
  const contratos=plan&&!plan.bono||horas||salidas?[{id:cliente.uid,Title:plan?.nombre||'Condiciones propias',plan:plan?{...plan,plan:plan.nombre}:null,horas,salidas,usadas,salidasUsadas,libres:redondear(horas-usadas),periodo}]:[];
  const disponibles=bonos.filter(b=>(b.clienteUid===cliente.uid||b.clienteId===cliente.id)&&b.estado!=='cerrado').sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  let bono=null;for(const b of disponibles){const total=positivo(b.horas),ligados=documentos.filter(a=>a.BonoLookupId===b.id),consumido=ligados.reduce((n,a)=>n+positivo(a.Horas),0),libres=Math.max(0,redondear(total-consumido));if(libres>0){bono={...b,Title:b.nombre,HorasContratadas:total,FechaCompra:b.fecha,total,consumido,libres,pct:total?consumido/total*100:100,n:1,ligados};break;}}
  return {bono:bono?.libres>0?bono:null,contratos,reglaBono:planes.find(p=>p.bono&&p.activo)||null,documentos};
}
