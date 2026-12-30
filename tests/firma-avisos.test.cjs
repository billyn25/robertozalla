const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const app=read('app.js'),html=read('index.html'),cloud=read('cloud-sync-ui.js'),sql=read('supabase/migrations/20261230085138_parte_firma_avisos_revisados.sql');
test('unread notifications include confirmed acceptance only, scoped to owner and separately marked',()=>{
 assert.match(sql,/owner_id=u and r.accepted_at is not null/);
 assert.match(sql,/owner_id=u and id=p_id and accepted_at is not null/);
 assert.match(sql,/on conflict\(solicitud_id\) do nothing/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on parte_firma_private.avisos_vistos from public,anon,authenticated/);
 assert.doesNotMatch(sql,/update\s+parte_firma_private\.solicitudes/i);
 assert.doesNotMatch(sql,/r\.(?:pdf|signature|signer|token_hash)\b/i);
 assert.match(sql,/public\.parte_firma_alerts\(\).*security invoker/s);
});
test('private panel only while authorized, avoids optimistic or stale acceptance and download',()=>{
 assert.match(html,/id="firmaAlertsBadge"[^>]+hidden/);assert.match(html,/id="firmaAlertsPanel"[^>]+hidden/);
 assert.match(app,/if\(!firmaAllowed\(\)\)\{resetFirmaAlerts\(\);return;/);
 assert.match(app,/generation!==alertsGeneration\|\|!firmaAllowed\(\)/);
 assert.match(app,/if\(result!==true\)throw Error/);
 assert.match(app,/detail.id!==id\|\|detail.status!=='accepted'/);
 assert.match(app,/F\(\).signedPdf\(detail\)/);
 assert.match(cloud,/'alerts','read_alert'/);
 assert.doesNotMatch(app,/localStorage\.setItem\([^\n]*alerts/i);
});
test('historial compacto: filtros y avisos plegables, único scroll del diálogo',()=>{
 assert.match(html,/<details id="firmaAlertsPanel"/);
 assert.match(html,/<details id="documentFilters"/);
 assert.match(html,/Buscar y filtrar/);
 assert.match(app,/firmaEl\('documentFilters'\).open=desktop;firmaEl\('firmaAlertsPanel'\).open=desktop/);
 assert.match(read('styles.css'),/#documentsModal \.modal__dialog--documents\{overflow-y:auto;overflow-x:hidden/);
 assert.match(read('styles.css'),/#documentsModal \.documents-list\{flex:0 0 auto;overflow:visible/);
});
