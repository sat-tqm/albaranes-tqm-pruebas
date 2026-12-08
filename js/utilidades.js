export const VERSION='1.4.10';
export const moneda = valor => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(Number(valor) || 0);
export const decimal = valor => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(Number(valor) || 0);
export const hoy = () => { const f = new Date(); return `${f.getFullYear()}-${String(f.getMonth()+1).padStart(2,'0')}-${String(f.getDate()).padStart(2,'0')}`; };
export const fecha = valor => valor ? new Intl.DateTimeFormat('es-ES').format(new Date(`${valor.slice(0,10)}T12:00:00`)) : '—';
export const fechaHora = valor => valor ? new Date(valor).toLocaleString('es-ES') : '—';
export const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const redondear = numero => Math.round((Number(numero) + Number.EPSILON) * 100) / 100;
export function totales(lineas = []) {
  let base = 0; const tipos = {};
  for (const l of lineas) { const importe = redondear(l.cantidad * l.precio); const impuesto = redondear(importe * l.iva / 100); base += Math.round(importe*100); tipos[l.iva] = (tipos[l.iva] || 0) + Math.round(impuesto*100); }
  return { base: base/100, tipos: Object.fromEntries(Object.entries(tipos).map(([k,v])=>[k,v/100])), total:(base+Object.values(tipos).reduce((a,b)=>a+b,0))/100 };
}
export function horas(inicio, fin) { if (!inicio || !fin) return ''; const minutos = t => t.split(':').reduce((h,m)=>Number(h)*60+Number(m)); let n = minutos(fin)-minutos(inicio); if(n<0)n+=1440; return `${Math.floor(n/60)} h ${String(n%60).padStart(2,'0')} min`; }
export function aviso(mensaje, error = false) { const contenedor=document.getElementById('avisos');const el = document.createElement('div'); el.className = `aviso${error?' error':''}`; el.setAttribute('role',error?'alert':'status'); el.textContent = mensaje;contenedor.replaceChildren(el);setTimeout(()=>el.remove(),error?12000:5500); }
export function descargar(blob, nombre) { const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=nombre; a.click(); setTimeout(()=>URL.revokeObjectURL(url),60000); }
export function leerArchivo(archivo) { return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('No se pudo leer el archivo.'));r.readAsDataURL(archivo);}); }
export function cargarImagen(src) { return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('No se pudo cargar una imagen.'));img.src=src;}); }
export async function comprimirImagen(archivo, maximo=1600, calidad=.8) { if(!archivo.type.startsWith('image/'))throw new Error('Selecciona una imagen válida.'); const img=await cargarImagen(await leerArchivo(archivo)); const escala=Math.min(1,maximo/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*escala));c.height=Math.max(1,Math.round(img.height*escala));const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',calidad); }
export function campo(nombre, etiqueta, valor='', tipo='text', extra='') { return `<div class="campo"><label for="${nombre}">${etiqueta}</label><input id="${nombre}" name="${nombre}" type="${tipo}" value="${escapar(valor)}" ${extra}></div>`; }
export function area(nombre, etiqueta, valor='', extra='') { return `<div class="campo ancho"><label for="${nombre}">${etiqueta}</label><textarea id="${nombre}" name="${nombre}" ${extra}>${escapar(valor)}</textarea></div>`; }
export function formularioDatos(form) { return Object.fromEntries(new FormData(form)); }
export function insignia(estado) { return `<span class="insignia ${estado==='firmado'?'firmado':'pendiente'}">${estado==='firmado'?'Firmado':'Pendiente'}</span>`; }
export function htmlTotales(lineas) {const t=totales(lineas);return `<div class="totales"><div class="total-fila"><span>Base imponible</span><span>${moneda(t.base)}</span></div>${Object.entries(t.tipos).map(([iva,v])=>`<div class="total-fila"><span>IVA ${decimal(iva)} %</span><span>${moneda(v)}</span></div>`).join('')}<div class="total-fila gran-total"><span>Total</span><span>${moneda(t.total)}</span></div></div>`;}
export function csvFilas(texto) {
  const filas=[];let fila=[],valor='',comillas=false;
  texto=texto.replace(/^\uFEFF/,'');
  for(let i=0;i<texto.length;i++){const c=texto[i];if(c==='"'){if(comillas&&texto[i+1]==='"'){valor+='"';i++;}else if(comillas || valor===''){comillas=!comillas;}else throw new Error('CSV no válido: comillas inesperadas.');}else if(c===';'&&!comillas){fila.push(valor);valor='';}else if((c==='\n'||c==='\r')&&!comillas){if(c==='\r'&&texto[i+1]==='\n')i++;fila.push(valor);if(fila.some(v=>v.trim()))filas.push(fila);fila=[];valor='';}else valor+=c;}
  if(comillas)throw new Error('CSV no válido: faltan comillas de cierre.');fila.push(valor);if(fila.some(v=>v.trim()))filas.push(fila);return filas;
}
export const celdaCSV = v => `"${String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')}"`;
export function manejar(form, accion) {form.addEventListener('submit',async e=>{e.preventDefault();const botones=[...form.querySelectorAll('button[type=submit]')];botones.forEach(b=>b.disabled=true);try{await accion(e);}catch(error){aviso(error.message||'No se pudo completar la operación.',true);}finally{botones.forEach(b=>b.disabled=false);}});}

export function estadoNube(a){return `${a.enviadoOficina?'<span class="insignia firmado">Enviado</span>':''}${a.estadoSubida?`<span class="insignia pendiente">${escapar(a.estadoSubida)}</span>`:''}`;}
