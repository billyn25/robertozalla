/* Parte Digital cloud reconciliation. Pure logic; no provider or local storage implicit access. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ParteCloudCore = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const emptyMetadata = () => ({ version: 1, ownerId: null, baselines: {}, deletions: {} });
  const keyOf = (kind, id) => kind + ':' + id;
  const clone = value => JSON.parse(JSON.stringify(value));
  function canonical(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    return '{' + Object.keys(value).sort().filter(k => value[k] !== undefined)
      .map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  }
  async function digest(value) {
    const bytes = new TextEncoder().encode(canonical(value));
    const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const numberOf = record => String(record?.fields?.documentNumber ?? '').trim() || null;
  const companyOf = (kind, record) => kind === 'company' ? record.id : record.companyId;
  function validateEnrollment(email,password,confirmation) {
    return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      && typeof password === 'string' && password.length >= 8 && password === confirmation;
  }
  function valid(kind, record) {
    return !!record && typeof record === 'object' && typeof record.id === 'string'
      && record.id.length > 0 && record.id.length <= 200
      && ((kind === 'company' && typeof record.name === 'string' && record.name.trim()) || (kind === 'document' && typeof record.companyId === 'string'
        && record.companyId.length > 0 && record.companyId.length <= 200 && record.fields
        && typeof record.fields === 'object' && !Array.isArray(record.fields)));
  }
  function normalizeMetadata(value) {
    if (value == null) return emptyMetadata();
    if (value.version !== 1 || !value.baselines || !value.deletions || typeof value.baselines !== 'object' ||
        typeof value.deletions !== 'object') throw Error('PARTE_INVALID_METADATA');
    return clone(value);
  }
  function bind(input, ownerId, persist, excludedDocumentIds = []) {
    const meta = normalizeMetadata(input);
    if (!ownerId || (meta.ownerId && meta.ownerId !== ownerId)) throw Error('PARTE_OWNER_MISMATCH');
    if (!meta.ownerId) meta.excludedDocumentIds = [...new Set(excludedDocumentIds)];
    meta.ownerId = ownerId;
    if (!persist(clone(meta))) throw Error('PARTE_LOCAL_STORAGE_REQUIRED');
    return meta;
  }
  // Explicitly enroll only one legacy saved record. Login and normal sync never
  // remove historical exclusions. The caller must have verified the active owner.
  function enrollEditedDocument(input, ownerId, record, persist) {
    const meta = normalizeMetadata(input);
    if (!ownerId || meta.ownerId !== ownerId || !valid('document', record)) return false;
    const id = record.id, key = keyOf('document', id);
    if (!meta.excludedDocumentIds?.includes(id) || meta.baselines[key] || meta.deletions[key]) return false;
    meta.excludedDocumentIds = meta.excludedDocumentIds.filter(excluded => excluded !== id);
    return persist(clone(meta));
  }
  function rememberDeletion(input, kind, record, persist) {
    const meta = normalizeMetadata(input);
    if (!meta.ownerId) return true; // local mode remains unchanged
    const key = keyOf(kind, record.id);
    const base = meta.baselines[key];
    if (kind === 'document' && meta.excludedDocumentIds?.includes(record.id) && !base) return true;
    // No optimistic deletion based on number or payload similarity; retain exact baseline.
    meta.deletions[key] = { expectedRevision: base?.revision ?? 0, companyId: companyOf(kind, record) };
    return persist(clone(meta));
  }

  async function synchronize({ ownerId, metadata, local, remote, persist, hash = digest }) {
    const meta = normalizeMetadata(metadata);
    if (!ownerId || meta.ownerId !== ownerId) throw Error('PARTE_OWNER_MISMATCH');
    await remote.assertOwner(ownerId); // verified auth user before any read/write
    const all = await remote.list(ownerId);
    const rows = new Map();
    for (const row of all) {
      if (row.owner_id !== ownerId || !['company','document'].includes(row.kind)
          || !valid(row.kind, row.payload) || row.payload.id !== row.entity_id
          || row.company_id !== companyOf(row.kind, row.payload)
          || (row.kind === 'document' && numberOf(row.payload) !== (row.document_number ?? null))
          || !Number.isSafeInteger(Number(row.revision)) || Number(row.revision) < 1) throw Error('PARTE_INVALID_REMOTE');
      const key = keyOf(row.kind, row.entity_id);
      if (rows.has(key)) throw Error('PARTE_INVALID_REMOTE');
      rows.set(key, row);
    }
    const conflicts = [], blockedCompanies = new Set();
    let pushed = 0, pulled = 0, deleted = 0;
    const report = (kind, id, companyId, reason) => {
      conflicts.push({ kind, id, companyId, reason });
      if (kind === 'company') blockedCompanies.add(id);
    };
    const acknowledge = async (kind, row) => {
      if (row.owner_id !== ownerId || row.kind !== kind || row.entity_id !== row.payload?.id) throw Error('PARTE_INVALID_REMOTE');
      const key = keyOf(kind, row.entity_id);
      const nextBase = { revision: Number(row.revision), hash: await hash(row.payload), deleted: !!row.deleted_at };
      if (!meta.deletions[key] && canonical(meta.baselines[key]) === canonical(nextBase)) return;
      meta.baselines[key] = nextBase;
      delete meta.deletions[key];
      // The data already exists locally or in the cloud. Failure to persist means do not guess next time.
      if (!persist(clone(meta))) throw Error('PARTE_LOCAL_STORAGE_REQUIRED');
    };
    const put = async (kind, payload, rev, remove) => {
      await remote.assertOwner(ownerId);
      const result = await remote.put(ownerId, kind, payload, rev, remove);
      await acknowledge(kind, result);
      rows.set(keyOf(kind, payload.id), result);
    };
    const duplicates = new Set(), duplicateIds = new Set();
    for (const kind of ['company','document']) {
      const seen = new Set();
      for (const record of local.list(kind)) {
        if (seen.has(record.id)) duplicateIds.add(keyOf(kind, record.id));
        seen.add(record.id);
      }
    }
    const localDocs = local.list('document');
    const numKeys = new Map();
    for (const doc of localDocs) {
      const n = numberOf(doc);
      if (!valid('document', doc) || !n) continue;
      const k = canonical([doc.companyId, n]);
      const previous = numKeys.get(k);
      if (previous) { duplicates.add(previous); duplicates.add(doc.id); }
      else numKeys.set(k, doc.id);
    }

    async function reconcile(kind, id, deletionsOnly = false) {
      const key = keyOf(kind, id);
      const record = local.get(kind, id);
      const row = rows.get(key);
      const base = meta.baselines[key], pendingDelete = meta.deletions[key];
      if (kind === 'document' && meta.excludedDocumentIds?.includes(id) && !base && !row) return;
      const companyId = record ? companyOf(kind, record) : row?.company_id || pendingDelete?.companyId;
      if (deletionsOnly !== (kind === 'company' && !record && !!pendingDelete)) return;
      // A saved cloud document with its own issuer snapshot can be copied without
      // deciding which mutable company profile wins. Writes and existing edits stay blocked.
      const companyBlocked = kind === 'document' && blockedCompanies.has(companyId);
      const snapshot = row?.payload?.issuerSnapshot;
      const safeIndependentPull = !record && !base && !pendingDelete && row && !row.deleted_at &&
        local.get('company', companyId) && snapshot && typeof snapshot === 'object' &&
        snapshot.id === companyId && typeof snapshot.name === 'string' && snapshot.name.trim();
      const sameIndependent = record && row && !row.deleted_at && canonical(record) === canonical(row.payload);
      if (companyBlocked && !safeIndependentPull && !sameIndependent) return report(kind, id, companyId, 'COMPANY_CONFLICT');
      if (duplicateIds.has(key)) return report(kind, id, companyId, 'LOCAL_ID_COLLISION');
      if (record && !valid(kind, record)) return report(kind, id, companyId, 'INVALID_LOCAL');
      if (kind === 'document' && duplicates.has(id)) return report(kind, id, companyId, 'LOCAL_NUMBER_COLLISION');
      if (kind === 'document' && record && !local.get('company', companyId)) return report(kind, id, companyId, 'COMPANY_REQUIRED');
      // A deleted company must not cause implicit document relocation or resurrection.
      try {
        if (!record) {
          if (pendingDelete) {
            if (!row && pendingDelete.expectedRevision === 0) {
              delete meta.deletions[key];
              if (!persist(clone(meta))) throw Error('PARTE_LOCAL_STORAGE_REQUIRED');
            } else if (row?.deleted_at) {
              await acknowledge(kind, row);
            } else if (row && pendingDelete.expectedRevision > 0
                && Number(row.revision) === pendingDelete.expectedRevision) {
              await put(kind, row.payload, pendingDelete.expectedRevision, true); deleted++;
            } else return report(kind, id, companyId, 'DELETE_CONFLICT');
            return;
          }
          if (!row) {
            if (base && !base.deleted) report(kind, id, companyId, 'MISSING_RECORD');
            return;
          }
          if (row.deleted_at) { await acknowledge(kind, row); return; }
          if (base && !base.deleted) return report(kind, id, companyId, 'LOCAL_MISSING');
          // Pull a record on a new device only if no local record with its number already exists.
          if (kind === 'document' && numberOf(row.payload) && local.list('document').some(d =>
              d.companyId === companyId && numberOf(d) === numberOf(row.payload) && d.id !== id))
            return report(kind, id, companyId, 'NUMBER_CONFLICT');
          if (kind === 'document' && !local.get('company', companyId)) return report(kind, id, companyId, 'COMPANY_REQUIRED');
          await remote.assertOwner(ownerId);
          if (!local.replace(kind, id, null, clone(row.payload))) return report(kind, id, companyId, 'LOCAL_CHANGED_OR_OPEN');
          await acknowledge(kind, row); pulled++; return;
        }
        // A local record that still exists invalidates a pending deletion (e.g. interrupted local save).
        if (pendingDelete) {
          delete meta.deletions[key];
          if (!persist(clone(meta))) throw Error('PARTE_LOCAL_STORAGE_REQUIRED');
        }
        const localHash = await hash(record);
        if (!row) {
          if (base) return report(kind, id, companyId, 'REMOTE_MISSING');
          await put(kind, record, 0, false); pushed++; return;
        }
        if (row.deleted_at) return report(kind, id, companyId, 'REMOTE_DELETED');
        const remoteHash = await hash(row.payload);
        if (remoteHash === localHash) { await acknowledge(kind, row); return; }
        if (!base && kind === 'company' && local.isPristineCompany?.(id,record) === true) {
          // An untouched built-in placeholder on a fresh browser is not a local custom profile.
          // The local adapter checks the actual factory values and no saved local documents.
          await remote.assertOwner(ownerId);
          if (!local.replace(kind, id, canonical(record), clone(row.payload))) return report(kind,id,companyId,'LOCAL_CHANGED_OR_OPEN');
          await acknowledge(kind,row);pulled++;return;
        }
        if (!base || base.deleted) return report(kind, id, companyId, 'INITIAL_CONFLICT');
        const localChanged = base.hash !== localHash;
        const remoteChanged = base.hash !== remoteHash;
        if (localChanged && remoteChanged) return report(kind, id, companyId, 'VERSION_CONFLICT');
        if (localChanged) {
          await put(kind, record, Number(row.revision), false); pushed++; return;
        }
        if (remoteChanged) {
          if (kind === 'document' && numberOf(row.payload) && local.list('document').some(d =>
            d.companyId === companyId && numberOf(d) === numberOf(row.payload) && d.id !== id))
            return report(kind, id, companyId, 'NUMBER_CONFLICT');
          await remote.assertOwner(ownerId);
          if (!local.replace(kind, id, canonical(record), clone(row.payload))) return report(kind, id, companyId, 'LOCAL_CHANGED_OR_OPEN');
          await acknowledge(kind, row); pulled++;
        }
      } catch (error) {
        if (String(error?.message || '').match(/^PARTE_(?:NUMBER|VERSION|DELETED|COMPANY_REQUIRED|COMPANY_IN_USE|IDENTITY)_?CONFLICT$|^PARTE_COMPANY_(?:REQUIRED|IN_USE)$/)) {
          report(kind, id, companyId, String(error.message).replace(/^PARTE_/, '')); return;
        }
        throw error; // temporary network/auth errors leave all local records intact
      }
    }
    const keys = kind => [...new Set([
      ...local.list(kind).map(v => v.id),
      ...all.filter(r => r.kind === kind).map(r => r.entity_id),
      ...Object.keys(meta.baselines).filter(k => k.startsWith(kind + ':')).map(k => k.slice(kind.length + 1)),
      ...Object.keys(meta.deletions).filter(k => k.startsWith(kind + ':')).map(k => k.slice(kind.length + 1))
    ])].sort();
    const companyKeys = keys('company');
    for (const id of companyKeys) await reconcile('company', id);
    for (const id of keys('document')) await reconcile('document', id);
    // Delete parent after its explicit document deletions.
    for (const id of companyKeys) if (meta.deletions[keyOf('company', id)]) await reconcile('company', id, true);
    if (local.reserveNumbers) local.reserveNumbers([...rows.values()].filter(r => r.kind === 'document'));
    return { pushed, pulled, deleted, conflicts, metadata: clone(meta) };
  }

  // Acknowledged or imported cloud records are cached copies, not anonymous
  // local documents. Unknown/private metadata fails closed in the UI.
  function documentVisible(input, record, viewerId, imported = false) {
    try {
      const meta = normalizeMetadata(input);
      const managed = imported || !!meta.baselines[keyOf('document', record?.id)];
      return !managed || !!viewerId && meta.ownerId === viewerId;
    } catch (_) { return false; }
  }

  // A cloud icon means the exact local payload was acknowledged by the cloud.
  // Older excluded documents remain local even after the user signs in.
  async function documentSyncStatus(input, record, hash = digest) {
    try {
      const meta = normalizeMetadata(input);
      if (!meta.ownerId || !valid('document', record)) return 'local';
      const baseline = meta.baselines[keyOf('document', record.id)];
      if (!baseline && meta.excludedDocumentIds?.includes(record.id)) return 'local';
      if (baseline && !baseline.deleted && baseline.hash === await hash(record)) return 'synced';
      return 'pending';
    } catch (_) { return 'local'; }
  }

  return { emptyMetadata, normalizeMetadata, bind, enrollEditedDocument, rememberDeletion, synchronize, canonical, numberOf, validateEnrollment, documentVisible, documentSyncStatus };
});
