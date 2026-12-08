# Parte Digital: copia privada en la nube

## Activación (solo tras verificar el proyecto)
- Aplicar, en orden, los dos scripts SQL de `supabase/migrations/`. No contienen datos personales. El primero es aditivo y el segundo mueve la lógica de escritura a un esquema no expuesto y deja un envoltorio público SECURITY INVOKER.
- Verificar el propietario, RLS para lecturas, ausencia de escrituras directas, RPC con control de versión y números únicos, denegación de anónimos. No utilizar claves de servicio en el navegador.
- Crear/invitar la cuenta autorizada desde Supabase Authentication. La aplicación no registra visitantes: el enlace de acceso usa `shouldCreateUser: false`. Configurar Site URL y URL de redirección permitida, incluyendo `https://plantillazalla.netlify.app/?nube=1`. Mantener registro público desactivado cuando no sea necesario; no configurar contraseñas privilegiadas en el código.
- El SDK oficial de Supabase 2.120.0 se carga de forma diferida con versión exacta e integridad SRI. La configuración pública contiene únicamente URL del proyecto y publishable key. El botón Nube aparece solo si la configuración es válida y el almacenamiento local está disponible.
- El usuario debe iniciar sesión por correo/contraseña o enlace a una cuenta previamente autorizada. Por cada navegador, descargar el respaldo JSON, guardarlo y confirmar explícitamente antes de vincular la cuenta e importar. Una cuenta distinta no accede a las copias locales de nube ni las envía.
- El proceso no sincroniza hojas no guardadas. Al pulsar Guardar, se guarda primero en localStorage, como antes. Los cambios duraderos se reconcilian al volver la conexión, al volver a la ventana o al pulsar Sincronizar ahora.

## Integridad, conflictos y límites
- Cada empresa y documento conserva su ID original. La nube guarda el contenido completo (incluidos números, fechas, líneas y firmas), separado por propietario autenticado. No infiere ni cambia fechas.
- Una misma empresa y número puede pertenecer a un solo ID en la nube; los duplicados históricos se mantienen localmente y se señalan para revisar. Un registro distinto jamás se sustituye en silencio por coincidencia de número.
- La revisión optimista detecta modificaciones simultáneas. Se conservan versión local y nube; si se decide adoptar una versión nube, primero se ofrece un respaldo local y confirmación explícita. Una hoja recuperada/abierta no se cambia bajo el usuario. Las retiradas explícitas se registran como tombstones y reservan el número; otras copias locales no desaparecen automáticamente.
- Cada perfil de navegador es un único espacio local vinculado a una cuenta. Cerrar sesión no borra los presupuestos locales; utilizar perfiles separados para distintos usuarios y proteger el dispositivo. Una edición concurrente desde dos pestañas del mismo perfil puede exigir recarga; la nube no cambia el modelo histórico de almacenamiento local de la aplicación.
- Las copias locales pueden incluir datos de clientes. El archivo JSON se descarga al dispositivo; no enviarlo fuera de un canal autorizado. El respaldo no se sube automáticamente ni cambia documentos existentes. Esta versión no incluye aún interfaz de restauración masiva de respaldos JSON.
- La sincronización es deliberadamente conservadora. Si hay conflicto de compañía, primero se revisa el perfil antes de sincronizar sus documentos. Si dos dispositivos crean simultáneamente el mismo número, se informa del conflicto y el usuario decide qué número distinto asignar; no se renumera automáticamente.
- Para desactivar sin borrar datos, poner `enabled: false` en cloud-sync-config.js, mantener todos los datos locales, tabla y cuenta. No ejecutar DROP ni eliminar usuarios/registros como rollback. Revertir el frontend al último commit verificado si fuese necesario.

## Pruebas
`node --test tests/document-identity.test.cjs tests/cloud-sync.test.cjs`

Usan empresas/usuarios y documentos ficticios. Cubren importación idempotente, datos/fechas exactos, dos dispositivos, aislamiento entre cuentas, colisión de numeración, edición simultánea, versiones de empresa, duplicados históricos, desconexión, borrado explícito y error tras escritura sin acuse. No usar documentos reales en pruebas. Validar la inscripción de un usuario real y flujo móvil/desktop en un perfil aislado antes de solicitar una primera importación.
