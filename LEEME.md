# Albaranes TQM · v1.4.0

PWA en HTML, CSS y JavaScript con módulos ES, sin frameworks ni instalación de dependencias. MSAL Browser 4.30 está incluida localmente. IndexedDB es siempre la base de trabajo, también sin cobertura. Se puede trabajar solo en el dispositivo, compartir archivos en OneDrive o conectar con Gestión TQM. Los planes y bonos locales permiten el cobro automático sin Gestión.


## Tres modos de trabajo (versión 1.4.0)

La primera apertura muestra un asistente en **Ajustes › Modo de trabajo**. El modo inicial es **Solo este dispositivo**. Cambiar de modo o de carpeta pide confirmación y conserva los datos locales. La cabecera indica el modo y el estado de conexión, cambios pendientes o minutos desde la sincronización. Esta versión se ha preparado y probado localmente; este encargo no publica la web.

| Modo | Origen de clientes y cobro | Destino de los albaranes |
| --- | --- | --- |
| Solo este dispositivo | Clientes, tarifas, planes y bonos creados en la app | IndexedDB; copia JSON manual |
| Carpeta compartida en OneDrive | Archivo común y planes de la ficha del cliente | IndexedDB y archivo de su técnico; PDF opcional |
| Conectada a Gestión TQM | Clientes, contratos, bonos y ReglasCobro de SharePoint | IndexedDB y subida de firmados a Gestión según la configuración existente |

**Ningún modo exige conexión para redactar, calcular, guardar y firmar con los datos ya descargados.** El inicio de sesión inicial, las altas de acceso a una carpeta y la primera descarga sí necesitan conexión. Google Drive aparece como **Próximamente**; `js/archivos.js` define el contrato de proveedor (`leer`, `escribir`, `listar`, `carpeta`, eTag), pero no implementa acceso a Google.

### Solo este dispositivo: preparar el cobro

1. Revisa empresa, numeración y tarifas. Las categorías de mano de obra y desplazamiento determinan los desplegables del editor.
2. En **Ajustes › Planes de cobro**, crea planes con nombre, horas, salidas, periodo, precios y estado activo. También puedes crear el registro **Bono de horas**, con precio de salida.
3. En **Clientes › Ficha**, selecciona **Plan contratado** o **Sin plan**. Las horas y salidas propias opcionales y el periodo propio prevalecen sobre el plan. Guarda el cliente para aplicar las condiciones.
4. Después de guardar el cliente, registra sus bonos: nombre, horas compradas, fecha y estado. Se muestra el saldo calculado a partir de sus albaranes. Se utiliza el bono activo más reciente que tenga saldo; cierra los bonos que ya no deban utilizarse.
5. En el editor se aplica el mismo reparto de líneas automáticas del modo Gestión. Un valor vacío en horas/salidas del plan equivale a cero incluidas; un precio vacío utiliza la tarifa. Los bonos locales representan compras finitas: las horas que superen su saldo se facturan; no se inventa una renovación. La compra siguiente se registra desde la ficha.

### Compartir una carpeta con varios técnicos

1. El administrador registra una aplicación en Microsoft Entra y configura **clientId** y **tenantId** en **Ajustes › Microsoft 365 › Avanzado**. No se utilizan secretos de cliente ni contraseñas en la PWA.
2. Elige la autoridad en `tenantId`: ID/dominio de una organización, **common** para organizaciones y cuentas personales admitidas, o **consumers** para cuentas personales de Microsoft. El registro de Entra debe estar configurado para admitir los tipos de cuenta elegidos; cambiar el texto de autoridad no amplía por sí solo las cuentas admitidas.
3. Configura los permisos delegados de Graph **Files.ReadWrite** y **Files.ReadWrite.All** para carpetas compartidas por otros. El consentimiento depende de las políticas de la organización. Los scopes de SharePoint se solicitan únicamente en el modo **Gestión TQM**. Conecta con Microsoft 365 mediante MSAL.
4. En **OneDrive › Elegir carpeta**, navega por tu unidad o por las entradas **Compartida:** (accesos directos añadidos a Mi OneDrive). Para una carpeta de **Compartidas conmigo** sin acceso directo, pulsa **Compartidas conmigo · Abrir por enlace** y pega su enlace HTTPS de OneDrive/SharePoint; después pulsa **Usar esta carpeta**. El enlace se resuelve con Microsoft y no se almacena. La app conserva el **driveId** y el **itemId** de la carpeta; las rutas visibles solo orientan al usuario. Si una selección antigua carece de driveId, selecciónala de nuevo.
5. Elige **Carpeta compartida en OneDrive** y pulsa **Usar este modo**. Al pasar desde el dispositivo se ofrece subir los clientes, tarifas, planes y bonos al común y los albaranes locales al archivo del técnico. Si rechazas la oferta, los datos privados se conservan locales. La primera sincronización crea el común si no existe; esa cuenta se convierte en administradora.
6. En **Ajustes › Técnicos**, el administrador da de alta nombre, email de Microsoft, rol y una **serie única**, por ejemplo JM. Los emails y series no se repiten. Para conservar el histórico, se desactivan técnicos; una serie con albaranes no se cambia desde el formulario.
7. **El administrador debe compartir la carpeta desde OneDrive con cada email, con permiso de edición.** Dar de alta un técnico en la app no comparte automáticamente la carpeta. Una cuenta que puede abrir la carpeta pero no figura activa en Técnicos recibe «Pide al administrador que te dé de alta».
8. Cada técnico entra con su propia cuenta de Microsoft y selecciona exactamente la misma carpeta. Si cambia la carpeta elegida, debe confirmar de nuevo el modo antes de sincronizar.

El administrador cambia empresa, técnicos, tarifas, categorías y planes. Cualquier técnico crea y edita clientes y bonos. Las pantallas restringidas se muestran en solo lectura y las operaciones normales de escritura comprueban el rol. **Es un control de la app, no una barrera de seguridad de OneDrive:** un usuario con permiso de edición de la carpeta puede modificar los JSON directamente. Usa únicamente cuentas de confianza y conserva copias/versiones de OneDrive.

Microsoft retiró la enumeración Graph `sharedWithMe` después de noviembre de 2026. Por eso el selector utiliza accesos directos y resolución del enlace compartido; no promete enumerar automáticamente todas las carpetas de «Compartidas conmigo». Véase [aviso oficial de Microsoft](https://learn.microsoft.com/en-us/graph/api/drive-sharedwithme?view=graph-rest-1.0).

### Archivos y sincronización

```text
carpeta elegida/
  albaranes-comun.json
  tecnicos/<idTecnico>.json
  pdf/<idTecnico>/<año>/<nombre>.pdf   (opcional)
```

El común tiene formato `albaranes-tqm-comun`, versión 1, con empresa (logo omitido si supera 1 MB), técnicos, clientes, categorías, tarifas, planes, bonos y marcas de borrado. Los registros llevan identificador estable, fecha ISO y autor. El archivo de técnico tiene formato `albaranes-tqm-tecnico`, versión 1, con sus albaranes, imágenes y firmas en base64, numeración, firma personal y configuración de correo a la oficina. **La app escribe exclusivamente el archivo del técnico conectado**; descarga los demás para consulta y cálculo de consumo.

Se sincroniza al abrir, recuperar la conexión, tres segundos después del último cambio y con **Sincronizar**. El común se actualiza con **If-Match** y el eTag leído. Un 412 provoca descarga, fusión por identificador y fecha de modificación, aplicación de borrados posteriores y reintento, con un máximo de tres intentos. El alta inicial utiliza conflicto `fail` para impedir sobrescribir otra creación simultánea. Referencia técnica: [driveItem y comportamiento de conflictos de Microsoft Graph](https://learn.microsoft.com/en-us/graph/api/resources/driveitem). Una operación fallida conserva los datos y el estado pendiente para volver a sincronizar.

La serie y el contador pertenecen al técnico: JM produce `JM-2026-0001`. El correo a la oficina y la firma del técnico también son personales. La firma personal puede cargarse en **Ajustes › Numeración y servicio**, como PNG/JPEG de hasta 1 MB; se conserva con los nuevos documentos y se representa en el PDF. El listado muestra sus albaranes por defecto; **Todos los técnicos** permite consultar el resto, sin editar, firmar, eliminar ni duplicar desde sus fichas. El consumo del periodo incorpora los documentos descargados de todos los técnicos y los locales del mismo cliente, identificados por UID.

**Límites de la carpeta compartida:**

- Los cambios de un dispositivo sin conexión son desconocidos para los demás hasta sincronizar. Dos técnicos que consumen simultáneamente un saldo sin cobertura pueden exceder el cupo. Revisa el cobro y sincroniza antes de emitir si necesitas un saldo actualizado.
- Los conflictos del común dependen del reloj ISO de los dispositivos: mantén su hora correcta. No hay servidor que arbitre reservas de horas ni transacciones entre todos los archivos.
- Un archivo propio modificado simultáneamente por el mismo técnico en otro dispositivo se protege con eTag; el conflicto deja la subida pendiente. Evita editar la misma serie desde varios dispositivos a la vez. La fusión automática de 412 se aplica al común.
- Cada archivo de técnico incluye fotos y firmas, por lo que puede crecer. No se implementan subidas fragmentadas ni archivos históricos divididos. La cuota y los límites de OneDrive siguen aplicándose.
- El borrado de un cliente con albaranes locales o descargados se rechaza. Los documentos todavía no sincronizados por otros técnicos no pueden comprobarse. Conserva los clientes con histórico.
- Los PDF firmados se suben si marcas la casilla de Ajustes; un error mantiene la sincronización pendiente. No se borran PDF históricos al borrar un albarán.
- La configuración del registro, el consentimiento, las cuentas personales y las carpetas reales compartidas requieren validación en el tenant de destino. Las pruebas de esta entrega utilizan el proveedor simulado, sin autenticar cuentas reales.

### Gestión TQM

Selecciona **Conectada a Gestión TQM** antes de actualizar sus listas. Se conserva el flujo de MSAL, SharePoint y cola de firmados. Los planes y bonos de las fichas y la lista de planes de Ajustes muestran **Viene de Gestión TQM** y son de solo lectura. El editor utiliza `spServicios`, `spBonos` y las reglas de `spMeta`, conservando las excepciones, precios especiales y campos de subida de la versión anterior.

### Demostración sin Microsoft

Pulsa **Ajustes › Probar carpeta compartida (demo)**. Los archivos viven en la tabla IndexedDB `archivosDemo`, separada del simulador de Gestión. Se crean Ana (administradora, AN) y Luis (técnico, LU). Crea con Ana un cliente con plan Estándar de una hora y una salida, y tarifas con sus categorías. **Cambiar de técnico (demo)** permite entrar como Luis, comprobar sus permisos y hacer un albarán de tres horas con salida: una hora y salida incluidas, dos horas facturables. Al volver con Ana y crear otro albarán del mismo mes, las inclusiones ya están consumidas. **Simular choque 412** añade un cliente concurrente y verifica la fusión. La demo existente de Gestión continúa disponible en su apartado Microsoft 365.

### Migración y copias

IndexedDB `albaranes-tqm` pasa a versión 3, con tablas de planes, bonos, técnicos, modo, archivos simulados y borrados. Se conservan las claves numéricas y sus referencias. La migración idempotente añade `uid`, `modificado` y `modificadoPor`; los archivos usan UID y, al descargarlos, remapean las referencias a las claves locales del dispositivo.

La copia JSON sigue con formato `albaranes-tqm` versión 2 y añade las tablas nuevas, incluyendo configuración personal y modo. No exporta el almacenamiento de MSAL ni tokens. Se aceptan copias v1 y v2 anteriores que no tengan estas tablas; se crean vacías y se migran las identidades. Restaurar reemplaza los datos locales, como antes, y la interfaz pide confirmación; exporta tu copia antes. Cierra las demás pestañas al actualizar el esquema o restaurar.

## Dirección publicada

**<https://sat-tqm.github.io/albaranes-tqm/>** (GitHub Pages, repositorio `sat-tqm/albaranes-tqm`).

Solo se publica el programa. Los datos se guardan en cada dispositivo y nunca se suben a GitHub. Microsoft 365 recibe los datos correspondientes al modo de trabajo elegido y los PDF cuando se activa su subida.

### Instalar en el móvil

- **Android (Chrome):** abre la dirección, pulsa el menú ⋮ → **Añadir a pantalla de inicio** → **Instalar**.
- **iPhone (Safari):** abre la dirección, pulsa **Compartir** → **Añadir a pantalla de inicio**.

La primera vez hay que abrirla con conexión. Después funciona sin cobertura.

### Publicar una nueva versión

1. Haz los cambios y sube `VERSION_CACHE` en `sw.js` (y `VERSION` en `js/utilidades.js`).
2. Ejecuta `git add -A`, `git commit -m "..."` y `git push`. GitHub Pages actualiza la web en uno o dos minutos.
3. Los móviles reciben la versión nueva al cerrar y volver a abrir la app.

## Probar en Windows

Abre **Windows PowerShell 5.1** en esta carpeta y ejecuta:

```powershell
powershell -ExecutionPolicy Bypass -File .\servir.ps1
```

Abre <http://localhost:8080/>. Mantén la consola abierta; Ctrl+C detiene el servidor. El parámetro opcional `-Puerto 8081` permite otro puerto. El script no modifica ExecutionPolicy, no instala módulos y no exige elevación por defecto. Si Windows deniega la escucha, revisa la reserva de URL con el administrador; no se cambia automáticamente la configuración del equipo.

No abras index.html mediante `file://`: los módulos y el service worker necesitan HTTP local o HTTPS. El servidor de pruebas solo escucha en localhost y solo sirve los recursos de la app; el APK y el análisis no se exponen.

## Primer uso

1. En Ajustes revisa los datos de empresa, el CIF (inicialmente vacío), el técnico, la serie y las cláusulas proporcionadas. Guarda los cambios.
2. Crea un cliente y configura los precios de Tarifas. Las siete actuaciones iniciales tienen precio cero.
3. Pulsa + en Albaranes, selecciona el cliente, describe el servicio, añade líneas y fotos. Guarda o pulsa Guardar y firmar.
4. El cliente introduce su nombre y dibuja su firma. El DNI es opcional. Confirmar registra la fecha y hora del dispositivo.
5. En el detalle puedes ver el PDF, compartirlo o descargarlo. Si el navegador no comparte archivos, descarga y ofrece un enlace al correo del cliente. El PDF debe adjuntarse manualmente al correo.

La numeración se asigna al guardar un documento nuevo dentro de la misma transacción que incrementa el contador. El año procede de la fecha del albarán. El contador de la serie continúa al cambiar el año; no se reutilizan números eliminados. Duplicar crea un nuevo albarán pendiente, con las mismas líneas y fotos, fecha actual y sin firma ni horas.

Editar un firmado pide confirmación al entrar y, al guardar, borra la firma y pasa a pendiente. Cancelar sin guardar conserva el original. Si otra pestaña ha cambiado el documento, se impide guardar una edición o firma desactualizada. Los datos del cliente se copian al guardar y se conservan en el documento; editar la ficha de cliente no cambia albaranes anteriores. Empresa y opciones de PDF se consultan al generar cada PDF.

## Instalar en el móvil y publicar

Publica **solo** `index.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/` y `assets/img/` en un alojamiento estático con **HTTPS** y tipos MIME correctos. Funciona en raíz o subcarpeta; todas las rutas son relativas. No subas APK, análisis, copias, pruebas ni documentación privada. Esta entrega no publica nada.

Abre la dirección HTTPS desde el móvil, espera a la primera carga completa y al registro del service worker. En Chrome para Android usa el menú de instalación o Añadir a pantalla de inicio. En Safari para iPhone usa Compartir → Añadir a pantalla de inicio. Las opciones dependen del navegador. `localhost` en el teléfono se refiere al propio teléfono: el servidor del PC no permite instalarla allí por sí solo.

La app precarga sus recursos locales y los sirve con estrategia cache-first. La fuente Krub puede cargarse desde Google Fonts con conexión; sin ella se utiliza sans-serif. El resto de funciones esenciales no requiere red. Llamadas, mapas, correo y compartir dependen del dispositivo y pueden necesitar conexión. Para una actualización incrementa `VERSION_CACHE` en sw.js y `VERSION` en utilidades.js, y cierra todas las pestañas de la versión anterior.

## Copias y datos

En Ajustes → Exportar copia JSON se obtiene `albaranes-tqm-copia-AAAA-MM-DD.json` con toda la base, imágenes y firmas incluidas. Copia el archivo fuera del dispositivo. Restaurar valida la estructura y las referencias, pide confirmación y reemplaza todas las tablas en una transacción. La base se actualiza de v1 a v2 añadiendo almacenes; conserva clientes, albaranes, empresa, tarifas y numeración. Se aceptan copias v1 y v2. La copia incluye ajustes Microsoft 365, cachés de SharePoint, cola de subida y simulador, pero excluye tokens y caché MSAL de localStorage. Si falla, la transacción conserva los datos anteriores. Una copia dañada o incompatible se rechaza antes de modificar la base. No se fusionan copias.

Los datos pertenecen al origen (protocolo, dominio y puerto) del navegador. Cambiar de URL, de navegador o de perfil abre otro almacenamiento. Borrar los datos del sitio elimina la información. El navegador puede liberar espacio; solicita almacenamiento persistente desde Ajustes y mantén copias externas. No uses navegación privada para trabajo real. Si falta espacio, se muestra un error: no des por guardado el documento sin el aviso de confirmación.

El JSON incluye datos de clientes y firmas sin cifrar. Custódialo con los controles de acceso habituales de la empresa. La conformidad dibujada es una imagen con fecha del dispositivo, sin certificado criptográfico ni sello de tiempo externo.

La exportación de albaranes a CSV usa `;`, BOM UTF-8 e importes con coma decimal. Protege las celdas que Excel podría interpretar como fórmulas. Para importar clientes utiliza UTF-8 y esta cabecera exacta:

```csv
nombre;cif;direccion;poblacion;telefono;email
Cliente de ejemplo;B00000000;Calle Ejemplo 1;Irún;600000000;cliente@example.com
```

Para importar tarifas (Ajustes → Intercambio con Excel → Importar tarifas desde CSV) usa esta cabecera. El precio va sin IVA y admite coma decimal; si el IVA está vacío se aplica el 21 %. Tienes un ejemplo listo en `plantilla-tarifas.csv`:

```csv
nombre;referencia;precio;iva;unidad;categoria
Mantenimiento informático (h);MANT-H;45,00;21;h;Actuaciones
```

Para que la referencia aparezca en el PDF, activa **Ajustes → Opciones del PDF → Mostrar la referencia del producto**. Solo la llevan las líneas añadidas desde una tarifa que tenga referencia.

Se admiten campos entre comillas, punto y coma y saltos de línea dentro de ellos, y comillas escapadas como `""`. La importación añade registros; repetirla puede duplicarlos. No se permite eliminar clientes vinculados a albaranes.

## PDF y cálculos

Cada página se dibuja en canvas A4 de 1240 × 1754 px. El escritor propio crea un PDF 1.4 con una imagen JPEG `/DCTDecode` por página, tabla xref y offsets en bytes. Texto, líneas extensas, cláusulas y fotos se paginan; se repiten cabecera y pie con número de página. Las fotografías van en páginas adicionales. El contenido es rasterizado: no es texto seleccionable ni un PDF accesible etiquetado. Muchas fotos producen archivos grandes y consumen memoria al generarse.

Cada base de línea y su IVA se redondean a céntimos antes de sumar. Las cantidades admiten dos decimales; las horas que terminan antes del inicio se interpretan como un servicio que acaba al día siguiente. Mostrar importes y Mostrar horas afectan al PDF. Los importes del PDF se muestran para todos los tipos de cobro cuando está activa la opción Mostrar importes. Se muestra el reparto de horas y salida; Bono incluye el saldo tras el servicio.

## Validación manual de aceptación

- Crear cliente → tarifa con precio → albarán con dos líneas e imagen → firmar → abrir PDF y compartir/descargar.
- Editar el firmado, aceptar aviso y guardar: debe quedar pendiente sin firma. Duplicar y verificar que avanza el número.
- Introducir numerosas líneas, párrafos largos y varias fotos: revisar todas las páginas y los totales del PDF.
- Exportar JSON, guardar el archivo fuera del sitio, borrar datos del sitio, recargar e importar: deben volver firmas, fotos y numeración.
- Tras la primera carga, cerrar y reabrir sin red; comprobar que abre la app y permite crear y consultar documentos.
- Probar en anchura 375 px y escritorio. Dibujar con dedo y girar el móvil: debe conservar la firma.
- Revisar consola y comprobar los JS con `node --check` si está disponible. Node solo se usa para comprobar; no se necesita para ejecutar la app.

El APK, el análisis y los recursos de marca originales se han conservado sin modificaciones.

## Microsoft 365: preparación en Microsoft Entra ID

Estos pasos los realiza el administrador en **Microsoft Entra admin center**, dentro del tenant de TQM. No se incluyen identificadores reales en el repositorio y no se modifica la web Gestión TQM.

1. Abre **Identidad → Aplicaciones → Registros de aplicaciones → Nuevo registro**. Nombre sugerido: Albaranes TQM. Selecciona cuentas de este directorio organizativo.
2. En **Autenticación → Agregar una plataforma → Aplicación de página única (SPA)** registra exactamente ambas direcciones:
   - https://sat-tqm.github.io/albaranes-tqm/
   - https://sat-tqm.github.io/albaranes-tqm/index.html
3. Guarda los cambios. No crees un secreto de cliente y no actives el flujo implícito. MSAL utiliza autorización con PKCE. La app calcula redirect URI como origin + pathname, sin hash.
4. En **Permisos de API → Agregar un permiso → Microsoft Graph → Permisos delegados**, añade **Sites.Manage.All** y **Files.ReadWrite**. Concede el consentimiento de administrador para la organización cuando lo requiera Entra. Scopes solicitados: https://graph.microsoft.com/Sites.Manage.All y https://graph.microsoft.com/Files.ReadWrite.
5. En **Información general**, copia el ID de aplicación (clientId) y el ID del directorio (tenantId). Introdúcelos en **Ajustes → Microsoft 365 → Avanzado** de la PWA. Nunca los pegues en archivos JS.
6. Obtén siteId mediante Microsoft Graph, con una herramienta autorizada por el administrador: GET /sites/tqmsistemas.sharepoint.com:/sites/GestionTQM. Consulta después GET /sites/{siteId}/lists y copia los ID de Clientes, Bonos, Albaranes, Servicios y Ajustes. La app necesita los ID, no las URL de las listas. Introduce los cinco ID y siteId en Avanzado y guarda.
7. Concede al usuario acceso al sitio y a sus listas y biblioteca. El consentimiento de API no sustituye los permisos del usuario en SharePoint. Pulsa **Conectar con Microsoft 365**, elige cuenta y luego **Actualizar desde Gestión TQM**. **Cambiar de cuenta** vuelve a abrir la selección de cuenta; **Desconectar** usa logout por redirect.
8. Revisa el nombre del técnico que se escribirá en Tecnico y configura una **serie propia por técnico** en Numeración. Revisa también Email de la oficina y el asunto.
9. Solo cuando se quiera habilitar la escritura, activa **Subir mis albaranes firmados a Gestión TQM** (desactivado por defecto). Elige por separado PDF en SharePoint y/o carpeta de OneDrive. Los documentos que ya estaban firmados antes de activar la subida deben editarse y volver a firmarse para entrar en la cola.

Para probar login real en localhost registra también la URI exacta del servidor local como SPA. No hacen falta credenciales ni Entra para probar el modo demostración. Si falla el login, la aplicación sigue permitiendo usar los datos locales y la caché existente.

Referencias oficiales: [inicialización y redirect de MSAL](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/initialization), [subida de archivos](https://learn.microsoft.com/en-us/graph/api/driveitem-put-content), [creación de carpetas](https://learn.microsoft.com/en-us/graph/api/driveitem-post-children).

## Enlace de configuración

En Ajustes pulsa **Copiar enlace de configuración**. Se genera la URL de esta instalación con el fragmento #config= seguido de JSON UTF-8 codificado en base64url. Al abrirlo, la PWA muestra el sitio, los ID de las listas y si es demostración, y pide confirmar antes de guardar. Después limpia el hash y abre Ajustes. No incluye técnico ni carpeta de OneDrive; cada técnico los elige en su dispositivo. La codificación no cifra el contenido. No contiene contraseñas ni tokens.

La configuración solo se guarda en IndexedDB, en ajustesM365. La sesión MSAL permanece en localStorage y nunca entra en las copias JSON. Una copia restaurada requiere iniciar sesión de nuevo si no existe una sesión en ese navegador.

## Demostración sin SharePoint

Abre **Ajustes → Microsoft 365 → Avanzado → Probar con datos de ejemplo**, o abre la aplicación con **#config=eyJkZW1vIjp0cnVlfQ** y confirma. La cabecera indica **MODO DEMOSTRACIÓN**. No se hace login ni se envían datos a Microsoft.

El simulador guarda sus datos en demoGraph, separado de los datos reales: tres clientes, un bono de 12 h para Taller, Sistemas Estándar para Taller (1 h y 1 salida), Sistemas Básico para Comercio (sin inclusiones) y Oficina sin plan. Las columnas de cobro están presentes. Los clientes y albaranes locales anteriores se conservan. Activar otro entorno reemplaza las cachés remotas, y se impide cambiar mientras haya subidas pendientes. Los documentos nuevos identifican el entorno para evitar subir una prueba al sitio real.

Para probar la subida, activa la casilla de subida después de entrar en demo; sigue desactivada por defecto. Opcionalmente activa PDF en SharePoint y elige una carpeta del OneDrive simulado. Crea un trabajo de 3 h para Taller Ejemplo con Mantenimiento informático y Desplazamiento Irún: asigna Contrato, incluye 1 h y la salida, y avisa de 2 h × 35 €. Para probar el aviso del bono, selecciona Bono en «Cargar las horas a» e indica horas suficientes para agotarlo. Firmar crea el elemento simulado; los enlaces example.invalid son ficticios. El simulador conserva los cambios al recargar.

## Horas, clientes y sincronización

**Actualizar desde Gestión TQM** aparece en Clientes y Ajustes. Al arrancar y al volver la conexión se actualiza la caché si han pasado más de 30 minutos. Se conserva la última sincronización completa si una descarga falla; se usan todas las páginas de Graph. Los clientes locales siguen siendo editables; los de SharePoint llevan la marca Gestión TQM y se seleccionan para crear documentos, sin edición de su ficha.

El bono vivo es el más reciente por FechaCompra cuyo Estado no sea Cerrado. Se calcula con la misma regla de ciclos de Gestión TQM: consumido redondeado a dos decimales, terminados = floor(consumido / total + 1e-9), usadas = consumido − terminados × total, libres = total − usadas y n = terminados + 1. Un ciclo exacto abre el bono siguiente; total cero deja cero libres. Los albaranes locales se suman sin duplicar la versión remota de un documento subido o editado.

Las horas propuestas se redondean al cuarto de hora superior a partir de inicio y fin; se pueden editar. Guardar pide confirmación si hay importe facturable o se agota el bono. El saldo mostrado incluye documentos locales guardados aún sin subir o sin firmar. La vista **Horas** ordena por menos horas libres y permite ver el bono en curso.

Los contratos se reconocen por ReglasCobro, HorasIncluidas o SalidasIncluidas, sin exigir columnas opcionales. Sus periodos son meses, trimestres y años naturales de la fecha del albarán. No se crean ni cambian columnas desde esta app. Origen, TipoCobro y EnlacePDF se envían únicamente cuando existen.

Los saldos sin red corresponden a la última sincronización más los trabajos de este dispositivo. Otros técnicos pueden consumir horas a la vez: esta PWA no impone un bloqueo global en SharePoint. Actualiza antes de una intervención y coordina las renovaciones con oficina.

## Cola de subida y PDF

La firma y la entrada en cola se guardan en una misma transacción. Al firmar, arrancar, recuperar la conexión o pulsar **Reintentar**, se procesan los pendientes. Si la subida está desactivada o no hay cuenta, la cola se conserva. Los errores quedan visibles en detalle y Ajustes. Se usa un bloqueo entre pestañas cuando el navegador ofrece Web Locks para impedir que una subida y una edición se pisen.

Orden: PDF a la biblioteca predeterminada del sitio, PDF a OneDrive si se eligió carpeta, y elemento Albaranes. Se crean las carpetas necesarias. SharePoint utiliza carpeta configurada/año/nombrePDF; OneDrive utiliza carpeta elegida/año/nombrePDF. Los reintentos reemplazan el mismo archivo. Las URL se conservan antes de escribir la lista.

Antes de crear se busca Title por número. Un documento identificado como de esta app se recupera para actualizarlo; una colisión con otro origen o sin la marca Albaranes TQM en notas se rechaza. Si aparece ese error, usa una serie propia y duplica el documento para obtener un número nuevo. Editar y volver a firmar conserva spAlbaranId y actualiza el mismo elemento mediante PATCH. Borrar localmente un documento ya subido **no lo borra en Gestión TQM**.

**Advertencia del saldo de Support:** Gestión TQM suma Importe como deuda con el técnico externo. La app **nunca escribe Importe ni Desplazamiento** en la lista Albaranes. Envía Title, Fecha, ClienteLookupId, Tecnico, Horas, Notas y BonoLookupId solo para Bono; al cambiar un documento existente a otro tipo limpia el vínculo anterior. ServicioLookupId, TipoCobro, Origen y EnlacePDF dependen de las columnas detectadas. Los precios del PDF no se transfieren al saldo de Support.

La subida directa de archivos de Graph admite hasta 250 MB por archivo. Mantén pocas fotos por albarán y guarda copias externas. La app no modifica Gestión TQM ni configura permisos del sitio.

## OneDrive y copia de seguridad

En Ajustes, OneDrive muestra la cuenta conectada y permite navegar por carpetas, retroceder, crear una carpeta y pulsar **Usar esta carpeta**, incluida la raíz. **No guardar en OneDrive** quita el destino. **Guardar copia en OneDrive** sube el mismo JSON completo que la exportación local. No incluye tokens; sí datos de clientes y firmas sin cifrar. Elegir otra cuenta cambia también la cuenta con la que se accede a SharePoint: debe tener permisos sobre GestionTQM.

## Enviar a la oficina

Configura un email válido y el asunto (por defecto Albarán {numero} · {cliente}). En detalle las acciones aparecen en este orden: Firmar si procede, Enviar a la oficina, Ver PDF, Compartir, Llamar, Cómo llegar, Editar, Duplicar y Eliminar separado en rojo.

Con Web Share de archivos se prepara el PDF, se intenta copiar el email y se abre el selector del móvil. El cuerpo contiene Para, cliente, fecha, horas, tipo, total si está activado y enlace al PDF cuando exista. El usuario elige la app de correo y pega el destinatario si hace falta. Sin soporte para compartir archivos se descarga el PDF y se abre mailto con destinatario, asunto y cuerpo; el usuario lo adjunta manualmente.

**Enviado** registra que se entregó el contenido al selector o se abrió el correo. No acredita que el usuario haya pulsado Enviar ni que el servidor haya entregado el mensaje. Cancelar Web Share no marca el documento como enviado.

## Evidencias de la versión 1.2.0

Consulta tmp/pruebas-v12/INFORME.md, resultados.json, complementarias.json, offline-edicion.json y las ocho capturas 360/412 de inicio, editor, firma y detalle. Las pruebas usan Chrome aislado con perfil temporal fuera del proyecto, un servidor local y datos ficticios. La migración se comprueba creando antes una base v1 real. MSAL y las operaciones Graph se comprueban además con respuestas simuladas.

Queda por probar con vuestra cuenta real: consentimiento de Entra, políticas de acceso, esquemas y permisos efectivos del sitio, biblioteca y OneDrive, y login/compartir/correo en la APK TWA y móviles físicos. No se ha compilado ni publicado la APK, ni se ha hecho commit o push.


## Cobro automático y categorías (1.3.0)

Tarifas agrupa los precios por categorías guardadas en empresa.categoriasTarifa. Actuaciones y Desplazamientos son permanentes; pueden renombrarse y cambiar su uso. «Gestionar categorías» permite crear, ordenar (número menor primero), renombrar y borrar categorías sin tarifas, incluidas las inactivas. El uso determina si aparecen como actuación, salida u otros materiales. La migración de tarifas existentes es automática e idempotente: nombres con «desplaz» van a Desplazamientos, el resto a Actuaciones. No cambia la versión de IndexedDB. Las copias antiguas se migran también al restaurarlas.

La importación CSV admite `nombre;referencia;precio;iva;unidad` y una sexta columna opcional `categoria`, por nombre (comparación sin acentos ni mayúsculas). Sin categoría se usa Actuaciones, también para nombres de desplazamiento importados. Una categoría desconocida debe crearse antes; se rechaza la importación completa sin añadir filas. Consulta plantilla-tarifas.csv.

Gestión TQM aporta el ajuste Title=ReglasCobro, JSON version=1 con planes indexados por id de Productos. Se lee ValorLargo si contiene texto, si no Valor. Si no existe o es inválido, spMeta.reglasCobro queda null. Los servicios activos con Mantenimiento=No/false se excluyen. Se emparejan por TipoServicioLookupId y Modalidad, ignorando acentos, mayúsculas y espacios sobrantes. HorasIncluidas y SalidasIncluidas explícitos (incluido cero) prevalecen sobre el plan. PeriodoHoras prevalece sobre el periodo del plan; por defecto Mensual. Un plan, horas positivas o salidas positivas bastan para reconocer contrato, aunque falten columnas opcionales.

Se usan periodos naturales mensuales, trimestrales o anuales correspondientes a la fecha del albarán (la fecha actual en nuevos albaranes). Se suman todas las Horas y se cuentan las Salida verdaderas del mismo ServicioLookupId. Los pendientes locales sustituyen a su remoto cuando ya tienen id de Gestión; al editar se excluye el propio albarán. Entre dispositivos desconectados no se reserva saldo: sincroniza antes de trabajar; dos técnicos sin conexión pueden consumir simultáneamente la misma inclusión.

El editor decide: Sin cargo al marcar garantía/cortesía; en otro caso contrato primero, después bono no cerrado y finalmente Facturable. Solo ofrece contrato/bono si ambos existen y el bono tiene horas; con varios contratos permite elegir uno. Los contratos reparten horas libres incluidas y excedentes facturables; cada desplazamiento cuenta una salida, incluida hasta agotar las del periodo. Los precios especiales del plan (incluido cero) prevalecen sobre la tarifa; null usa la tarifa. El bono cubre mano de obra, mantiene el aviso de renovación y factura la salida con el primer plan bono o la tarifa. Una actuación con unidad distinta de h se cobra como una unidad a su tarifa, salvo bono/cortesía; sus horas siguen consumiendo contrato/bono. Remoto no cuenta salida.

Las líneas automáticas no se editan: se cambian desde Cobro y se recalculan sin modificar las líneas manuales. Estas se añaden desde tarifas o Línea libre. «No cobrar» pone todas las líneas a cero, incluidos materiales; conserva su precio manual previo en precioSinCargo para poder recuperarlo al desmarcar o editar. El aviso en Cobro y antes de Guardar incluye el total de todas las líneas sin IVA y requiere confirmación si es positivo. Las líneas antiguas manuales se conservan al editar; revisa las antiguas líneas de mano de obra para evitar repetirlas junto a la actuación automática.

Se guardan el tipo, contrato/bono, actuación, desplazamiento, reparto e importeFacturable sin IVA. Detalle y PDF muestran el reparto y las líneas. El PDF muestra precios también con contrato o bono cuando la opción Mostrar importes está activada. Los albaranes antiguos se siguen mostrando, firmando y subiendo sin requerir los campos nuevos; al editarlos se recalculan.

La subida utiliza una lista explícita. Actuacion, Salida, HorasFacturables, SalidaFacturable e ImporteFacturable solo se envían si existen las columnas. Nunca se escriben Importe, Desplazamiento ni Facturado. Las notas conservan el prefijo reconocido por Gestión y terminan en PDF: url. Los vínculos de contrato y bono son excluyentes.

La demo incorpora Sistemas Estándar (1 h y 1 salida, 35 €/h y 10 €/salida), Sistemas Básico (0 incluidos, 40 €/h y 12 €/salida) y Bono de horas (10 €/salida). Taller tiene Estándar y bono; Comercio tiene Básico; Oficina usa tarifas. Un simulador previo sin ReglasCobro se completa conservando documentos, compras y datos; sus dos contratos iniciales antiguos se marcan sin mantenimiento para no interferir en estos ejemplos. La demo no altera precios del catálogo existente: ajusta las tarifas o importa la plantilla para probar precios normales.
