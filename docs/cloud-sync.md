# Parte Digital: copia privada en la nube

## Acceso con correo y contraseña
- Acceso privado mediante Supabase Auth y correo confirmado incluido en la lista autorizada del servidor. El primer acceso solicita una contraseña de al menos ocho caracteres; la confirmación se recibe por correo. Recuperación mediante el correo registrado y sesión persistente en cada navegador.
- El inicio de sesión activa automáticamente la copia compartida, sin importar los documentos antiguos del dispositivo. Sus identificadores quedan excluidos de la primera sincronización; los documentos nuevos y empresas se sincronizan con la misma cuenta en ambos dispositivos.
- Las versiones distintas, duplicados y cambios simultáneos se protegen contra sobrescritura. La copia local sigue funcionando incluso sin conexión.
- Los enlaces privados de vinculación anteriores ya no conceden acceso. El SDK oficial y las políticas RLS siguen vigentes; la clave de servicio nunca se expone.
- Configurar Site URL y redirecciones de correo de autenticación en Supabase. El correo real autorizado no se incorpora a este repositorio.
- Al guardar se conserva primero la copia local; la nube se comprueba también al recuperar foco, volver la conexión y consultar el marcador remoto cada minuto.
 
## Integridad, conflictos y límites
- Cada empresa y documento conserva su ID original. La nube guarda el contenido completo (incluidos números, fechas, líneas y firmas), separado por propietario autenticado. No infiere ni cambia fechas.
- Una misma empresa y número puede pertenecer a un solo ID en la nube; los duplicados históricos se mantienen localmente y se señalan para revisar. Un registro distinto jamás se sustituye en silencio por coincidencia de número.
- La revisión optimista detecta modificaciones simultáneas. Se conservan versión local y nube; si se decide adoptar una versión nube, primero se ofrece un respaldo local y confirmación explícita. Una hoja recuperada/abierta no se cambia bajo el usuario. Las retiradas explícitas se registran como tombstones y reservan el número; otras copias locales no desaparecen automáticamente.
- Cada perfil de navegador es un único espacio local vinculado al espacio privado. Desvincular no borra los presupuestos locales; utilizar perfiles separados para distintos usuarios y proteger el dispositivo. Una edición concurrente desde dos pestañas del mismo perfil puede exigir recarga; la nube no cambia el modelo histórico de almacenamiento local de la aplicación.
- Las copias locales pueden incluir datos de clientes. El archivo JSON se descarga al dispositivo; no enviarlo fuera de un canal autorizado. El respaldo no se sube automáticamente ni cambia documentos existentes. Esta versión no incluye aún interfaz de restauración masiva de respaldos JSON.
- La sincronización es deliberadamente conservadora. Si hay conflicto de compañía, primero se revisa el perfil antes de sincronizar sus documentos. Si dos dispositivos crean simultáneamente el mismo número, se informa del conflicto y el usuario decide qué número distinto asignar; no se renumera automáticamente.
- Para desactivar sin borrar datos, poner `enabled: false` en cloud-sync-config.js, mantener todos los datos locales, tabla y cuenta. No ejecutar DROP ni eliminar usuarios/registros como rollback. Revertir el frontend al último commit verificado si fuese necesario.

## Pruebas
`node --test tests/document-identity.test.cjs tests/cloud-sync.test.cjs tests/cloud-ui.test.cjs`

Usan empresas/usuarios y documentos ficticios. Cubren importación idempotente, datos/fechas exactos, dos dispositivos, aislamiento entre cuentas, colisión de numeración, edición simultánea, versiones de empresa, duplicados históricos, desconexión, borrado explícito y error tras escritura sin acuse. No usar documentos reales en pruebas. Pruebas adicionales de invitaciones de un solo uso y de dos sesiones reales con documentos sintéticos; nunca emplear datos reales. Validar el enlace de activación en producción antes de solicitar la incorporación del usuario.
