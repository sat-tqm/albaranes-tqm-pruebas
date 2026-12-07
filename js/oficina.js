import { guardar, obtener } from './db.js';
import { generarPDF, nombrePDF } from './pdf.js';
import { aviso, descargar, fecha, decimal, moneda, totales } from './utilidades.js';
export async function prepararOficina(a,empresa){const blob=await generarPDF(a,empresa);return new File([blob],nombrePDF(a),{type:'application/pdf'});}
export async function enviarOficina(a,empresa,file){
  const email=empresa.emailOficina?.trim();if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Configura un email de la oficina válido en Ajustes.');
  const asunto=(empresa.asuntoOficina||'Albarán {numero} · {cliente}').replaceAll('{numero}',a.numero).replaceAll('{cliente}',a.clienteSnapshot.nombre);
  const cuerpo=`Para: ${email}\nCliente: ${a.clienteSnapshot.nombre}\nFecha: ${fecha(a.fecha)}\nHoras: ${decimal(a.horasComputar)}\nTipo de cobro: ${a.tipoCobro||'Facturable'}${empresa.mostrarImportes?'\nTotal: '+moneda(totales(a.lineas).total):''}\n${a.pdfSharePointUrl||a.pdfOneDriveUrl||'Adjunta el PDF de este albarán.'}`;
  if(navigator.canShare?.({files:[file]})&&navigator.share){
    try{await navigator.clipboard.writeText(email);aviso('Email de la oficina copiado: pégalo en «Para» si tu app de correo no lo rellena');}catch{aviso('Pon este email en «Para»: '+email);}
    try{await navigator.share({files:[file],title:asunto,text:cuerpo});}catch(e){if(e.name==='AbortError')return false;throw e;}
  }else {descargar(file,nombrePDF(a));location.href=`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;}
  const actual=await obtener('albaranes',a.id);await guardar('albaranes',{...actual,enviadoOficina:new Date().toISOString()});aviso('Envío preparado en la aplicación del teléfono.');return true;
}
