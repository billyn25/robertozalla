(() => {
  'use strict';

  const STORAGE = {
    companies: 'parte-digital.companies.v2',
    activeCompany: 'parte-digital.active-company.v1',
    documents: 'parte-digital.documents.v1',
    draft: 'parte-digital.draft.v1',
    counters: 'parte-digital.counters.v1'
  };

  const PDF_RETURN_RECOVERY = 'parte-digital.pdf-return-recovery.v1';
  const PRIVATE_CLOUD_DRAFTS = 'parte-digital.private-cloud-drafts.v1';
  const CLOUD_CACHED_IDS = 'parte-digital.cloud-cached-ids.v1';
  const CLOUD_METADATA = 'parte-digital.cloud-sync.v1';
  const pdfModal = document.getElementById('pdfModal');
  const pdfLink = document.getElementById('pdfOpenLink');
  const pdfShare = document.getElementById('pdfShare');
  const pdfDownload = document.getElementById('pdfDownload');
  let pdfFile = null;
  let pdfUrl = '';
  let pdfSourceId = null;
  let historyPdfInProgress = false;
  let recoverPdfDraft = false;
  let cloudSync = { notifyChange() {}, canViewDocument() { return null; }, enrollEditedDocument() { return false; }, beforeDelete() { return true; }, documentStatus() { return Promise.resolve('local'); } };
  function notifyCloudChange() { cloudSync.notifyChange(); }
  function canDeleteInCloud(kind, record) {
    if (cloudSync.beforeDelete(kind, record)) return true;
    showToast('Espera a que termine la sincronización o revisa el almacenamiento antes de eliminar.', 'error');
    return false;
  }

  const MIN_INITIAL_LINES = 8;
  const memoryStorage = new Map();
  const moneyFormatter = new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const unitPriceFormatter = new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2, maximumFractionDigits: 6
  });
  const currencyFormatter = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const ANTENNA_DEFAULT_SLOGAN = 'Instalación, reparación y mantenimiento de Antenas TV · Satélite · Porteros automáticos · Videoporteros';

  const defaultCompanies = [
    {
      id: 'company-antena-city',
      name: 'ANTENA CITY',
      phone: '641 58 93 94 (24h)',
      email: 'antenascity@gmail.com',
      slogan: ANTENNA_DEFAULT_SLOGAN,
      owner: '',
      taxId: '', iban: '', address: '', legalLine: '', terms: '', logo: ''
    },
    {
      id: 'company-antenas-rapid',
      name: 'ANTENAS RAPID',
      phone: '641 58 93 94 (24h)',
      email: '',
      slogan: ANTENNA_DEFAULT_SLOGAN,
      owner: '',
      taxId: '', iban: '', address: '', legalLine: '', terms: '', logo: ''
    },
    {
      id: 'company-antenas-abaso',
      name: 'ANTENAS ABASO',
      phone: '670 042 626 (24h)',
      email: 'antenasabaso@gmail.com',
      slogan: ANTENNA_DEFAULT_SLOGAN,
      owner: '',
      taxId: '', iban: '', address: '', legalLine: '', terms: '', logo: ''
    },
    {
      id: 'company-abaso-electronica',
      name: 'ABASO ELECTRÓNICA',
      phone: '946 670 819',
      email: '',
      slogan: 'Tienda y taller de electrónica · Reparación de televisores y radios · Instalación de TV y resintonización de canales',
      owner: '',
      taxId: '', iban: '', address: '', legalLine: '', terms: '', logo: ''
    },
    {
      id: 'company-antenas-zalla',
      name: 'ANTENAS ZALLA',
      phone: '670 042 626 (24h)',
      email: 'antenaszalla@gmail.com',
      slogan: ANTENNA_DEFAULT_SLOGAN,
      owner: '',
      taxId: '', iban: '', address: '', legalLine: '', terms: '', logo: ''
    },
    {
      id: 'company-rfg-servicios',
      name: 'R.F.G. SERVICIOS INTEGRALES EN VIVIENDA',
      phone: '641 58 93 94',
      email: '',
      slogan: 'Reformas integrales · Tejados y canalones · Pintura · Albañilería · Fontanería · Electricidad · Climatización · Carpintería',
      owner: '',
      taxId: '', iban: '', address: '', legalLine: '', terms: '', logo: ''
    }
  ];

  const STANDARD_WORK_TYPES = [
    ['workAntennaIndividual', 'Antena individual'],
    ['workAntennaCollective', 'Antena colectiva'],
    ['workSatelliteIndividual', 'Satélite individual'],
    ['workSatelliteCollective', 'Satélite colectiva'],
    ['workIntercom', 'Portero automático'],
    ['workVideoIntercom', 'Videoportero']
  ];

  const ANTENNA_EXTRA_WORK_TYPES = [
    ['workCableExterior', 'Cableado exterior'],
    ['workCableInterior', 'Cableado interior'],
    ['workTvOutlets', 'Tomas TV'],
    ['workAmplification', 'Amplificación']
  ];

  const ANTENNA_WORK_TYPES = [
    ...STANDARD_WORK_TYPES,
    ...ANTENNA_EXTRA_WORK_TYPES
  ];

  const ANTENNA_COMPANY_IDS = new Set([
    'company-antena-city',
    'company-antenas-rapid',
    'company-antenas-abaso',
    'company-antenas-zalla'
  ]);

  const RFG_RENOVATION_WORK_TYPES = [
    ['workRoofingAndGutters', 'Tejados y canalones'],
    ['workPainting', 'Pintura'],
    ['workMasonry', 'Albañilería'],
    ['workPlumbing', 'Fontanería'],
    ['workElectrical', 'Electricidad'],
    ['workClimateControl', 'Climatización'],
    ['workCarpentry', 'Carpintería'],
    ['workRenovation', 'Reformas integrales']
  ];

  const RFG_WORK_TYPES = [
    ...RFG_RENOVATION_WORK_TYPES,
    ['workAntennaIndividual', 'Limpieza de canalones'],
    ['workAntennaCollective', 'Reparación de tejados'],
    ['workSatelliteIndividual', 'Mantenimiento de tejados'],
    ['workSatelliteCollective', 'Impermeabilización'],
    ['workIntercom', 'Revisión de goteras'],
    ['workVideoIntercom', 'Otros trabajos']
  ];

  const ELECTRONICS_WORK_TYPES = [
    ['workTvRepair', 'Reparación de TV'],
    ['workRadioRepair', 'Reparación de radios'],
    ['workTvSetup', 'Instalación de TV'],
    ['workChannelTuning', 'Resintonización de canales'],
    ['workDeviceDiagnosis', 'Diagnóstico de averías'],
    ['workAccessorySale', 'Venta de accesorios']
  ];

  const ALL_WORK_TYPES = [...ANTENNA_WORK_TYPES, ...RFG_RENOVATION_WORK_TYPES, ...ELECTRONICS_WORK_TYPES];

  const BUILT_IN_COMPANY_IDS = new Set(defaultCompanies.map(company => company.id));

  const els = {
    documentForm: document.getElementById('documentForm'),
    sheet: document.getElementById('documentSheet'),
    companySelect: document.getElementById('companySelect'),
    manageCompaniesBtn: document.getElementById('manageCompaniesBtn'),
    newDocumentBtn: document.getElementById('newDocumentBtn'),
    documentsBtn: document.getElementById('documentsBtn'),
    saveDocumentBtn: document.getElementById('saveDocumentBtn'),
    pdfBtn: document.getElementById('pdfBtn'),
    draftStatus: document.getElementById('draftStatus'),
    companyName: document.getElementById('companyName'),
    companySlogan: document.getElementById('companySlogan'),
    companyContact: document.getElementById('companyContact'),
    companyOwner: document.getElementById('companyOwner'),
    companyLegal: document.getElementById('companyLegal'),
    companyTerms: document.getElementById('companyTerms'),
    companyLogo: document.getElementById('companyLogo'),
    companyLogoPlaceholder: document.getElementById('companyLogoPlaceholder'),
    companyActivityIcon: document.getElementById('companyActivityIcon'),
    itemsBody: document.getElementById('itemsBody'),
    addLineBtn: document.getElementById('addLineBtn'),
    subtotalAmount: document.getElementById('subtotalAmount'),
    vatPercent: document.getElementById('vatPercent'),
    vatAmount: document.getElementById('vatAmount'),
    grandTotalAmount: document.getElementById('grandTotalAmount'),
    subtotalMode: document.getElementById('subtotalMode'),
    grandTotalMode: document.getElementById('grandTotalMode'),
    resetSubtotalBtn: document.getElementById('resetSubtotalBtn'),
    resetGrandTotalBtn: document.getElementById('resetGrandTotalBtn'),
    companyModal: document.getElementById('companyModal'),
    companyList: document.getElementById('companyList'),
    companyForm: document.getElementById('companyForm'),
    newCompanyBtn: document.getElementById('newCompanyBtn'),
    deleteCompanyBtn: document.getElementById('deleteCompanyBtn'),
    duplicateCompanyBtn: document.getElementById('duplicateCompanyBtn'),
    companyLogoInput: document.getElementById('companyLogoInput'),
    removeLogoBtn: document.getElementById('removeLogoBtn'),
    logoPreview: document.getElementById('logoPreview'),
    documentsModal: document.getElementById('documentsModal'),
    documentSearch: document.getElementById('documentSearch'),
    documentsList: document.getElementById('documentsList'),
    documentsCount: document.getElementById('documentsCount'),
    documentsFolderNav: document.getElementById('documentsFolderNav'),
    documentsFolderName: document.getElementById('documentsFolderName'),
    documentsFolderBack: document.getElementById('documentsFolderBack'),
    toastRegion: document.getElementById('toastRegion')
  };

  const state = {
    companies: loadJSON(STORAGE.companies, defaultCompanies).map(normalizeCompany),
    activeCompanyId: '',
    documents: loadJSON(STORAGE.documents, []),
    counters: loadJSON(STORAGE.counters, {}),
    currentDocumentId: null,
    automaticNumber: null,
    documentFolderId: null, documentListAll: false,
    privateCloudDrafts: loadJSON(PRIVATE_CLOUD_DRAFTS, []),
    subtotalMode: 'combined',
    grandTotalMode: 'auto',
    editingCompanyId: null,
    logoDraft: '',
    draftTimer: null,
    dirty: false,
    savedEditBaseline: null,
    signatureEdited: false,
    signatures: {},
    outputTextareaHeights: null,
    exportingPdf: false
  };

  if (!state.companies.length) state.companies = defaultCompanies.map(normalizeCompany);
  ensureBuiltInCompanies();
  // Guarda las migraciones de datos de fábrica para que no reaparezcan al recargar.
  saveJSON(STORAGE.companies, state.companies);
  state.activeCompanyId = getStorageItem(STORAGE.activeCompany) || state.companies[0].id;
  if (!state.companies.some(company => company.id === state.activeCompanyId)) {
    state.activeCompanyId = state.companies[0].id;
  }

  class SignaturePad {
    constructor(canvas, onChange) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: true });
      this.onChange = onChange;
      this.drawing = false;
      this.empty = true;
      this.lastPoint = null;
      this.activePointerId = null;
      this.enabled = false;
      this.configure();
      this.bind();
    }

    configure() {
      this.ctx.lineCap = 'round';
      this.ctx.lineJoin = 'round';
      this.ctx.strokeStyle = '#18221c';
      this.ctx.fillStyle = '#18221c';
      this.ctx.lineWidth = 3;
    }

    bind() {
      // Pointer Events funcionan bien en escritorio/Android. En iOS Safari
      // usamos touch explícito: evita el fallo en el que sólo quedaban puntos.
      if (window.PointerEvent && !(/iP(ad|hone|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))) {
        this.canvas.addEventListener('pointerdown', e => this.pointerStart(e));
        this.canvas.addEventListener('pointermove', e => this.pointerMove(e));
        this.canvas.addEventListener('pointerup', e => this.pointerEnd(e));
        this.canvas.addEventListener('pointercancel', e => this.pointerEnd(e));
      } else {
        this.canvas.addEventListener('touchstart', e => this.touchStart(e), { passive: false });
        this.canvas.addEventListener('touchmove', e => this.touchMove(e), { passive: false });
        this.canvas.addEventListener('touchend', e => this.touchEnd(e), { passive: false });
        this.canvas.addEventListener('touchcancel', e => this.touchEnd(e), { passive: false });
        this.canvas.addEventListener('mousedown', e => this.mouseStart(e));
        window.addEventListener('mousemove', e => this.mouseMove(e));
        window.addEventListener('mouseup', e => this.mouseEnd(e));
      }
    }

    pointFromClient(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = this.canvas.width / Math.max(rect.width, 1);
      const sy = this.canvas.height / Math.max(rect.height, 1);
      return { x: (clientX - rect.left) * sx, y: (clientY - rect.top) * sy };
    }

    beginAt(point) {
      this.loadGeneration=(this.loadGeneration||0)+1;
      this.drawing = true;
      this.lastPoint = point;
      this.ctx.beginPath();
      this.ctx.moveTo(point.x, point.y);
      this.empty = false;
    }

    drawTo(point) {
      if (!this.drawing || !this.lastPoint) return;
      this.ctx.lineTo(point.x, point.y);
      this.ctx.stroke();
      this.ctx.beginPath();
      this.ctx.moveTo(point.x, point.y);
      this.lastPoint = point;
      this.empty = false;
    }

    finish() {
      if (!this.drawing) return;
      this.drawing = false;
      this.lastPoint = null;
      this.activePointerId = null;
      this.onChange?.();
    }

    pointerStart(event) {
      if (!this.enabled) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      this.activePointerId = event.pointerId;
      try { this.canvas.setPointerCapture(event.pointerId); } catch (_) {}
      this.beginAt(this.pointFromClient(event.clientX, event.clientY));
    }

    pointerMove(event) {
      if (!this.drawing || (this.activePointerId !== null && event.pointerId !== this.activePointerId)) return;
      event.preventDefault();
      const events = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [event];
      for (const e of events) this.drawTo(this.pointFromClient(e.clientX, e.clientY));
    }

    pointerEnd(event) {
      if (this.activePointerId !== null && event.pointerId !== this.activePointerId) return;
      event.preventDefault();
      this.finish();
    }

    touchStart(event) {
      if (!this.enabled) return;
      if (!event.touches.length) return;
      event.preventDefault();
      const t = event.touches[0];
      this.beginAt(this.pointFromClient(t.clientX, t.clientY));
    }

    touchMove(event) {
      if (!this.drawing || !event.touches.length) return;
      event.preventDefault();
      const t = event.touches[0];
      this.drawTo(this.pointFromClient(t.clientX, t.clientY));
    }

    touchEnd(event) {
      if (this.drawing) event.preventDefault();
      this.finish();
    }

    mouseStart(event) {
      if (!this.enabled) return;
      if (event.button !== 0) return;
      event.preventDefault();
      this.beginAt(this.pointFromClient(event.clientX, event.clientY));
    }
    mouseMove(event) { if (this.drawing) this.drawTo(this.pointFromClient(event.clientX, event.clientY)); }
    mouseEnd(event) { if (this.drawing) { event.preventDefault(); this.finish(); } }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      this.canvas.classList.toggle('is-signing', this.enabled);
      this.canvas.setAttribute('aria-disabled', this.enabled ? 'false' : 'true');
      if (!this.enabled) this.finish();
    }

    clear(notify = true) {
      this.loadGeneration=(this.loadGeneration||0)+1;
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.configure();
      this.empty = true;
      if (notify) this.onChange?.();
    }

    toDataURL() { return this.empty ? '' : this.canvas.toDataURL('image/png'); }

    load(dataUrl) {
      this.clear(false);
      if (!dataUrl) return;
      const generation=this.loadGeneration;
      const image = new Image();
      image.onload = () => {
        if(generation!==this.loadGeneration)return;
        this.ctx.drawImage(image, 0, 0, this.canvas.width, this.canvas.height);
        this.empty = false;
      };
      image.src = dataUrl;
    }
  }


  function forceTopOnEntry() {
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (_) {}
    const goTop = () => {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    };
    goTop();
    requestAnimationFrame(() => { goTop(); requestAnimationFrame(goTop); });
    setTimeout(goTop, 40);
    setTimeout(goTop, 180);
    setTimeout(goTop, 500);
  }



  function savePdfReturnRecovery() {
    const payload = JSON.stringify({
      currentDocumentId: state.currentDocumentId,
      dirty: state.dirty,
      data: serializeDocument()
    });
    setStorageItem(PDF_RETURN_RECOVERY, payload);
    try { sessionStorage.setItem(PDF_RETURN_RECOVERY, payload); } catch (_) {}
  }

  function clearPdfReturnRecovery() {
    try { sessionStorage.removeItem(PDF_RETURN_RECOVERY); } catch (_) {}
    try { localStorage.removeItem(PDF_RETURN_RECOVERY); } catch (_) {}
    memoryStorage.delete(PDF_RETURN_RECOVERY);
  }

  function consumePdfReturnRecovery() {
    let sessionPayload;
    try { sessionPayload = sessionStorage.getItem(PDF_RETURN_RECOVERY); } catch (_) {}
    const localPayload = getStorageItem(PDF_RETURN_RECOVERY);
    try {
      const payload = JSON.parse(sessionPayload || localPayload || 'null');
      if (payload?.data?.fields && Array.isArray(payload.data.items)) return payload;
    } catch (_) {
      return null;
    } finally {
      if (!sessionPayload || sessionPayload === localPayload) clearPdfReturnRecovery();
      else {
        try { sessionStorage.removeItem(PDF_RETURN_RECOVERY); } catch (_) {}
      }
    }
    return null;
  }

  window.addEventListener('pagehide', () => {
    if (recoverPdfDraft) savePdfReturnRecovery();
  });

  function cloudCacheIds() {
    const ids = JSON.parse(localStorage.getItem(CLOUD_CACHED_IDS) || '[]');
    if (!Array.isArray(ids)) throw Error('PARTE_INVALID_CACHE');
    return ids;
  }
  function isCloudCached(id) {
    try { return cloudCacheIds().includes(id); } catch (_) { return true; }
  }
  function markCloudCached(id) {
    const ids = cloudCacheIds();
    if (!ids.includes(id)) localStorage.setItem(CLOUD_CACHED_IDS, JSON.stringify([...ids,id]));
  }
  function canViewWithoutSession(record) {
    try {
      const Core = window.ParteCloudCore;
      if (!Core) return !isCloudCached(record.id) && !localStorage.getItem(CLOUD_METADATA);
      const metadata = JSON.parse(localStorage.getItem(CLOUD_METADATA) || 'null');
      return Core.documentVisible(metadata, record, null, isCloudCached(record.id));
    } catch (_) { return false; }
  }
  function canViewDocumentRecord(record) {
    if (!record) return false;
    const result = cloudSync.canViewDocument?.(record);
    return typeof result === 'boolean' ? result : canViewWithoutSession(record);
  }
  function currentDocumentAccessible(id = state.currentDocumentId) {
    if (!id) return true;
    const record = state.documents.find(item => item.id === id);
    return !record || canViewDocumentRecord(record);
  }
  function privateCloudDrafts() {
    if (!Array.isArray(state.privateCloudDrafts)) state.privateCloudDrafts = [];
    return state.privateCloudDrafts;
  }
  function suspendPrivateCloudDraft(payload) {
    if (!payload?.currentDocumentId || !payload.data?.fields) return;
    state.privateCloudDrafts = privateCloudDrafts().filter(item => item.currentDocumentId !== payload.currentDocumentId);
    state.privateCloudDrafts.push(payload);
    if (!saveJSON(PRIVATE_CLOUD_DRAFTS,state.privateCloudDrafts)) {
      showToast('Borrador privado conservado en esta pestaña. No cierres la página.','error');
    }
  }
  function restorePrivateCloudDraft(documentId) {
    const record=state.documents.find(item=>item.id===documentId);
    const payload=privateCloudDrafts().find(item=>item.currentDocumentId===documentId);
    if (!payload || !canViewDocumentRecord(record)) return false;
    hydrateDocument(payload.data, documentId);
    state.dirty = Boolean(payload.dirty);
    if (state.dirty) {
      state.savedEditBaseline = payload.baseline ?? documentChangeFingerprint(record);
      state.signatureEdited = Boolean(payload.signatureEdited);
    }
    state.privateCloudDrafts = privateCloudDrafts().filter(item=>item.currentDocumentId!==documentId);
    saveJSON(PRIVATE_CLOUD_DRAFTS,state.privateCloudDrafts);
    saveDraftNow();updateDraftStatus();
    return true;
  }
  function clearPrivatePdfOutput() {
    if(pdfUrl)URL.revokeObjectURL(pdfUrl);
    pdfUrl='';pdfFile=null;pdfSourceId=null;pdfLink.removeAttribute('href');pdfDownload.removeAttribute('href');
    if(pdfModal.classList.contains('is-open'))closeModal(pdfModal);
  }
  function refreshDocumentVisibility() {
    void refreshFirmaAlerts();
    if(pdfSourceId && !currentDocumentAccessible(pdfSourceId))clearPrivatePdfOutput();
    if(firmaEl('pdfChoiceModal').classList.contains('is-open')){
      if(firmaChoice?.id&&!canViewDocumentRecord(state.documents.find(r=>r.id===firmaChoice.id)))closeModal(firmaEl('pdfChoiceModal'));
      else if(!cloudSync.signatureAvailable?.())hideFirmaChoice(true);
    }
    const active=state.documents.find(item=>item.id===state.currentDocumentId);
    if (active && !canViewDocumentRecord(active)) {
      if (state.dirty) {
        const data=serializeDocument();
        if (active.signatures && !state.signatureEdited) data.signatures=structuredClone(active.signatures);
        suspendPrivateCloudDraft({currentDocumentId:active.id,data,dirty:true,baseline:state.savedEditBaseline,signatureEdited:state.signatureEdited});
      }
      recoverPdfDraft=false;clearPdfReturnRecovery();
      clearPrivatePdfOutput();
      hydrateDocument(makeBlankDocument(state.activeCompanyId),null,true);
      saveDraftNow();
    } else if (!state.currentDocumentId&&!state.dirty) {
      const available=privateCloudDrafts().find(item=>canViewDocumentRecord(state.documents.find(record=>record.id===item.currentDocumentId)));
      if(available)restorePrivateCloudDraft(available.currentDocumentId);
    }
    if(els.documentsModal.classList.contains('is-open'))renderDocumentsList();
  }

  function init() {
    state.signatures.clientSignature = new SignaturePad(
      document.getElementById('clientSignature'),
      () => { state.signatureEdited = true; markDirty(); }
    );
    state.signatures.technicianSignature = new SignaturePad(
      document.getElementById('technicianSignature'),
      () => { state.signatureEdited = true; markDirty(); }
    );
    Object.values(state.signatures).forEach(pad => pad.setEnabled(false));

    bindEvents();
    // Limpia referencias a logos antiguos de fábrica y conserva únicamente logos personalizados.
    persistCompanies();
    renderCompanySelect();

    const pdfRecovery = consumePdfReturnRecovery();
    if (pdfRecovery && !currentDocumentAccessible(pdfRecovery.currentDocumentId)) {
      const original=state.documents.find(item=>item.id===pdfRecovery.currentDocumentId);
      suspendPrivateCloudDraft({...pdfRecovery,baseline:documentChangeFingerprint(original),signatureEdited:JSON.stringify(original?.signatures||{})!==JSON.stringify(pdfRecovery.data?.signatures||{})});
      hydrateDocument(makeBlankDocument(state.activeCompanyId),null,true);
    } else if (pdfRecovery) {
      recoverPdfDraft = true;
      hydrateDocument(pdfRecovery.data, pdfRecovery.currentDocumentId || null);
      state.dirty = Boolean(pdfRecovery.dirty);
      if (state.dirty && state.currentDocumentId) {
        const original = state.documents.find(item => item.id === state.currentDocumentId);
        if (original) {
          state.savedEditBaseline = documentChangeFingerprint(original);
          state.signatureEdited = JSON.stringify(original.signatures || {}) !== JSON.stringify(pdfRecovery.data?.signatures || {});
        }
      }
      updateDraftStatus();
    } else {
      // Entrada normal: hoja nueva y limpia.
      hydrateDocument(makeBlankDocument(state.activeCompanyId), null, true);
    }

    renderCompanyHeader();
    calculateTotals();
    forceTopOnEntry();
  }

  window.addEventListener('pageshow', event => {
    if (event.persisted || window.scrollY > 0) forceTopOnEntry();
  });

  window.addEventListener('load', forceTopOnEntry, { once: true });


  function initServiceDescriptionAutosize(){
    const field = document.getElementById('serviceDescription');
    if(!field) return;
    const resize = ()=>{
      field.style.height = 'auto';
      const max = window.matchMedia('(max-width:760px)').matches ? 118 : 128;
      field.style.height = `${Math.min(field.scrollHeight, max)}px`;
      field.style.overflowY = field.scrollHeight > max ? 'auto' : 'hidden';
    };
    if(!field.dataset.autosizeBound){
      field.addEventListener('input', resize);
      field.dataset.autosizeBound = '1';
    }
    requestAnimationFrame(resize);
  }

  function bindEvents() {


    els.companySelect.addEventListener('change', () => switchDocumentCompany(els.companySelect.value));

    els.documentForm.addEventListener('input', event => {
      if (event.target.closest('#itemsBody')) return;
      if (event.target.name === 'documentNumber') state.automaticNumber = null;
      const breakdownIds = new Set(['materialsAmount', 'laborAmount', 'travelAmount', 'extraAmount']);
      if (breakdownIds.has(event.target.id)) {
        // Las líneas y el desglose son conceptos acumulables.
        // Escribir aquí vuelve el subtotal a cálculo automático combinado.
        state.subtotalMode = 'combined';
        state.grandTotalMode = 'auto';
      } else if (event.target === els.subtotalAmount) {
        state.subtotalMode = 'manual';
        state.grandTotalMode = 'auto';
      } else if (event.target === els.grandTotalAmount) {
        state.grandTotalMode = 'manual';
      }

      if (event.target.matches('textarea')) autoGrow(event.target);
      calculateTotals();
      markDirty();
    });

    els.documentForm.addEventListener('change', event => {
      if (event.target.closest('#itemsBody')) return;
      if (event.target.name === 'documentNumber') state.automaticNumber = null;
      calculateTotals();
      markDirty();
    });

    els.documentForm.addEventListener('focusout', event => {
      if (event.target.matches('.money-input')) {
        formatMoneyField(event.target);
        calculateTotals();
      }
      // Los input type=date deben conservar YYYY-MM-DD. iOS muestra el formato local
      // y vacía el control si intentamos escribir DD/MM/AAAA dentro del input nativo.
      if (event.target.name === 'arrivalTime' || event.target.name === 'departureTime') {
        normalizeTimeField(event.target);
      }
    });

    els.itemsBody.addEventListener('input', event => {
      const row = event.target.closest('tr');
      if (!row) return;
      const field = event.target.dataset.field;
      if (field === 'amount') {
        row.dataset.amountManual = 'true';
        event.target.classList.add('line-amount-manual');
      } else if (field === 'qty' || field === 'price') {
        recalculateLine(row);
      }
      toggleRowDataClass(row);
      if (event.target.matches('textarea')) autoGrow(event.target);
      calculateTotals();
      markDirty();
    });

    els.itemsBody.addEventListener('focusout', event => {
      if (event.target.dataset.field === 'price' || event.target.dataset.field === 'amount') {
        formatMoneyField(event.target);
        calculateTotals();
      }
    });

    els.itemsBody.addEventListener('click', event => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const row = button.closest('tr');
      if (!row) return;

      if (button.dataset.action === 'recalculate') {
        row.dataset.amountManual = 'false';
        row.querySelector('[data-field="amount"]').classList.remove('line-amount-manual');
        recalculateLine(row, true);
        calculateTotals();
        markDirty();
      }

      if (button.dataset.action === 'delete') {
        const rows = [...els.itemsBody.querySelectorAll('tr')];
        if (rows.length === 1) {
          clearLineRow(row);
        } else {
          row.remove();
        }
        calculateTotals();
        markDirty();
      }
    });

    els.addLineBtn.addEventListener('click', () => {
      let row = null;
      const rows = [...els.itemsBody.querySelectorAll('tr')];

      // En móvil primero reutilizamos líneas vacías que ya existen.
      if (window.matchMedia('(max-width: 760px)').matches) {
        row = rows.find((candidate, index) => {
          return index >= 4 && !candidate.classList.contains('has-data') && !candidate.classList.contains('force-visible');
        }) || null;
        if (row) row.classList.add('force-visible');
      }

      if (!row) {
        row = createLineRow(blankLine());
        row.classList.add('force-visible');
        els.itemsBody.appendChild(row);
      }
      row.querySelector('[data-field="concept"]').focus();
      row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      markDirty();
    });


    els.resetSubtotalBtn.addEventListener('click', () => {
      state.subtotalMode = 'combined';
      state.grandTotalMode = 'auto';
      calculateTotals();
      markDirty();
    });

    els.resetGrandTotalBtn.addEventListener('click', () => {
      state.grandTotalMode = 'auto';
      calculateTotals();
      markDirty();
    });

    document.querySelectorAll('.signature-toggle').forEach(button => {
      button.addEventListener('click', () => {
        const key = button.dataset.signature;
        const pad = state.signatures[key];
        if (!pad) return;
        const next = !pad.enabled;
        Object.entries(state.signatures).forEach(([name, otherPad]) => {
          otherPad.setEnabled(name === key ? next : false);
          const otherButton = document.querySelector(`.signature-toggle[data-signature="${name}"]`);
          if (otherButton) {
            otherButton.textContent = name === key && next ? 'Hecho' : 'Firmar';
            otherButton.classList.toggle('is-active', name === key && next);
          }
        });
      });
    });
    document.querySelectorAll('.clear-signature').forEach(button => {
      button.addEventListener('click', () => state.signatures[button.dataset.signature]?.clear());
    });

    els.manageCompaniesBtn.addEventListener('click', () => openCompanyManager(state.activeCompanyId));
    els.newCompanyBtn.addEventListener('click', () => editCompany(null));
    els.companyForm.addEventListener('submit', saveCompanyFromEditor);
    els.deleteCompanyBtn.addEventListener('click', deleteEditingCompany);
    els.duplicateCompanyBtn.addEventListener('click', duplicateEditingCompany);
    els.companyLogoInput.addEventListener('change', handleLogoFile);
    els.removeLogoBtn.addEventListener('click', () => {
      state.logoDraft = '';
      renderLogoPreview('');
    });

    els.companyList.addEventListener('click', event => {
      const button = event.target.closest('[data-company-id]');
      if (button) editCompany(button.dataset.companyId);
    });

    els.newDocumentBtn.addEventListener('click', newDocument);
    els.saveDocumentBtn.addEventListener('click', saveCurrentDocument);
    els.documentsBtn.addEventListener('click', () => {
      els.documentSearch.value = '';
      state.documentFolderId = null;state.documentListAll=false;firmaEl('documentSignature').value='all';
      renderDocumentsList();
      openModal(els.documentsModal);
      void refreshFirmaAlerts(true);
    });
    els.documentSearch.addEventListener('input', renderDocumentsList);
    firmaEl('documentSort').addEventListener('change',()=>{if(!state.documentFolderId)state.documentListAll=true;renderDocumentsList();});
    firmaEl('documentSignature').addEventListener('change',renderDocumentsList);
    firmaEl('documentsAll').addEventListener('click',()=>{state.documentListAll=!state.documentListAll;state.documentFolderId=null;els.documentSearch.value='';firmaEl('documentSignature').value='all';renderDocumentsList();});
    firmaEl('refreshDocumentSignatures').addEventListener('click',()=>{void refreshHistorySignatures();void refreshFirmaAlerts(true);});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&els.documentsModal.classList.contains('is-open')){if(!firmaAllowed())renderDocumentsList();else void refreshHistorySignatures();}});
    for(const event of ['offline','online'])window.addEventListener(event,()=>{if(els.documentsModal.classList.contains('is-open'))renderDocumentsList();});
    els.documentsFolderBack.addEventListener('click',()=>{
      state.documentFolderId=null;state.documentListAll=false;els.documentSearch.value='';firmaEl('documentSignature').value='all';renderDocumentsList();
    });
    els.documentsList.addEventListener('click', handleDocumentListAction);

    els.pdfBtn.addEventListener('click', () => openPdfChoice());
    bindSignatureChoice();
    bindFirmaAlerts();
    pdfShare.addEventListener('click', async () => {
      if (!pdfFile) return;
      try {
        await navigator.share({ files: [pdfFile] });
        closeModal(pdfModal);
      } catch (error) {
        if (error.name !== 'AbortError') showToast('Para enviar el archivo, pulsa Descargar PDF.', 'error');
      }
    });
    pdfLink.addEventListener('click', () => closeModal(pdfModal));

    const mobileSaveFab = document.getElementById('mobileSaveFab');
    if (mobileSaveFab) mobileSaveFab.addEventListener('click', saveCurrentDocument);

    const mobilePdfFab = document.getElementById('mobilePdfFab');
    if (mobilePdfFab) {
      mobilePdfFab.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (mobilePdfFab.disabled) return;
        openPdfChoice();
      });
    }

    document.addEventListener('click', event => {
      const closeTarget = event.target.closest('[data-close-modal]');
      if (closeTarget) closeModal(document.getElementById(closeTarget.dataset.closeModal));
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        document.querySelectorAll('.modal.is-open').forEach(closeModal);
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        saveCurrentDocument();
      }
    });
  }

  // All company-selection entry points must invalidate a previous saved identity.
  function switchDocumentCompany(nextCompanyId) {
    const previousCompanyId = state.activeCompanyId;
    if (!nextCompanyId || nextCompanyId === previousCompanyId) return;

    const previousIssuer = getDocumentCompany();
    const wasSavedDocument = Boolean(state.currentDocumentId);
    if (wasSavedDocument) {
      state.currentDocumentId = null;
      showToast('La hoja queda como copia nueva al cambiar de empresa.');
    }

    const bankField = els.documentForm.elements.namedItem('bankAccount');
    const previousCompany = previousIssuer || state.companies.find(company => company.id === previousCompanyId);
    const nextCompany = state.companies.find(company => company.id === nextCompanyId);
    const currentBank = String(bankField?.value || '').trim();
    const previousDefaultBank = String(previousCompany?.iban || '').trim();

    const workProfileChanged = workProfileForCompany(previousCompanyId) !== workProfileForCompany(nextCompanyId);
    state.activeCompanyId = nextCompanyId;
    els.companySelect.title = nextCompany?.name || '';
    setStorageItem(STORAGE.activeCompany, nextCompanyId);
    if (workProfileChanged) clearWorkTypeChecks();
    renderCompanyHeader();
    if (bankField && (!currentBank || currentBank === previousDefaultBank)) bankField.value = nextCompany?.iban || '';
    const numberField = els.documentForm.elements.namedItem('documentNumber');
    if (numberField) {
      const previousNumber = String(numberField.value || '').trim();
      // A company switch must never carry a saved document's number to its copy.
      // Refresh automatic suggestions for the destination company, including blank sheets.
      if (wasSavedDocument || !previousNumber || state.automaticNumber === previousNumber) {
        numberField.value = nextDocumentNumber(nextCompanyId);
        state.automaticNumber = numberField.value;
      } else state.automaticNumber = null;
    }
    markDirty();
  }

  function ensureBuiltInCompanies() {
    const byId = new Map(state.companies.map(company => [company.id, company]));
    defaultCompanies.forEach(defaultCompany => {
      const existing = byId.get(defaultCompany.id);
      if (!existing) {
        // Rapid copia los datos locales de City una sola vez, siempre sin correo.
        const city = defaultCompany.id === 'company-antenas-rapid'
          ? byId.get('company-antena-city')
          : null;
        state.companies.push(normalizeCompany(city ? {
          ...city,
          id: defaultCompany.id,
          name: defaultCompany.name,
          email: ''
        } : defaultCompany));
        return;
      }

      // V107: elimina únicamente el nombre de fábrica que quedó guardado
      // en versiones anteriores. Si el usuario escribe otro nombre, se conserva.
      if (String(existing.owner || '').trim().toLowerCase() === 'roberto fuentes gonzález' ||
          String(existing.owner || '').trim().toLowerCase() === 'roberto fuentes gonzalo') {
        existing.owner = '';
      }
      // Las marcas de antenas comparten la línea descriptiva solicitada.
      if (ANTENNA_COMPANY_IDS.has(defaultCompany.id)) {
        existing.slogan = ANTENNA_DEFAULT_SLOGAN;
      }
      // Corrige solo el correo heredado/antiguo de Antenas Zalla.
      if (defaultCompany.id === 'company-antenas-zalla' &&
          (!existing.email || existing.email === 'antenasabaso@gmail.com')) {
        existing.email = 'antenaszalla@gmail.com';
      }
      // Migración muy conservadora de R.F.G.: solo corrige los valores de fábrica antiguos.
      // Si el usuario ya los editó, no se pisan sus datos.
      if (defaultCompany.id === 'company-rfg-servicios') {
        if (!existing.phone || existing.phone === '670 042 626 (24h)') existing.phone = defaultCompany.phone;
        if (!existing.slogan || [
          'Reformas integrales · Tejados y canalones · Pintura · Albañilería · Fontanería · Electricidad · Climatización',
          'Tejados · Limpieza de canalones · Mantenimiento de vivienda',
          'Limpieza y mantenimiento de canalones y tejados · Reparación de goteras, filtraciones e impermeabilización de cubiertas'
        ].includes(existing.slogan)) existing.slogan = defaultCompany.slogan;
      }
    });
  }

  function workTypesForCompany(companyOrId) {
    const id = typeof companyOrId === 'string' ? companyOrId : companyOrId?.id;
    if (id === 'company-abaso-electronica') return ELECTRONICS_WORK_TYPES;
    if (id === 'company-rfg-servicios') return RFG_WORK_TYPES;
    if (ANTENNA_COMPANY_IDS.has(id)) return ANTENNA_WORK_TYPES;
    return STANDARD_WORK_TYPES;
  }

  function workProfileForCompany(companyOrId) {
    const id = typeof companyOrId === 'string' ? companyOrId : companyOrId?.id;
    if (id === 'company-abaso-electronica') return 'electronics';
    return id === 'company-rfg-servicios' ? 'rfg' : 'standard';
  }

  function clearWorkTypeChecks() {
    ALL_WORK_TYPES.forEach(([name]) => {
      const field = els.documentForm.elements.namedItem(name);
      if (field) field.checked = false;
    });
  }

  function renderWorkTypeLabels() {
    const fields = workTypesForCompany(getActiveCompany());
    const activeNames = new Set(fields.map(([name]) => name));

    ALL_WORK_TYPES.forEach(([name]) => {
      const input = els.documentForm.elements.namedItem(name);
      const label = input?.closest('label');
      const isActive = activeNames.has(name);
      if (label) label.hidden = !isActive;
      if (input && !isActive) input.checked = false;
    });

    fields.forEach(([name, labelText]) => {
      const input = els.documentForm.elements.namedItem(name);
      const span = input?.closest('label')?.querySelector('span');
      if (span) span.textContent = labelText;
    });
  }

  function normalizeCompany(company) {
    const legacyDefaultLogos = new Set([
      'assets/logo-antena-city.png',
      'assets/logo-abaso.png'
    ]);
    const rawLogo = String(company?.logo || '');
    const customLogo = legacyDefaultLogos.has(rawLogo) ? '' : rawLogo;
    return {
      id: company.id || makeId('company'),
      name: company.name || 'EMPRESA',
      phone: company.phone || '',
      email: company.email || '',
      slogan: company.slogan || '',
      owner: company.owner || '',
      taxId: company.taxId || '',
      iban: company.iban || '',
      address: company.address || '',
      legalLine: company.legalLine || '',
      terms: company.terms || '',
      // Solo se conserva el logo elegido por el usuario. Nunca hay logos de fábrica.
      logo: customLogo
    };
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function documentDayCode(date = new Date()) {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yy = String(date.getFullYear()).slice(-2);
    return `${dd}${mm}${yy}`;
  }

  function companyNumberKey(companyId, dayCode = documentDayCode()) {
    return `${companyId}:${dayCode}`;
  }

  function nextDocumentNumber(companyId) {
    const dayCode = documentDayCode();
    const key = companyNumberKey(companyId, dayCode);
    let highest = Number(state.counters[key] || 0);

    // El contador se reconstruye también desde los guardados:
    // evita repetir número aunque localStorage de contadores se haya quedado atrás.
    for (const documentData of state.documents) {
      if (documentData.companyId !== companyId) continue;
      const number = String(documentData.fields?.documentNumber || '').trim();
      const match = number.match(/^(\d{6})-(\d{2,})$/);
      if (match && match[1] === dayCode) {
        highest = Math.max(highest, Number(match[2]) || 0);
      }
    }

    return `${dayCode}-${String(highest + 1).padStart(2, '0')}`;
  }

  // Only a generated suggestion is refreshed. Never alter a manually entered,
  // recovered, saved, or PDF-issued document number.
  function refreshAutomaticNumber() {
    if (state.currentDocumentId || state.exportingPdf || typeof state.automaticNumber !== 'string') return;
    const field = els.documentForm.elements.namedItem('documentNumber');
    if (!field || String(field.value || '').trim() !== state.automaticNumber) return;
    const number = nextDocumentNumber(state.activeCompanyId);
    if (number === state.automaticNumber) return;
    field.value = number;
    state.automaticNumber = number;
  }

  function commitDocumentNumber(companyId, documentNumber) {
    const match = String(documentNumber || '').trim().match(/^(\d{6})-(\d{2,})$/);
    if (!match) return; // numeraciones antiguas/manuales se conservan sin alterar el contador nuevo
    const key = companyNumberKey(companyId, match[1]);
    state.counters[key] = Math.max(Number(state.counters[key] || 0), Number(match[2]) || 0);
    saveJSON(STORAGE.counters, state.counters);
  }

  function makeBlankDocument(companyId) {
    const company = state.companies.find(item => item.id === companyId) || null;
    return {
      version: 1,
      companyId,
      fields: {
        documentType: 'Presupuesto',
        documentNumber: nextDocumentNumber(companyId),
        documentDate: todayISO(),
        clientCompany: '',
        clientName: '',
        clientPhone: '',
        clientAddress: '',
        clientCity: '',
        clientProvince: '',
        clientTaxId: '',
        clientEmail: '',
        requestInstallation: false,
        requestRepair: false,
        requestMaintenance: false,
        requestInformation: false,
        requestEstimate: false,
        requestSupply: false,
        ...Object.fromEntries(ALL_WORK_TYPES.map(([name]) => [name, false])),
        serviceDescription: '',
        collectionNotes: '',
        paymentMethod: '',
        receivedBy: '',
        bankAccount: company?.iban || '',
        serviceDate: '',
        arrivalTime: '',
        departureTime: '',
        generalObservations: '',
        materialsAmount: '',
        laborAmount: '',
        travelAmount: '',
        extraAmount: '',
        subtotalAmount: '',
        vatPercent: '21',
        grandTotalAmount: '',
        waivesEstimate: false,
        repairAccepted: false,
        acceptedEstimateNumber: ''
      },
      items: Array.from({ length: MIN_INITIAL_LINES }, blankLine),
      subtotalMode: 'combined',
      grandTotalMode: 'auto',
      signatures: {
        clientSignature: '',
        technicianSignature: ''
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function blankLine() {
    return { qty: '', concept: '', price: '', amount: '', amountManual: false };
  }

  function createLineRow(item = blankLine()) {
    const row = document.createElement('tr');
    row.dataset.amountManual = item.amountManual ? 'true' : 'false';
    if (lineHasData(item)) row.classList.add('has-data');
    row.innerHTML = `
      <td data-label="CANTIDAD">
        <input data-field="qty" type="text" inputmode="decimal" aria-label="Cantidad" value="${escapeAttribute(item.qty)}">
      </td>
      <td data-label="CONCEPTO">
        <textarea data-field="concept" rows="1" aria-label="Concepto">${escapeHtml(item.concept)}</textarea>
      </td>
      <td data-label="PRECIO">
        <input data-field="price" class="money-input" type="text" inputmode="decimal" aria-label="Precio" value="${escapeAttribute(item.price)}">
      </td>
      <td data-label="IMPORTE">
        <input data-field="amount" class="money-input${item.amountManual ? ' line-amount-manual' : ''}" type="text" inputmode="decimal" aria-label="Importe" value="${escapeAttribute(item.amount)}">
      </td>
      <td data-label="ACCIONES" class="screen-only">
        <div class="line-actions">
          <button class="line-action" type="button" data-action="recalculate" title="Calcular cantidad por precio" aria-label="Recalcular importe">↺</button>
          <button class="line-action line-action--delete" type="button" data-action="delete" title="Eliminar línea" aria-label="Eliminar línea">×</button>
        </div>
      </td>
    `;
    requestAnimationFrame(() => autoGrow(row.querySelector('textarea')));
    return row;
  }

  function renderItems(items) {
    els.itemsBody.replaceChildren();
    const rows = items?.length ? items : [blankLine()];
    rows.forEach(item => els.itemsBody.appendChild(createLineRow(item)));
  }

  function clearLineRow(row) {
    row.querySelectorAll('input, textarea').forEach(field => { field.value = ''; });
    row.dataset.amountManual = 'false';
    row.querySelector('[data-field="amount"]').classList.remove('line-amount-manual');
    toggleRowDataClass(row);
  }

  function lineHasData(item) {
    return [item.qty, item.concept, item.price, item.amount].some(value => String(value || '').trim() !== '');
  }

  function toggleRowDataClass(row) {
    const hasData = [...row.querySelectorAll('input, textarea')].some(field => String(field.value || '').trim() !== '');
    row.classList.toggle('has-data', hasData);
  }

  function recalculateLine(row, force = false) {
    if (!force && row.dataset.amountManual === 'true') return;
    const qtyField = row.querySelector('[data-field="qty"]');
    const priceField = row.querySelector('[data-field="price"]');
    const amountField = row.querySelector('[data-field="amount"]');
    const rawPrice = priceField.value.trim();

    if (!rawPrice) {
      amountField.value = '';
      return;
    }

    const price = numericInputValue(priceField);
    const rawQty = qtyField.value.trim();
    const qty = rawQty ? numericInputValue(qtyField, true) : 1;
    if (!Number.isFinite(price) || !Number.isFinite(qty)) {
      amountField.value = '';
      return;
    }
    amountField.value = formatMoney(qty * price);
    amountField.classList.remove('line-amount-manual');
    row.dataset.amountManual = 'false';
    toggleRowDataClass(row);
  }

  function calculateTotals() {
    const lineTotal = [...els.itemsBody.querySelectorAll('tr')].reduce((sum, row) => {
      return sum + numericInputValue(row.querySelector('[data-field="amount"]'));
    }, 0);
    const breakdownTotal = ['materialsAmount', 'laborAmount', 'travelAmount', 'extraAmount']
      .reduce((sum, id) => sum + numericInputValue(document.getElementById(id)), 0);

    // Regla única: todo concepto económico introducido suma.
    // Solo TOTAL IMPORTE manual sustituye esta suma de forma explícita.
    if (state.subtotalMode !== 'manual') {
      state.subtotalMode = 'combined';
      const automaticSubtotal = lineTotal + breakdownTotal;
      els.subtotalAmount.value = automaticSubtotal ? formatMoney(automaticSubtotal) : '';
    }

    const subtotal = numericInputValue(els.subtotalAmount);
    const vatPercent = numericInputValue(els.vatPercent, true);
    const vat = subtotal * vatPercent / 100;
    els.vatAmount.textContent = Number.isFinite(vat) ? formatMoney(vat) + ' €' : '—';

    if (state.grandTotalMode !== 'manual') {
      state.grandTotalMode = 'auto';
      const grandTotal = subtotal + vat;
      els.grandTotalAmount.value = grandTotal ? formatMoney(grandTotal) : '';
    }

    els.subtotalMode.textContent = state.subtotalMode === 'manual'
      ? 'Total escrito manualmente'
      : 'Automático: líneas + materiales + mano de obra + desplazamiento + plus';
    els.grandTotalMode.textContent = state.grandTotalMode === 'manual'
      ? 'Total final escrito manualmente'
      : 'Automático con IVA';
  }

  function serializeDocument() {
    const fields = {};
    els.documentForm.querySelectorAll('[name]').forEach(field => {
      if (field.closest('#itemsBody')) return;
      fields[field.name] = field.type === 'checkbox' ? field.checked : field.value;
    });

    const items = [...els.itemsBody.querySelectorAll('tr')].map(row => ({
      qty: row.querySelector('[data-field="qty"]').value,
      concept: row.querySelector('[data-field="concept"]').value,
      price: row.querySelector('[data-field="price"]').value,
      amount: row.querySelector('[data-field="amount"]').value,
      amountManual: row.dataset.amountManual === 'true'
    }));

    return {
      version: 1,
      companyId: state.activeCompanyId,
      fields,
      items,
      subtotalMode: state.subtotalMode,
      grandTotalMode: state.grandTotalMode,
      signatures: {
        clientSignature: state.signatures.clientSignature.toDataURL(),
        technicianSignature: state.signatures.technicianSignature.toDataURL()
      },
      updatedAt: new Date().toISOString()
    };
  }

  // Compare the normalized form as opened against the explicit save. Formatting
  // a decimal, adding empty rows, or clicking Save without an edit does not enroll.
  function documentChangeFingerprint(data) {
    const money = new Set(['materialsAmount','laborAmount','travelAmount','extraAmount','subtotalAmount','grandTotalAmount','vatPercent']);
    const scalar = value => typeof value === 'boolean' ? value : String(value ?? '').trim();
    const numeric = (value, parse) => {
      const raw = scalar(value);
      if (!raw) return 0;
      const parsed = parse(raw);
      return Number.isFinite(parsed) ? parsed : raw;
    };
    const fields = {};
    for (const key of Object.keys(data?.fields || {}).sort()) {
      if (key === 'subtotalAmount' && data.subtotalMode !== 'manual') continue;
      if (key === 'grandTotalAmount' && data.grandTotalMode !== 'manual') continue;
      const value = money.has(key) ? numeric(data.fields[key], key === 'vatPercent' ? parseQuantity : parseNumber) : scalar(data.fields[key]);
      if (value !== '' && value !== false && value !== 0) fields[key] = value;
    }
    const items = (data?.items || []).map(row => ({
      qty: numeric(row.qty, parseQuantity), concept: scalar(row.concept),
      price: numeric(row.price, parseNumber), amount: row.amountManual ? numeric(row.amount, parseNumber) : 0,
      manual: !!row.amountManual
    })).filter(row => row.qty || row.concept || row.price || row.amount);
    return JSON.stringify({companyId:data?.companyId,fields,items,subtotalMode:data?.subtotalMode || 'combined',grandTotalMode:data?.grandTotalMode || 'auto'});
  }

  function shouldEnrollEditedDocument(existing, data, dirty, baseline, signatureEdited) {
    if (!existing || !dirty) return false;
    const changed = (baseline ?? documentChangeFingerprint(existing)) !== documentChangeFingerprint(data);
    const signatureChanged = signatureEdited && ['clientSignature','technicianSignature'].some(key =>
      String(existing.signatures?.[key] || '') !== String(data.signatures?.[key] || ''));
    return changed || signatureChanged;
  }

  function hydrateDocument(documentData, documentId = null, automaticNumber = false) {
    const fallback = makeBlankDocument(documentData?.companyId || state.activeCompanyId);
    const data = {
      ...fallback,
      ...documentData,
      fields: { ...fallback.fields, ...(documentData?.fields || {}) },
      items: documentData?.items?.length ? documentData.items : fallback.items,
      signatures: { ...fallback.signatures, ...(documentData?.signatures || {}) }
    };

    if (state.companies.some(company => company.id === data.companyId)) {
      state.activeCompanyId = data.companyId;
      setStorageItem(STORAGE.activeCompany, state.activeCompanyId);
    }

    state.currentDocumentId = documentId;
    state.automaticNumber = automaticNumber && !documentId ? String(data.fields.documentNumber || '') : null;
    state.subtotalMode = data.subtotalMode === 'manual' ? 'manual' : 'combined';
    state.grandTotalMode = data.grandTotalMode || 'auto';

    renderCompanySelect();
    renderCompanyHeader();

    els.documentForm.querySelectorAll('[name]').forEach(field => {
      if (field.closest('#itemsBody')) return;
      const value = data.fields[field.name];
      if (field.type === 'checkbox') {
        field.checked = Boolean(value);
      } else {
        field.value = value ?? '';
      }
      if (field.matches('textarea')) requestAnimationFrame(() => autoGrow(field));
    });

    renderWorkTypeLabels();
    renderItems(data.items);
    state.signatures.clientSignature.load(data.signatures.clientSignature);
    state.signatures.technicianSignature.load(data.signatures.technicianSignature);
    Object.entries(state.signatures).forEach(([name, pad]) => {
      pad.setEnabled(false);
      const button = document.querySelector(`.signature-toggle[data-signature="${name}"]`);
      if (button) { button.textContent = 'Firmar'; button.classList.remove('is-active'); }
    });
    calculateTotals();
    state.dirty = false;
    state.signatureEdited = false;
    state.savedEditBaseline = documentId ? documentChangeFingerprint(serializeDocument()) : null;
    updateDraftStatus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
      initServiceDescriptionAutosize();
}

  function renderCompanySelect() {
    const current = state.activeCompanyId;
    els.companySelect.replaceChildren();
    state.companies.forEach(company => {
      const option = document.createElement('option');
      option.value = company.id;
      option.textContent = company.name;
      option.selected = company.id === current;
      els.companySelect.appendChild(option);
    });
    els.companySelect.title = state.companies.find(company => company.id === current)?.name || '';
  }


  function getActivityIconType(company) {
    if (!company) return '';
    if (company.id === 'company-abaso-electronica') return 'television';
    if (ANTENNA_COMPANY_IDS.has(company.id)) return 'antenna';
    if (company.id === 'company-rfg-servicios') return 'roof';
    return '';
  }

  const RFG_ICON_PATH = 'assets/rfg-cabecera.jpg';
  const RAPID_LOGO_PATH = 'assets/logo-antenas-rapid-gris-rojo.png';

  function companyHeaderLogo(company) {
    return company?.logo || (company?.id === 'company-antenas-rapid' ? RAPID_LOGO_PATH : '');
  }

  function getActivityIconSvg(type) {
    if (type === 'television') {
      return `<svg viewBox="0 0 32 32" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
          <path d="m10 3 6 5 6-6M7 28v2m18-2v2"/>
          <rect x="2" y="8" width="28" height="19" rx="3"/>
          <rect x="5" y="11" width="17" height="13" rx="3"/>
          <path d="M7 18h3l2-3 3 6 2-3h3m5 2h2m-2 3h2"/>
          <circle cx="26" cy="14" r="1.5"/>
        </g>
      </svg>`;
    }
    if (type === 'antenna') {
      return `<svg viewBox="0 0 32 32" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
          <path d="M16 11v16M11 27h10M16 14l-5 13M16 14l5 13M13 20h6M10.5 9.5a7.5 7.5 0 0 1 0-5M21.5 9.5a7.5 7.5 0 0 0 0-5M7.5 12.5a11.5 11.5 0 0 1 0-11M24.5 12.5a11.5 11.5 0 0 0 0-11" stroke-width="1.7"/>
          <circle cx="16" cy="9" r="1.6" fill="currentColor" stroke="none"/>
        </g>
      </svg>`;
    }
    return '';
  }

  function renderCompanyHeader() {
    const company = getDocumentCompany();
    if (!company) return;

    els.companyName.textContent = company.name || 'EMPRESA';
    els.companySlogan.textContent = company.slogan || '';
    els.companySlogan.hidden = !company.slogan;

    els.companyContact.replaceChildren();
    const contacts = companyContacts(company);
    contacts.forEach(appendContact);
    els.companyContact.hidden = !contacts.length;

    els.companyOwner.textContent = company.owner || '';
    els.companyOwner.hidden = !company.owner;

    const legalText = company.legalLine || [
      company.taxId ? `NIF/CIF: ${company.taxId}` : '',
      company.address
    ].filter(Boolean).join(' · ');
    els.companyLegal.textContent = legalText;
    els.companyLegal.hidden = !legalText;

    els.companyTerms.textContent = company.terms || '';
    els.companyTerms.hidden = !company.terms;

    renderWorkTypeLabels();

    const logoWrap = document.getElementById('companyLogoWrap');
    const brand = document.getElementById('companyBrand');
    const logo = companyHeaderLogo(company);
    const isRapidLogo = logo === RAPID_LOGO_PATH;
    const activityType = isRapidLogo ? '' : getActivityIconType(company);
    logoWrap.classList.toggle('company-logo-wrap--rapid', isRapidLogo);
    if (els.companyActivityIcon) {
      els.companyActivityIcon.innerHTML = activityType === 'roof'
        ? `<img src="${RFG_ICON_PATH}" alt="">`
        : getActivityIconSvg(activityType);
      els.companyActivityIcon.classList.toggle('company-activity-icon--rfg', activityType === 'roof');
      els.companyActivityIcon.hidden = !activityType;
    }

    if (logo) {
      els.companyLogo.src = logo;
      els.companyLogo.alt = `Logo de ${company.name}`;
      els.companyLogo.hidden = false;
      els.companyLogoPlaceholder.hidden = true;
      logoWrap.hidden = false;
      brand.classList.add('company-brand--has-logo');
      brand.classList.remove('company-brand--no-logo');
    } else {
      els.companyLogo.removeAttribute('src');
      els.companyLogo.alt = '';
      els.companyLogo.hidden = true;
      els.companyLogoPlaceholder.hidden = true;
      logoWrap.hidden = true;
      brand.classList.add('company-brand--no-logo');
      brand.classList.remove('company-brand--has-logo');
    }
  }

  function companyContacts(company) {
    if (Array.isArray(company?.contactSnapshot) && company.contactSnapshot.every(value => typeof value === 'string')) {
      return company.contactSnapshot;
    }
    const isRapid = company?.id === 'company-antenas-rapid';
    const phone = isRapid && company.phone ? `Zona norte y Castilla y León: ${company.phone}` : company?.phone;
    const madridPhone = isRapid ? 'Madrid: 614 789 945' : '';
    return [phone, madridPhone, company?.email].filter(Boolean);
  }

  function appendContact(text) {
    const span = document.createElement('span');
    span.textContent = text;
    els.companyContact.appendChild(span);
  }

  function getActiveCompany() {
    return state.companies.find(company => company.id === state.activeCompanyId) || state.companies[0];
  }

  // Snapshot legal/contact/logo data at the first save of a new document. Never
  // infer historical details for old documents that predate this field.
  function snapshotIssuer(company) {
    if (!company?.id) return null;
    const snapshot = {};
    for (const key of ['id','name','phone','email','slogan','owner','taxId','iban','address','legalLine','terms','logo']) {
      snapshot[key] = String(company[key] || '');
    }
    snapshot.contactSnapshot = companyContacts(company).map(String);
    return snapshot;
  }

  function originalIssuer(documentData) {
    const snapshot = documentData?.issuerSnapshot;
    return snapshot && snapshot.id === documentData.companyId && typeof snapshot.name === 'string'
      ? snapshot : null;
  }

  function getDocumentCompany() {
    const saved = state.currentDocumentId
      ? state.documents.find(item => item.id === state.currentDocumentId && item.companyId === state.activeCompanyId)
      : null;
    return originalIssuer(saved) || getActiveCompany();
  }

  function openCompanyManager(companyId) {
    renderCompanyList();
    editCompany(companyId || state.activeCompanyId);
    openModal(els.companyModal);
  }

  function renderCompanyList() {
    els.companyList.replaceChildren();
    state.companies.forEach(company => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `company-list-item${company.id === state.editingCompanyId ? ' is-active' : ''}`;
      button.dataset.companyId = company.id;
      const strong = document.createElement('strong');
      strong.textContent = company.name;
      const small = document.createElement('small');
      small.textContent = company.phone || company.email || 'Sin datos de contacto';
      button.append(strong, small);
      els.companyList.appendChild(button);
    });
  }

  function editCompany(companyId) {
    const company = state.companies.find(item => item.id === companyId) || null;
    state.editingCompanyId = company?.id || null;
    state.logoDraft = company?.logo || '';

    els.companyForm.reset();
    const values = company || {
      id: '', name: '', phone: '', email: '', slogan: '', owner: '',
      taxId: '', iban: '', address: '', legalLine: '', terms: '', logo: ''
    };
    Object.entries(values).forEach(([key, value]) => {
      const field = els.companyForm.elements.namedItem(key === 'id' ? 'companyId' : key);
      if (field) field.value = value || '';
    });
    renderLogoPreview(state.logoDraft);
    els.deleteCompanyBtn.disabled = !company || state.companies.length <= 1 || BUILT_IN_COMPANY_IDS.has(company.id);
    els.duplicateCompanyBtn.disabled = !company;
    renderCompanyList();

    if (!company) {
      requestAnimationFrame(() => els.companyForm.elements.name.focus());
    }
  }

  function saveCompanyFromEditor(event) {
    event.preventDefault();
    const formData = new FormData(els.companyForm);
    const name = String(formData.get('name') || '').trim();
    if (!name) {
      showToast('Escribe el nombre de la empresa.', 'error');
      els.companyForm.elements.name.focus();
      return;
    }

    const id = String(formData.get('companyId') || '') || makeId('company');
    const previousCompany = state.companies.find(item => item.id === id) || null;
    const company = normalizeCompany({
      id,
      name,
      phone: formData.get('phone'),
      email: formData.get('email'),
      slogan: formData.get('slogan'),
      owner: formData.get('owner'),
      taxId: formData.get('taxId'),
      iban: formData.get('iban'),
      address: formData.get('address'),
      legalLine: formData.get('legalLine'),
      terms: formData.get('terms'),
      logo: state.logoDraft
    });

    const index = state.companies.findIndex(item => item.id === id);
    if (index >= 0) state.companies[index] = company;
    else state.companies.push(company);

    // Si la hoja actual usaba el IBAN por defecto anterior (o estaba vacío),
    // actualiza al nuevo. Un IBAN escrito manualmente en el documento nunca se pisa.
    const bankField = els.documentForm.elements.namedItem('bankAccount');
    if (bankField && state.activeCompanyId === id && !state.currentDocumentId) {
      const currentBank = String(bankField.value || '').trim();
      const previousDefault = String(previousCompany?.iban || '').trim();
      if (!currentBank || currentBank === previousDefault) bankField.value = company.iban || '';
    }

    state.editingCompanyId = id;
    switchDocumentCompany(id);
    persistCompanies();
    renderCompanySelect();
    renderCompanyHeader();
    renderCompanyList();
    editCompany(id);
    markDirty();
    showToast('Empresa guardada.');
  }

  function deleteEditingCompany() {
    const id = state.editingCompanyId;
    const company = state.companies.find(item => item.id === id);
    if (!company || state.companies.length <= 1) return;
    if (BUILT_IN_COMPANY_IDS.has(id)) {
      showToast('Las empresas principales se pueden editar, pero no eliminar.', 'error');
      return;
    }
    const linkedDocuments = state.documents.filter(documentData => documentData.companyId === id).length;
    if (linkedDocuments) {
      showToast(`No se puede eliminar: hay ${linkedDocuments} documento${linkedDocuments === 1 ? '' : 's'} guardado${linkedDocuments === 1 ? '' : 's'} con esta empresa.`, 'error');
      return;
    }
    if (!confirm(`¿Eliminar la empresa “${company.name}”?`)) return;
    if (!canDeleteInCloud('company', company)) return;

    if (state.activeCompanyId === id) {
      const nextCompany = state.companies.find(item => item.id !== id);
      switchDocumentCompany(nextCompany.id);
    }
    state.companies = state.companies.filter(item => item.id !== id);
    persistCompanies();
    renderCompanySelect();
    renderCompanyHeader();
    editCompany(state.activeCompanyId);
    markDirty();
    showToast('Empresa eliminada.');
  }

  function duplicateEditingCompany() {
    const company = state.companies.find(item => item.id === state.editingCompanyId);
    if (!company) return;
    const copy = {
      ...company,
      id: makeId('company'),
      name: `${company.name} · copia`
    };
    state.companies.push(copy);
    switchDocumentCompany(copy.id);
    persistCompanies();
    renderCompanySelect();
    renderCompanyHeader();
    editCompany(copy.id);
    markDirty();
    showToast('Empresa duplicada.');
  }

  function persistCompanies() {
    const saved = saveJSON(STORAGE.companies, state.companies);
    setStorageItem(STORAGE.activeCompany, state.activeCompanyId);
    if (saved) notifyCloudChange();
  }

  async function handleLogoFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('El archivo elegido no es una imagen.', 'error');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast('El logo es demasiado grande. Máximo 8 MB.', 'error');
      return;
    }

    try {
      state.logoDraft = await imageFileToDataUrl(file, 800, 300);
      renderLogoPreview(state.logoDraft);
      showToast('Logo preparado. Pulsa Guardar empresa.');
    } catch (error) {
      console.error(error);
      showToast('No se pudo leer el logo.', 'error');
    }
  }

  function imageFileToDataUrl(file, maxWidth, maxHeight) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const original = String(reader.result || '');
        if (file.type === 'image/svg+xml') {
          resolve(original);
          return;
        }
        const image = new Image();
        image.onerror = reject;
        image.onload = () => {
          const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
          const width = Math.max(1, Math.round(image.width * scale));
          const height = Math.max(1, Math.round(image.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext('2d');
          context.clearRect(0, 0, width, height);
          context.drawImage(image, 0, 0, width, height);
          const webp = canvas.toDataURL('image/webp', .88);
          resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png'));
        };
        image.src = original;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderLogoPreview(dataUrl) {
    els.logoPreview.replaceChildren();
    if (!dataUrl) {
      const span = document.createElement('span');
      span.textContent = 'Sin logo';
      els.logoPreview.appendChild(span);
      return;
    }
    const image = document.createElement('img');
    image.src = dataUrl;
    image.alt = 'Vista previa del logo';
    els.logoPreview.appendChild(image);
  }

  function newDocument() {
    if (hasMeaningfulData() && !confirm('¿Crear una hoja nueva? El borrador actual se reemplazará, aunque los documentos guardados no se borran.')) return;
    recoverPdfDraft = false;
    clearPdfReturnRecovery();
    hydrateDocument(makeBlankDocument(state.activeCompanyId), null, true);
    saveDraftNow();
    showToast('Hoja nueva preparada.');
    notifyCloudChange();
  }

  function saveCurrentDocument() {
    if (!currentDocumentAccessible()) { showToast('Inicia sesión para abrir este documento.','error');return; }
    if (!validateNumericFields(true)) return;
    formatAllMoneyFields();
    calculateTotals();

    refreshAutomaticNumber();
    const numberField = els.documentForm.querySelector('[name="documentNumber"]');
    if (numberField && !String(numberField.value || '').trim()) {
      numberField.value = nextDocumentNumber(state.activeCompanyId);
    }

    const data = serializeDocument();
    const now = new Date().toISOString();
    const docNumber = String(data.fields?.documentNumber || '').trim();

    // Only the recovered/saved document ID can authorize an update.
    // A matching company + number is a collision, not proof of identity.
    const targetIndex = state.currentDocumentId
      ? state.documents.findIndex(document => document.id === state.currentDocumentId)
      : -1;
    const existing = targetIndex >= 0 ? state.documents[targetIndex] : null;
    if (state.currentDocumentId && (!existing || existing.companyId !== data.companyId)) {
      showToast('No se pudo guardar: recupera el documento original o crea uno nuevo.', 'error');
      return;
    }

    const existingNumber = String(existing?.fields?.documentNumber || '').trim();
    const collision = docNumber && state.documents.some(document =>
      document.id !== state.currentDocumentId &&
      document.companyId === data.companyId &&
      String(document.fields?.documentNumber || '').trim() === docNumber
    );
    // Keep historical duplicate numbers untouched when editing an existing record.
    // Never create a duplicate, change a number to a duplicate, overwrite or delete another record.
    if (collision && (!existing || existingNumber !== docNumber)) {
      showToast('Ese número ya existe en esta empresa. Cambia el número o recupera el documento guardado.', 'error');
      return;
    }

    if (existing?.signatures && !state.signatureEdited) data.signatures = structuredClone(existing.signatures);
    const enrollEdited = shouldEnrollEditedDocument(existing, data, state.dirty, state.savedEditBaseline, state.signatureEdited);
    const previousId = state.currentDocumentId;
    const previousDocuments = [...state.documents];
    if (existing) {
      state.currentDocumentId = existing.id;
      state.documents[targetIndex] = {
        ...existing, ...data, id: existing.id,
        createdAt: existing.createdAt || now, updatedAt: now
      };
    } else {
      state.currentDocumentId = makeId('document');
      state.documents.unshift({
        ...data, id: state.currentDocumentId, createdAt: now, updatedAt: now,
        issuerSnapshot: snapshotIssuer(getActiveCompany())
      });
    }

    state.documents.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const savedLocally = saveJSON(STORAGE.documents, state.documents);
    if (!savedLocally) {
      state.documents = previousDocuments;
      state.currentDocumentId = previousId;
      state.dirty = true;
      updateDraftStatus('No guardado · revisa el almacenamiento');
      showToast('No se ha guardado el documento. No cierres la página y vuelve a intentarlo.', 'error');
      return;
    }
    state.automaticNumber = null;
    recoverPdfDraft = false;
    clearPdfReturnRecovery();
    commitDocumentNumber(data.companyId, docNumber);
    if (savedLocally) {
      if (enrollEdited) cloudSync.enrollEditedDocument(state.currentDocumentId);
      notifyCloudChange();
      state.savedEditBaseline = documentChangeFingerprint(data);
      state.signatureEdited = false;
    }
    state.dirty = false;
    saveDraftNow();
    updateDraftStatus('Documento guardado');
    showToast('Documento guardado en este dispositivo.');
  }

  function setDocumentStorageIcon(element, value) {
    const stateName = ['synced','pending'].includes(value) ? value : 'local';
    const label = stateName === 'synced' ? 'Copia en nube confirmada' : stateName === 'pending'
      ? 'Copia local pendiente de sincronizar' : 'Guardado solo en este dispositivo';
    element.className = 'document-storage-icon document-storage-icon--' + stateName;
    element.title = label;
    element.setAttribute('aria-label', label);
    element.innerHTML = stateName === 'local'
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h7l2 2h9v11H3Z M3 7V5h7l2 2h7v2"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18h12a4.5 4.5 0 0 0 .5-9 6.3 6.3 0 0 0-12.3-.5A4.8 4.8 0 0 0 6 18Z"/>' + (stateName === 'pending' ? '<circle cx="18" cy="19" r="2" class="document-storage-dot"/>' : '') + '</svg>';
  }

  function groupVisibleDocuments(records, canView, labelFor) {
    const groups = new Map();
    for (const record of records.filter(canView)) {
      const id=record.companyId || '';
      if(!groups.has(id))groups.set(id,{id,name:labelFor(record),documents:[]});
      groups.get(id).documents.push(record);
    }
    return [...groups.values()].map(group=>({...group,documents:group.documents.sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))}))
      .sort((a,b)=>String(a.name).localeCompare(String(b.name),'es',{sensitivity:'base'}));
  }

  function compareDocuments(a,b,mode){
    const af=a.fields||{},bf=b.fields||{},recent=()=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||''));
    if(mode==='client')return String(af.clientName||af.clientCompany||'').localeCompare(String(bf.clientName||bf.clientCompany||''),'es',{sensitivity:'base',numeric:true})||recent();
    if(mode==='date-desc'||mode==='date-asc'){
      const valid=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v:'';const x=valid(af.documentDate),y=valid(bf.documentDate);
      if(!x||!y)return x?-1:y?1:recent();return (mode==='date-asc'?x.localeCompare(y):y.localeCompare(x))||recent();
    }return recent();
  }
  let historyGeneration=0,historyEntries=[],historyBusy=false,historyPoll=null;
  function renderDocumentsList() {
    historyGeneration++;historyEntries=[];historyBusy=false;
    const online=firmaAllowed(),signatureFilter=firmaEl('documentSignature');
    firmaEl('documentSignatureFilter').hidden=!online;firmaEl('refreshDocumentSignatures').hidden=!online;
    if(!online)signatureFilter.value='all';
    const filter=signatureFilter.value;
    firmaEl('documentSignatureStatus').hidden=true;
    firmaEl('documentsAll').textContent=state.documentListAll?'Por empresa':'Ver todos';firmaEl('documentsAll').setAttribute('aria-pressed',String(state.documentListAll));
    const query = normalizeSearch(els.documentSearch.value);
    firmaEl('filtersActive').hidden=!query&&filter==='all'&&firmaEl('documentSort').value==='modified';
    const companyNameFor = record => originalIssuer(record)?.name || state.companies.find(c=>c.id===record.companyId)?.name || 'Empresa eliminada';
    const groups=groupVisibleDocuments(state.documents,canViewDocumentRecord,companyNameFor);
    const visible=groups.flatMap(group=>group.documents);
    const activeGroup=groups.find(group=>group.id===state.documentFolderId);
    if(!activeGroup)state.documentFolderId=null;
    const folderView=!query&&!activeGroup&&!state.documentListAll&&filter==='all';
    els.documentsFolderNav.hidden=!activeGroup||!!query;
    els.documentsFolderName.textContent=activeGroup?.name||'';
    els.documentsList.classList.toggle('is-folders',folderView);
    const filtered = (query?visible:activeGroup?.documents||visible).filter(documentData => {
      const company = originalIssuer(documentData) || state.companies.find(item => item.id === documentData.companyId);
      const fields = documentData.fields || {};
      const searchable = [
        company?.name,
        fields.documentType,
        fields.documentNumber,
        fields.documentDate,
        fields.clientCompany,
        fields.clientName,
        fields.clientAddress,
        fields.clientCity,
        fields.clientPhone
      ].filter(Boolean).join(' ');
      return normalizeSearch(searchable).includes(query);
    });

    filtered.sort((a,b)=>compareDocuments(a,b,firmaEl('documentSort').value));
    els.documentsCount.textContent = folderView ? `${visible.length} ${visible.length===1?'documento':'documentos'}` : `${filtered.length} de ${visible.length}`;
    els.documentsList.replaceChildren();

    if (folderView && groups.length) {
      for(const group of groups){
        const tile=document.createElement('button');tile.type='button';tile.className='document-folder';tile.dataset.docFolder=group.id;
        const icon=document.createElement('span');icon.className='document-folder__icon';
        icon.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h7l2 2h9v11H3Z M3 7V5h7l2 2h7v2"/></svg>';
        const info=document.createElement('span');info.className='document-folder__info';
        const label=document.createElement('strong');label.textContent=group.name;
        const count=document.createElement('span');count.textContent=`${group.documents.length} ${group.documents.length===1?'documento':'documentos'}`;
        const arrow=document.createElement('span');arrow.className='document-folder__arrow';arrow.textContent='›';arrow.setAttribute('aria-hidden','true');
        info.append(label,count);tile.append(icon,info,arrow);els.documentsList.appendChild(tile);
      }
      return;
    }

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = '<strong>No hay documentos que mostrar</strong><span>Guarda una hoja o cambia la búsqueda.</span>';
      els.documentsList.appendChild(empty);
      return;
    }

    const firmaBadges=[];
    filtered.forEach(documentData => {
      const fields = documentData.fields || {};
      const company = originalIssuer(documentData) || state.companies.find(item => item.id === documentData.companyId);
      const card = document.createElement('article');
      card.className = 'document-card';
      card.dataset.documentId = documentData.id;

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'document-card__title';
      const strong = document.createElement('strong');
      strong.textContent = `${fields.documentType || 'Documento'}${fields.documentNumber ? ` n.º ${fields.documentNumber}` : ''}`;
      const client = document.createElement('span');
      client.textContent = fields.clientName || fields.clientCompany || 'Sin cliente';
      const status = document.createElement('span');
      status.className = 'document-storage-icon';
      status.setAttribute('role', 'img');
      setDocumentStorageIcon(status, 'local');
      Promise.resolve(cloudSync.documentStatus?.(documentData) ?? 'local').then(value => {
        if (status.isConnected) setDocumentStorageIcon(status, value);
      }).catch(() => {});
      title.append(status, strong, client);

      const meta = document.createElement('div');
      meta.className = 'document-card__meta';
      const modified = formatDateTime(documentData.updatedAt);
      [
        ['company', company?.name || 'Empresa eliminada'],
        ['date', formatDateForDisplay(fields.documentDate) || 'Sin fecha'],
        ['amount', formatCurrency(parseNumber(fields.grandTotalAmount))],
        ['modified', modified ? `Modificado ${modified}` : '']
      ].filter(([,text]) => Boolean(text)).forEach(([kind,text]) => {
        const span = document.createElement('span');
        span.className = 'document-card__meta-' + kind;
        span.textContent = text;
        meta.appendChild(span);
      });
      const firmaBadge=document.createElement('button');firmaBadge.type='button';firmaBadge.className='firma-history-badge';firmaBadge.hidden=true;firmaBadge.title='Consultar firma del cliente';meta.appendChild(firmaBadge);
      firmaBadge.addEventListener('click',()=>{if(!firmaAllowed()||!canViewDocumentRecord(documentData))return;openPdfChoice(documentData.id,firmaBadge,true);});
      if(filter!=='all')card.hidden=true;
      firmaBadges.push({record:documentData,badge:firmaBadge,card});
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'document-card__actions';
      actions.innerHTML = `
        <button type="button" data-doc-action="open">Recuperar</button>
        <button type="button" data-doc-action="pdf" aria-label="Generar PDF guardado" title="Generar PDF guardado"><svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6"/></svg>PDF</button>
        <button type="button" data-doc-action="duplicate">Duplicar</button>
        <button type="button" class="delete-doc" data-doc-action="delete">Eliminar</button>
      `;
      card.append(info, actions);
      els.documentsList.appendChild(card);
    });
    historyEntries=firmaBadges;void refreshHistorySignatures();
  }

  function handleDocumentListAction(event) {
    const folder=event.target.closest('[data-doc-folder]');
    if(folder){
      const id=folder.dataset.docFolder;
      if(state.documents.some(record=>(record.companyId||'')===id&&canViewDocumentRecord(record))){
        state.documentFolderId=id;state.documentListAll=false;els.documentSearch.value='';renderDocumentsList();
      }
      return;
    }
    const button = event.target.closest('[data-doc-action]');
    const card = event.target.closest('[data-document-id]');
    if (!button || !card) return;
    const id = card.dataset.documentId;
    const documentData = state.documents.find(item => item.id === id);
    if (!documentData || !canViewDocumentRecord(documentData)) {renderDocumentsList();return;}

    if (button.dataset.docAction === 'pdf') {
      openPdfChoice(id, button);
      return;
    }

    if (button.dataset.docAction === 'open') {
      if (!state.companies.some(company => company.id === documentData.companyId)) {
        showToast('La empresa de este documento fue eliminada. Crea de nuevo esa empresa antes de recuperarlo.', 'error');
        return;
      }
      if(!restorePrivateCloudDraft(documentData.id))hydrateDocument(documentData, documentData.id);
      closeModal(els.documentsModal);
      saveDraftNow();
      requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'smooth' }));
      showToast('Documento recuperado.');
    }

    if (button.dataset.docAction === 'duplicate') {
      if (!state.companies.some(company => company.id === documentData.companyId)) {
        showToast('No se puede duplicar: falta la empresa de la cabecera.', 'error');
        return;
      }
      const copy = structuredClone(documentData);
      const previousIssuer = originalIssuer(documentData);
      const currentIssuer = state.companies.find(company => company.id === documentData.companyId);
      if (previousIssuer && String(copy.fields.bankAccount || '').trim() === String(previousIssuer.iban || '').trim()) {
        copy.fields.bankAccount = currentIssuer?.iban || '';
      }
      delete copy.issuerSnapshot; // a duplicate is a new document with the current issuer
      copy.fields.documentNumber = '';
      // Una copia es un documento nuevo, nunca hereda el consentimiento ni las firmas.
      copy.signatures = { clientSignature: '', technicianSignature: '' };
      Object.assign(copy.fields, { waivesEstimate: false, repairAccepted: false, acceptedEstimateNumber: '' });
      copy.updatedAt = new Date().toISOString();
      hydrateDocument(copy, null);
      closeModal(els.documentsModal);
      markDirty();
      requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'smooth' }));
      showToast('Copia preparada. Cambia el número y pulsa Guardar.');
    }

    if (button.dataset.docAction === 'delete') {
      const label = `${documentData.fields?.documentType || 'documento'} ${documentData.fields?.documentNumber || ''}`.trim();
      if (!confirm(`¿Eliminar ${label}?`)) return;
      if (!canDeleteInCloud('document', documentData)) return;
      state.documents = state.documents.filter(item => item.id !== id);
      if (saveJSON(STORAGE.documents, state.documents)) notifyCloudChange();
      if (state.currentDocumentId === id) state.currentDocumentId = null;
      renderDocumentsList();
      showToast('Documento eliminado.');
    }
  }

  function hasMeaningfulData() {
    const data = serializeDocument();
    const ignored = new Set(['documentType', 'vatPercent', 'subtotalAmount', 'grandTotalAmount']);
    const fieldsHaveData = Object.entries(data.fields).some(([key, value]) => {
      if (ignored.has(key)) return false;
      return typeof value === 'boolean' ? value : String(value || '').trim() !== '';
    });
    const itemsHaveData = data.items.some(item => [item.qty, item.concept, item.price, item.amount].some(value => String(value || '').trim()));
    return fieldsHaveData || itemsHaveData || Boolean(data.signatures.clientSignature || data.signatures.technicianSignature);
  }

  function markDirty() {
    state.dirty = true;
    updateDraftStatus();
    clearTimeout(state.draftTimer);
    state.draftTimer = setTimeout(saveDraftNow, 450);
  }

  function saveDraftNow() {
    clearTimeout(state.draftTimer);
    state.draftTimer = null;
    const data = serializeDocument();
    saveJSON(STORAGE.draft, data);
    updateDraftStatus(state.currentDocumentId ? undefined : 'Borrador guardado automáticamente');
  }

  function updateDraftStatus(message) {
    if (message) {
      els.draftStatus.textContent = message;
      return;
    }
    if (state.currentDocumentId) {
      els.draftStatus.textContent = state.dirty ? 'Documento modificado · pendiente de Guardar' : 'Documento guardado';
    } else {
      els.draftStatus.textContent = state.dirty ? 'Borrador sin guardar como documento' : 'Borrador nuevo';
    }
  }

  // Opt-in remote authorization; PDF normal and the historical signature fields
  // remain untouched. Evidence is associated with a frozen document version.
  let firmaChoice=null, firmaGeneration=0, firmaBusy=false, firmaPoll=null, firmaNewLink='', firmaRetry=null, firmaLinkId=null, firmaRefreshing=false, firmaShowDetails=false;
  const firmaEl=id=>document.getElementById(id);
  const F=()=>window.ParteFirma;
  function firmaRecord(){
    const id=firmaChoice?.id || state.currentDocumentId;
    if(!firmaChoice?.id&&state.dirty)return null;
    const record=state.documents.find(d=>d.id===id);
    return record&&canViewDocumentRecord(record)?record:null;
  }
  function firmaCompany(record){return originalIssuer(record)||state.companies.find(c=>c.id===record.companyId);}
  async function firmaVersion(record,company){return F().digest(window.ParteCloudCore.canonical({record,company}));}
  function firmaMessage(s){firmaEl('firmaOwnerStatus').textContent=s||'';}
  function clearFirmaLink(){firmaNewLink='';firmaLinkId=null;firmaEl('firmaLink').value='';firmaEl('firmaSharePanel').hidden=true;firmaEl('firmaLinkDetails').open=false;}
  function firmaHelp(s){firmaEl('firmaOwnerHelp').textContent=s;}
  function firmaStatus(kind,s){firmaEl('firmaOwnerStatus').dataset.state=kind;firmaMessage(s);}
  function firmaActive(gen){return firmaGeneration===gen&&firmaEl('pdfChoiceModal').classList.contains('is-open');}
  function firmaAllowed(){return typeof cloudSync.signatureRpc==='function'&&Boolean(F())&&Boolean(cloudSync.signatureAvailable?.());}
  // Owner-only notifications are separate from signature evidence and sync across devices.
  let alertsGeneration=0,alertsBusy=false,alertsAction=false,alertsLastCheck=0,alertsRows=[],alertsTotal=0,alertsError=false;
  function resetFirmaAlerts(){
    alertsGeneration++;alertsBusy=false;alertsAction=false;alertsLastCheck=0;alertsRows=[];alertsTotal=0;alertsError=false;
    renderFirmaAlerts();
  }
  function renderFirmaAlerts(){
    const badge=firmaEl('firmaAlertsBadge'),panel=firmaEl('firmaAlertsPanel'),status=firmaEl('firmaAlertsStatus'),list=firmaEl('firmaAlertsList');
    const active=firmaAllowed(),count=active&&!alertsError?alertsTotal:0;
    badge.hidden=!count;badge.textContent=count>99?'99+':count?String(count):'';
    els.documentsBtn.setAttribute('aria-label',count?'Mis documentos, '+count+(count===1?' firma nueva':' firmas nuevas'):'Mis documentos');
    panel.hidden=!active||(!count&&!alertsError);status.textContent=alertsError?'No se pudieron comprobar las firmas nuevas. Pulsa Actualizar firmas.':count===1?'1 firma nueva sin revisar':count+' firmas nuevas sin revisar';
    list.replaceChildren();if(panel.hidden||alertsError)return;
    for(const row of alertsRows){
      const item=document.createElement('article');item.className='firma-alert-row';
      const info=document.createElement('div'),title=document.createElement('strong'),date=document.createElement('span');
      title.textContent=row.document_type+' n.º '+row.document_number;date.textContent='Firmado · '+F().time(row.accepted_at);info.append(title,date);
      const actions=document.createElement('div');actions.className='firma-alert-actions';
      const get=firmaButton('Descargar firmado',()=>void performFirmaAlert(row.id,false));
      const seen=firmaButton('Marcar revisado',()=>void performFirmaAlert(row.id,true));
      get.disabled=seen.disabled=alertsAction;actions.append(get,seen);item.append(info,actions);list.append(item);
    }
    if(count>alertsRows.length){const more=document.createElement('p');more.className='firma-alert-more';more.textContent='Hay más firmas por revisar. Aparecerán al revisar las anteriores.';list.append(more);}
  }
  async function refreshFirmaAlerts(force=false){
    if(!firmaAllowed()){resetFirmaAlerts();return;}
    if(document.hidden||alertsBusy||alertsAction||(!force&&Date.now()-alertsLastCheck<30000))return;
    const generation=alertsGeneration;alertsBusy=true;alertsLastCheck=Date.now();
    try{
      const data=await cloudSync.signatureRpc('alerts',{});
      if(generation!==alertsGeneration||!firmaAllowed())return;
      if(!data||!Number.isSafeInteger(data.count)||data.count<0||!Array.isArray(data.items)||data.items.length!==Math.min(20,data.count)||!data.items.every(r=>typeof r.id==='string'&&typeof r.document_type==='string'&&typeof r.document_number==='string'&&typeof r.accepted_at==='string'&&Number.isFinite(Date.parse(r.accepted_at))))throw Error('Avisos no disponibles');
      alertsRows=data.items;alertsTotal=data.count;alertsError=false;
    }catch(_){if(generation===alertsGeneration&&firmaAllowed()){alertsError=true;alertsRows=[];alertsTotal=0;}}
    finally{if(generation===alertsGeneration){alertsBusy=false;renderFirmaAlerts();}}
  }
  async function performFirmaAlert(id,mark){
    if(!firmaAllowed()||alertsAction||!alertsRows.some(x=>x.id===id))return;
    const generation=++alertsGeneration;alertsBusy=false;alertsAction=true;
    for(const button of firmaEl('firmaAlertsList').querySelectorAll('button'))button.disabled=true;
    try{
      if(mark){
        const result=await cloudSync.signatureRpc('read_alert',{p_id:id});
        if(generation!==alertsGeneration||!firmaAllowed())return;
        if(result!==true)throw Error('No se pudo marcar la firma como revisada.');
        alertsRows=alertsRows.filter(x=>x.id!==id);alertsTotal=Math.max(0,alertsTotal-1);
        showToast('Firma marcada como revisada.');
      }else{
        const detail=await cloudSync.signatureRpc('get',{p_id:id});
        if(generation!==alertsGeneration||!firmaAllowed())return;
        if(!detail||detail.id!==id||detail.status!=='accepted')throw Error('La firma ya no está disponible.');
        const bytes=await F().signedPdf(detail);
        if(generation!==alertsGeneration||!firmaAllowed())return;
        F().download(bytes,F().fileName(detail,true));
      }
    }catch(e){if(generation===alertsGeneration&&firmaAllowed())showToast(e.message||'No se pudo completar la operación.','error');}
    finally{if(generation===alertsGeneration){alertsAction=false;renderFirmaAlerts();void refreshFirmaAlerts(true);}}
  }
  function bindFirmaAlerts(){
    window.addEventListener('focus',()=>void refreshFirmaAlerts());
    window.addEventListener('online',()=>void refreshFirmaAlerts(true));
    window.addEventListener('offline',resetFirmaAlerts);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshFirmaAlerts();});
    setInterval(()=>void refreshFirmaAlerts(),60000);
  }
  function selectPdfChoice(choice){
    firmaEl('pdfChoiceNormal').setAttribute('aria-pressed',String(choice==='normal'));
    firmaEl('pdfChoiceSign').setAttribute('aria-pressed',String(choice==='sign'));
  }
  function hideFirmaChoice(notify=false){
    const wasOpen=!firmaEl('firmaOwnerPanel').hidden;
    clearInterval(firmaPoll);firmaGeneration++;clearFirmaLink();firmaRetry=null;firmaRefreshing=false;
    firmaShowDetails=false;firmaEl('pdfChoiceTitle').textContent='Generar PDF';firmaEl('pdfChoiceSign').hidden=true;firmaEl('pdfChoiceOptions').hidden=false;firmaEl('pdfChoiceOptions').classList.add('firma-single');
    firmaEl('firmaOwnerPanel').hidden=true;firmaEl('firmaSharePanel').hidden=true;
    firmaEl('firmaLink').value='';firmaEl('firmaHistory').replaceChildren();firmaMessage('');
    selectPdfChoice(null);
    if(notify&&wasOpen)showToast('La firma remota necesita una sesión activa de Nube. Puedes seguir generando el PDF normal.','error');
  }
  function showFirmaError(error,gen=firmaGeneration){
    if(!firmaActive(gen))return;
    if(error?.code==='PARTE_FIRMA_LOGIN'||!firmaAllowed()){
      hideFirmaChoice(true);return;
    }
    firmaMessage(error?.message||'No se pudo completar la solicitud de firma.');
  }
  function openPdfChoice(id=null,button=null,preferSignature=false){
    if(state.exportingPdf||historyPdfInProgress||firmaBusy)return;
    const row=id?state.documents.find(d=>d.id===id):null;
    if(id&&!canViewDocumentRecord(row)){showToast('No se puede abrir este documento.','error');return;}
    // No Nube session (or no internet): original PDF workflow, no remote option.
    if(!firmaAllowed()){
      if(id)void exportSavedDocumentPdf(id,button);else void exportPdf();
      return;
    }
    firmaEl('pdfChoiceTitle').textContent='Generar PDF';firmaEl('pdfChoiceSign').hidden=false;firmaEl('pdfChoiceOptions').hidden=false;firmaEl('pdfChoiceOptions').classList.remove('firma-single');selectPdfChoice(null);
    firmaChoice={id,button};firmaGeneration++;clearFirmaLink();firmaRetry=null;firmaRefreshing=false;firmaShowDetails=preferSignature;
    clearInterval(firmaPoll);firmaEl('firmaCreate').hidden=false;firmaEl('firmaCreate').disabled=true;firmaEl('firmaRefresh').hidden=true;firmaEl('firmaIssueNotice').hidden=true;firmaEl('firmaOwnerPanel').hidden=true;firmaEl('firmaSharePanel').hidden=true;firmaEl('firmaLink').value='';firmaEl('firmaHistory').replaceChildren();firmaMessage('');
    const fields=row?.fields||serializeDocument().fields;
    firmaEl('pdfChoiceLabel').textContent=[fields.documentType,fields.documentNumber].filter(Boolean).join(' · ');
    const record=firmaRecord();
    // A saved, unedited version must be checked before offering a new signature.
    if(record){
      firmaEl('pdfChoiceOptions').hidden=true;firmaEl('firmaOwnerPanel').hidden=false;
      firmaEl('firmaCreate').hidden=true;firmaStatus('loading','Consultando estado…');firmaHelp('');
    }
    openModal(firmaEl('pdfChoiceModal'));
    if(record){void refreshFirma();firmaPoll=setInterval(()=>{if(!firmaEl('pdfChoiceModal').classList.contains('is-open')){clearInterval(firmaPoll);return;}void refreshFirma();},15000);}
  }
  async function refreshHistorySignatures(){
    if(historyBusy||!firmaAllowed()||!historyEntries.length)return;
    const generation=historyGeneration,entries=historyEntries.slice(),filter=firmaEl('documentSignature').value,status=firmaEl('documentSignatureStatus');
    historyBusy=true;status.hidden=false;status.textContent='Comprobando firmas…';
    const valid=()=>generation===historyGeneration&&firmaAllowed();let shown=0,failed=false;
    try{
      for(let offset=0;offset<entries.length;offset+=100){
        const group=entries.slice(offset,offset+100),rows=await cloudSync.signatureRpc('status',{p_document_ids:group.map(x=>x.record.id)});
        if(!valid())return;if(!Array.isArray(rows))throw Error('No se pudo consultar la firma.');
        for(const entry of group){
          if(!valid())return;if(!entry.badge.isConnected||!canViewDocumentRecord(entry.record))continue;
          const result=rows.find(r=>r.document_id===entry.record.id);let category='none';
          if(result){const company=firmaCompany(entry.record);if(!company){category='unknown';}else{
            const same=result.document_version===await firmaVersion(entry.record,company);if(!valid())return;
            category=same?result.status:'old';entry.badge.textContent=(result.status==='accepted'?'✓ Firmado · '+F().time(result.accepted_at):'Pendiente de firma')+(same?'':' · versión anterior');
            entry.badge.hidden=false;entry.badge.dataset.status=category;entry.badge.textContent+=' · Ver firma ›';
          }}else{entry.badge.hidden=true;entry.badge.textContent='';delete entry.badge.dataset.status;}
          if(category==='unknown'){entry.badge.hidden=true;entry.badge.textContent='';}
          entry.card.hidden=filter!=='all'&&category!==filter;if(!entry.card.hidden)shown++;
        }
      }
    }catch(_){failed=true;if(valid()){for(const entry of entries){entry.badge.hidden=true;entry.badge.textContent='';delete entry.badge.dataset.status;entry.card.hidden=filter!=='all';}shown=filter==='all'?entries.length:0;}}
    finally{if(generation===historyGeneration){historyBusy=false;if(!valid())return;
      status.hidden=false;status.textContent=failed?'No se pudieron comprobar todas las firmas. Pulsa Actualizar firmas.':filter!=='all'&&!shown?'No hay documentos con ese estado.': 'Firmas actualizadas · '+new Intl.DateTimeFormat('es-ES',{hour:'2-digit',minute:'2-digit'}).format(new Date());
      if(filter!=='all')els.documentsCount.textContent=`${shown} de ${entries.length}`;
    }}
  }
  function firmaButton(text,fn){
    const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',fn);return b;
  }
  async function refreshFirma(gen=firmaGeneration){
    if(!firmaActive(gen)||firmaEl('firmaOwnerPanel').hidden||firmaBusy||firmaRefreshing)return;
    const record=firmaRecord(),create=firmaEl('firmaCreate'),refresh=firmaEl('firmaRefresh');
    if(!firmaAllowed()){hideFirmaChoice(true);return;}
    refresh.hidden=true;create.disabled=true;
    if(!record){clearFirmaLink();firmaStatus('new','Documento pendiente de guardar');firmaHelp('Guarda esta versión para preparar un enlace de firma.');create.hidden=false;create.textContent='Guardar y preparar enlace';create.disabled=false;return;}
    if(record.signatures?.clientSignature||record.fields?.repairAccepted){clearFirmaLink();firmaEl('pdfChoiceTitle').textContent='Documento con firma presencial';firmaEl('pdfChoiceOptions').hidden=false;firmaEl('pdfChoiceOptions').classList.add('firma-single');firmaEl('pdfChoiceSign').hidden=true;firmaStatus('accepted','Este documento ya tiene una firma presencial');firmaHelp('Descarga la copia del documento.');create.hidden=true;return;}
    firmaRefreshing=true;
    if(!firmaEl('firmaOwnerStatus').textContent)firmaStatus('loading','Consultando estado de firma…');
    try{
      const company=firmaCompany(record);if(!company)throw Error('Falta la empresa original.');
      const version=await firmaVersion(record,company),rows=await cloudSync.signatureRpc('list',{p_document_id:record.id});
      if(!firmaActive(gen)||!firmaRecord()||firmaRecord().id!==record.id||firmaBusy)return;
      if(!Array.isArray(rows))throw Error('No se pudo consultar la firma.');
      const list=firmaEl('firmaHistory'),previousOpen=!!list.querySelector('.firma-previous-versions')?.open;list.replaceChildren();
      const latest=firmaRecord(),latestCompany=latest&&firmaCompany(latest);
      if(!latestCompany||await firmaVersion(latest,latestCompany)!==version)throw Error('El documento cambió. Vuelve a consultar su estado.');
      if(!firmaActive(gen)||!firmaAllowed())return;
      const accepted=rows.find(r=>r.document_version===version&&r.status==='accepted');
      firmaEl('pdfChoiceOptions').hidden=!!accepted;firmaEl('pdfChoiceTitle').textContent=accepted?'Documento firmado':'Generar PDF';
      firmaEl('pdfChoiceOptions').classList.remove('firma-single');firmaEl('pdfChoiceSign').hidden=false;
      if(accepted){firmaShowDetails=true;selectPdfChoice(null);}
      if(!accepted&&!firmaShowDetails){firmaEl('firmaOwnerPanel').hidden=true;return;}
      if(!accepted)selectPdfChoice('sign');
      const pending=rows.find(r=>r.document_version===version&&r.status==='pending');
      const active=rows.find(r=>r.status==='pending');
      if(firmaLinkId&&(!pending||pending.id!==firmaLinkId||accepted))clearFirmaLink();
      const canShare=!!firmaNewLink&&!!pending&&pending.id===firmaLinkId;firmaEl('firmaSharePanel').hidden=!canShare;
      create.hidden=!!accepted||canShare;create.disabled=!!accepted||canShare;
      if(accepted){firmaStatus('accepted','✓ Autorizado · '+F().time(accepted.accepted_at));firmaHelp('El cliente ha firmado esta versión. Descarga el documento firmado.');}
      else if(pending){firmaStatus('pending','Pendiente de firma');firmaHelp(canShare?'El enlace está preparado. Compártelo con el cliente.':'Hay un enlace activo. Si necesitas otro, el anterior dejará de funcionar.');create.textContent='Sustituir enlace';}
      else if(active){firmaStatus('old','Esta versión todavía no está firmada');firmaHelp('Hay un enlace pendiente de una versión anterior. Si preparas uno nuevo, ese enlace se anulará.');create.textContent='Preparar nuevo enlace';}
      else{firmaStatus('new','Esta versión todavía no está firmada');firmaHelp('El cliente podrá revisar y firmar una copia de este documento sin iniciar sesión.');create.textContent='Preparar enlace para el cliente';}
      const activeRows=rows.filter(r=>r.status==='accepted'||r.status==='pending');
      const previousGroup=document.createElement('details');previousGroup.className='firma-previous-versions';previousGroup.open=previousOpen;
      const previousSummary=document.createElement('summary');previousSummary.textContent='Versiones anteriores';previousGroup.append(previousSummary);
      const oldRows=accepted?activeRows.filter(r=>r.id!==accepted.id):[];
      for(const row of accepted?[accepted,...oldRows]:activeRows){
        const section=document.createElement('div');section.className='firma-history-row';section.dataset.status=row.status;const caption=document.createElement('strong');
        caption.textContent=row.document_version===version?(row.status==='accepted'?'Copias del documento':'Enlace activo hasta '+F().time(row.expires_at)):F().statusLabel(row.status)+' · versión anterior · '+F().time(row.accepted_at||row.created_at);section.append(caption);
        if(row.status==='accepted'){const signed=firmaButton('PDF autorizado',()=>void downloadFirma(row.id,true,gen));signed.className='firma-download-signed';signed.textContent='Descargar firmado';signed.setAttribute('aria-label','PDF autorizado');section.append(signed,firmaButton('Descargar original',()=>void downloadFirma(row.id,false,gen)));}
        else section.append(firmaButton('Anular enlace',async()=>{if(!firmaActive(gen)||firmaBusy||!confirm('¿Anular este enlace sin firmar? El cliente ya no podrá usarlo.'))return;
          firmaBusy=true;
          try{const canceled=await cloudSync.signatureRpc('cancel',{p_id:row.id});if(!canceled){showToast('El enlace ya no está pendiente. Comprueba su estado.','error');return;}clearFirmaLink();}catch(e){showToast(e.message,'error');}finally{firmaBusy=false;await refreshFirma(gen);}
        }));
        (accepted&&row.id!==accepted.id?previousGroup:list).append(section);
      }
      if(oldRows.length)list.append(previousGroup);
    }catch(error){if(firmaActive(gen)){create.hidden=true;create.disabled=true;refresh.hidden=false;firmaEl('firmaSharePanel').hidden=true;firmaEl('pdfChoiceOptions').hidden=false;firmaEl('pdfChoiceOptions').classList.add('firma-single');firmaEl('pdfChoiceSign').hidden=true;firmaEl('pdfChoiceTitle').textContent='Generar PDF';firmaHelp('Puedes descargar el PDF normal o volver a comprobar la firma.');showFirmaError(error,gen);}}
    finally{if(gen===firmaGeneration)firmaRefreshing=false;}
  }
  async function downloadFirma(id,signed,gen){
    if(firmaBusy||!firmaActive(gen))return;
    firmaBusy=true;
    try{const detail=await cloudSync.signatureRpc('get',{p_id:id});if(!detail||!firmaActive(gen))throw Error('No está disponible.');
      const bytes=signed?await F().signedPdf(detail):await F().checkPdf(detail);
      if(!firmaActive(gen))return;
      F().download(bytes,F().fileName(detail,signed));
    }catch(e){showToast(e.message||'No se pudo descargar el PDF.','error');}
    finally{firmaBusy=false;}
  }
  async function issueFirma(){
    if(firmaBusy||firmaRefreshing||!firmaAllowed())return;
    const gen=firmaGeneration,create=firmaEl('firmaCreate');
    if(create.hidden||create.disabled)return;
    firmaBusy=true;create.disabled=true;firmaEl('firmaIssueNotice').hidden=true;
    try{
      if(!firmaRecord()&&!firmaChoice?.id){saveCurrentDocument();}
      const record=firmaRecord();
      if(!record||!record.fields?.documentNumber||!record.fields?.documentType)throw Error('Guarda un documento con número antes de solicitar firma.');
      if(record.signatures?.clientSignature||record.fields?.repairAccepted)throw Error('Este documento ya tiene firma o aceptación presencial.');
      const company=firmaCompany(record);if(!company)throw Error('Falta la empresa original.');
      const version=await firmaVersion(record,company);
      const existing=await cloudSync.signatureRpc('list',{p_document_id:record.id});
      if(!Array.isArray(existing)||!firmaActive(gen))throw Error('No se pudo comprobar el estado de firma.');
      if(existing.some(row=>row.document_version===version&&row.status==='accepted')){firmaStatus('accepted','Esta versión ya está firmada');return;}
      if(existing.some(row=>row.status==='pending')&&!confirm('Hay un enlace pendiente. Si continúas, el enlace anterior dejará de funcionar. ¿Preparar otro enlace?'))return;
      let retry=firmaRetry;
      if(!retry||retry.version!==version||retry.id!==record.id){
        const copy=structuredClone(record);
        if(!originalIssuer(copy))copy.fields._legacyVatAmount=parseLegacyNumber(copy.fields.subtotalAmount)*parseLegacyNumber(copy.fields.vatPercent)/100;
        if(!window.jspdf?.jsPDF)throw Error('No se pudo cargar el PDF.');
        const doc=new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true});
        await buildVectorPdf(doc,copy,structuredClone(company));
        const bytes=new Uint8Array(doc.output('arraybuffer'));
        if(bytes.length>F().MAX_PDF)throw Error('Este PDF supera 4 MB. Reduce el tamaño del logo y vuelve a guardar.');
        if(!firmaActive(gen)||!canViewDocumentRecord(record)||!firmaRecord()||firmaRecord().id!==record.id||await firmaVersion(firmaRecord(),firmaCompany(firmaRecord()))!==version)throw Error('El documento cambió. Vuelve a abrir la solicitud.');
        const raw=F().token(),hash=await F().digest(raw);
        retry={id:record.id,version,raw,params:{p_document_id:record.id,p_version:version,p_type:record.fields.documentType,p_number:record.fields.documentNumber,p_token_hash:hash,p_pdf:F().to64(bytes)},pdfHash:await F().digest(bytes)};
        firmaRetry=retry;
      }
      firmaMessage('Generando enlace privado…');
      const result=await cloudSync.signatureRpc('issue',retry.params);
      if(!result||result.pdf_hash!==retry.pdfHash||result.document_version!==version||result.status!=='pending')throw Error('No se confirmó el enlace. Revisa el estado.');
      if(!firmaActive(gen))return;
      firmaNewLink=F().link(retry.raw);firmaLinkId=result.id;firmaRetry=null;
      firmaEl('firmaLink').value=firmaNewLink;firmaEl('firmaSharePanel').hidden=false;
      firmaMessage('Pendiente de firma. Copia o comparte el enlace privado.');
    }catch(e){if(firmaActive(gen)){firmaEl('firmaIssueNotice').hidden=false;firmaEl('firmaIssueNotice').textContent=e?.message||'No se pudo preparar el enlace. Vuelve a intentarlo.';showFirmaError(e,gen);}}
    finally{firmaBusy=false;if(firmaActive(gen))await refreshFirma(gen);}
  }
  function bindSignatureChoice(){
    firmaEl('pdfChoiceNormal').addEventListener('click',()=>{
      if(firmaBusy||firmaEl('pdfChoiceOptions').hidden)return;selectPdfChoice('normal');const target=firmaChoice;closeModal(firmaEl('pdfChoiceModal'));
      if(target?.id)void exportSavedDocumentPdf(target.id,target.button);else void exportPdf();
    });
    firmaEl('firmaRefresh').addEventListener('click',()=>void refreshFirma());
    firmaEl('pdfChoiceSign').addEventListener('click',()=>{
      if(!firmaAllowed()){hideFirmaChoice(true);return;}
      if(firmaEl('pdfChoiceOptions').hidden||firmaEl('pdfChoiceSign').hidden)return;firmaShowDetails=true;selectPdfChoice('sign');firmaEl('firmaOwnerPanel').hidden=false;clearInterval(firmaPoll);void refreshFirma();
      firmaPoll=setInterval(()=>{if(!firmaEl('pdfChoiceModal').classList.contains('is-open')){clearInterval(firmaPoll);return;}void refreshFirma();},15000);
    });
    window.addEventListener('offline',()=>{if(firmaEl('pdfChoiceModal').classList.contains('is-open'))hideFirmaChoice(true);});
    firmaEl('firmaCreate').addEventListener('click',()=>void issueFirma());
    firmaEl('firmaCopy').addEventListener('click',async()=>{if(!firmaNewLink)return;try{await navigator.clipboard.writeText(firmaNewLink);showToast('Enlace copiado.');}catch(_){firmaEl('firmaLinkDetails').open=true;firmaEl('firmaLink').select();showToast('Selecciona y copia el enlace.');}});
    firmaEl('firmaShareLink').addEventListener('click',async()=>{if(!firmaNewLink)return;try{if(navigator.share){await navigator.share({text:'Te envío el documento para revisar, aceptar y firmar.',url:firmaNewLink});}
      else {await navigator.clipboard.writeText(firmaNewLink);showToast('Enlace copiado. Pégalo en WhatsApp.');}}catch(e){if(e.name!=='AbortError'){firmaEl('firmaLinkDetails').open=true;firmaEl('firmaLink').select();showToast('Copia el enlace y envíalo a tu cliente.');}}});
  }

  // History export is deliberately independent of the live editor and its draft/identity.
  async function exportSavedDocumentPdf(id, button) {
    if (historyPdfInProgress || state.exportingPdf) return;
    const record = state.documents.find(item => item.id === id);
    if (!record || !canViewDocumentRecord(record)) {
      showToast('No se puede abrir este documento.', 'error');
      return;
    }
    const data = structuredClone(record);
    const snapshot = originalIssuer(data);
    const company = snapshot || state.companies.find(item => item.id === data.companyId);
    if (!company) {
      showToast('No se puede generar el PDF: falta la empresa original.', 'error');
      return;
    }
    if (!snapshot) {
      data.fields._legacyVatAmount = parseLegacyNumber(data.fields.subtotalAmount) * parseLegacyNumber(data.fields.vatPercent) / 100;
    }
    historyPdfInProgress = true;
    button.disabled = true;
    button.setAttribute('aria-busy','true');
    try {
      if (!window.jspdf?.jsPDF) throw Error('No se cargó jsPDF');
      const doc = new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true});
      if (typeof doc.autoTable !== 'function') throw Error('No se cargó AutoTable');
      await buildVectorPdf(doc,data,structuredClone(company));
      const latest = state.documents.find(item => item.id === id);
      if (!latest || !canViewDocumentRecord(latest)) throw Error('El documento ya no está disponible.');
      const filename = [data.fields.documentType || 'documento',company.name || 'empresa',
        data.fields.documentNumber ? 'n-'+data.fields.documentNumber : '',data.fields.documentDate || new Date().toISOString().slice(0,10)]
        .filter(Boolean).map(slugify).join('_')+'.pdf';
      const isAppleTouch = /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (isAppleTouch || window.matchMedia('(max-width: 760px)').matches) {
        const blob = doc.output('blob');
        const nextUrl = URL.createObjectURL(blob);
        pdfFile = typeof File === 'function' ? new File([blob],filename,{type:'application/pdf'}) : null;
        pdfShare.hidden = !(pdfFile && navigator.share && navigator.canShare?.({files:[pdfFile]}));
        document.getElementById('pdfDocumentLabel').textContent = [data.fields.documentType,data.fields.documentNumber].filter(Boolean).join(' · ');
        pdfDownload.download = filename;
        pdfDownload.href = nextUrl;
        if (pdfUrl) URL.revokeObjectURL(pdfUrl);
        pdfUrl = nextUrl;
        pdfSourceId = id;
        pdfLink.href = pdfUrl;
        closeModal(els.documentsModal);
        openModal(pdfModal);
      } else {
        doc.save(filename);
        showToast('PDF generado correctamente.');
      }
    } catch(error) {
      console.error(error);
      showToast('No se pudo generar el PDF: '+(error?.message || 'inténtalo de nuevo'), 'error');
    } finally {
      historyPdfInProgress = false;
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  async function exportPdf() {
    if (!currentDocumentAccessible()) { showToast('Inicia sesión para exportar este documento.','error');return; }
    if (state.exportingPdf || historyPdfInProgress) return;
    const savedVersion = state.currentDocumentId && !state.dirty
      ? state.documents.find(item => item.id === state.currentDocumentId && item.companyId === state.activeCompanyId) : null;
    // An unchanged saved document is re-exported exactly as saved, not recalculated
    // with a newer decimal rule or an updated issuer profile.
    if (!savedVersion && !validateNumericFields(true)) return;
    const numberField = els.documentForm.querySelector('[name="documentNumber"]');
    const dateField = els.documentForm.querySelector('[name="documentDate"]');
    const identitySnapshot = {
      number: numberField?.value ?? '',
      date: dateField?.value ?? '',
      currentDocumentId: state.currentDocumentId,
      dirty: state.dirty
    };
    state.exportingPdf = true;
    state.automaticNumber = null;
    if (!savedVersion) {
      [...els.itemsBody.querySelectorAll('tr')].forEach(row => {
        const price = row.querySelector('[data-field="price"]')?.value?.trim() || '';
        const amount = row.querySelector('[data-field="amount"]')?.value?.trim() || '';
        if (price && !amount) recalculateLine(row, true);
      });
      formatAllMoneyFields();
      calculateTotals();
    }

    const label = els.pdfBtn.querySelector('span');
    const originalText = label?.textContent || 'PDF';
    els.pdfBtn.disabled = true;
    if (label) label.textContent = 'Generando…';
    try {
      if (!window.jspdf?.jsPDF) throw new Error('No se cargó jsPDF');
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'a4', compress:true });
      if (typeof doc.autoTable !== 'function') throw new Error('No se cargó AutoTable');
      const data = savedVersion ? structuredClone(savedVersion) : serializeDocument();
      if (savedVersion && !originalIssuer(savedVersion)) {
        // Pre-snapshot documents may have been calculated with the old number parser.
        // Preserve their stored amounts and historical VAT display when re-exported.
        data.fields._legacyVatAmount = parseLegacyNumber(data.fields.subtotalAmount) * parseLegacyNumber(data.fields.vatPercent) / 100;
      }
      const company = getDocumentCompany();
      await buildVectorPdf(doc, data, company);
      if (!currentDocumentAccessible(identitySnapshot.currentDocumentId)) throw Error('La sesión ha terminado. Inicia sesión para exportar este documento.');
      const filename = [data.fields.documentType || 'documento', company?.name || 'empresa', data.fields.documentNumber ? `n-${data.fields.documentNumber}` : '', data.fields.documentDate || new Date().toISOString().slice(0,10)].filter(Boolean).map(slugify).join('_') + '.pdf';
      recoverPdfDraft = true;
      savePdfReturnRecovery();
      const isAppleTouch = /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (isAppleTouch || window.matchMedia('(max-width: 760px)').matches) {
        const blob = doc.output('blob');
        const nextUrl = URL.createObjectURL(blob);
        pdfFile = typeof File === 'function' ? new File([blob], filename, { type: 'application/pdf' }) : null;
        pdfShare.hidden = !(pdfFile && navigator.share && navigator.canShare?.({ files: [pdfFile] }));
        document.getElementById('pdfDocumentLabel').textContent = [data.fields.documentType, data.fields.documentNumber].filter(Boolean).join(' · ');
        pdfDownload.download = filename;
        pdfDownload.href = nextUrl;
        if (pdfUrl) URL.revokeObjectURL(pdfUrl);
        pdfUrl = nextUrl;
        pdfSourceId=identitySnapshot.currentDocumentId;
        pdfLink.href = pdfUrl;
        openModal(pdfModal);
      } else {
        doc.save(filename);
        showToast('PDF generado correctamente.');
      }
    } catch (error) {
      console.error(error);
      showToast(`No se pudo generar el PDF${error?.message ? ': ' + error.message : ''}`, 'error');
     } finally {
      // iOS can fire input/change while returning from the native PDF/download view.
      // Restore the document identity explicitly so PDF generation is side-effect free.
      if (currentDocumentAccessible(identitySnapshot.currentDocumentId)) {
        if (numberField) numberField.value = identitySnapshot.number;
        if (dateField) dateField.value = identitySnapshot.date;
        state.currentDocumentId = identitySnapshot.currentDocumentId;
        state.dirty = identitySnapshot.dirty;
      }
      state.exportingPdf = false;
      clearTimeout(state.draftTimer);
      state.draftTimer = null;
      saveJSON(STORAGE.draft, serializeDocument());
      updateDraftStatus();
      els.pdfBtn.disabled = false;
      if (label) label.textContent = originalText;
    }
  }

  const VPDF = {
    w:210, h:297, m:7,
    ink:[28,36,31], muted:[92,105,97], line:[187,199,191],
    green:[39,132,78], greenSoft:[237,247,241], head:[246,248,246]
  };
  const vContentW = () => VPDF.w - 2 * VPDF.m;

  function vBox(doc,x,y,w,h,fill=null){
    doc.setDrawColor(...VPDF.line); doc.setLineWidth(.22);
    if(fill){doc.setFillColor(...fill);doc.rect(x,y,w,h,'FD');} else doc.rect(x,y,w,h);
  }
  function vLabel(doc,text,x,y){doc.setFont('helvetica','bold');doc.setFontSize(6.2);doc.setTextColor(...VPDF.muted);doc.text(String(text).toUpperCase(),x,y);}
  function vText(doc,text,x,y,size=8.4,style='normal',opts={}){doc.setFont('helvetica',style);doc.setFontSize(size);doc.setTextColor(...VPDF.ink);doc.text(String(text ?? ''),x,y,opts);}
  function vMoney(value){return `${formatMoney(parseNumber(value))} €`;}
  function vUnitPrice(value){return `${formatUnitPrice(parseNumber(value))} €`;}
  function vImageSize(dataUrl){return new Promise(resolve=>{const img=new Image();img.onload=()=>resolve({w:img.naturalWidth||1,h:img.naturalHeight||1});img.onerror=()=>resolve(null);img.src=dataUrl;});}
  function vImageFormat(dataUrl){if(/^data:image\/png/i.test(dataUrl))return'PNG';if(/^data:image\/webp/i.test(dataUrl))return'WEBP';return'JPEG';}

  async function buildVectorPdf(doc,data,company){
    const f=data.fields||{};
    const pageBottom=VPDF.h-VPDF.m;
    const rows=(data.items||[]).filter(i=>[i.qty,i.concept,i.price,i.amount].some(v=>String(v||'').trim()));

    // Altura REAL reservada para la parte inferior:
    // vBottom 52 + separaciones + consentimiento/firmas 36 + pie + margen.
    const finalReserve=94;

    async function resetPageOne(){
      while(doc.getNumberOfPages()>1) doc.deletePage(doc.getNumberOfPages());
      doc.deletePage(1);
      doc.addPage();
      doc.setPage(1);
    }

    async function renderTop(){
      let y=VPDF.m;
      y=await vHeader(doc,y,f,company); y+=2.2;
      y=vClient(doc,y,f); y+=2.2;
      y=vServiceGroups(doc,y,f,company); y+=1.0; y=vAntennaWarrantyNotice(doc,y,company); y+=1.0; y=vDescription(doc,y,f); y+=2.4;
      return y;
    }

    async function renderFinal(y){y+=1.5;y=vBottom(doc,y,f);y+=1.5;y=vRepairWarrantyLine(doc,y,company);y=await vConsentSignatures(doc,y,f,data.signatures||{});y+=1.0;if(y+4.2>pageBottom)return {fits:false,y};vFooter(doc,y,company);return {fits:true,y};}

    // 1) Intentar una sola página.
    // Reducimos ÚNICAMENTE filas vacías: 10 -> ... -> 5.
    // Si hay 7 filas reales, jamás probamos menos de 7.
    const minVisual=Math.max(5,rows.length);
    const maxVisual=Math.max(10,rows.length);

    for(let candidate=maxVisual; candidate>=minVisual; candidate--){
      await resetPageOne();
      let y=await renderTop();

      // Dejamos que AutoTable mida la altura real de las filas.
      const table=vItems(doc,y,rows,pageBottom-2,candidate);
      y=table.y;

      // Si quedaron filas reales pendientes, esta prueba no puede ser de una sola página.
      if(table.remaining.length) continue;

      // No dibujamos el bloque inferior hasta saber que cabe.
      if(y+finalReserve>pageBottom) continue;

      const finalResult=await renderFinal(y);
      if(finalResult.fits){
        if(candidate<10){
          showToast(`PDF ajustado a ${candidate} filas de conceptos para mantener una sola página.`);
        }
        return;
      }
    }

    // 2) Si no cabe en una página, reconstruir LIMPIAMENTE la página 1.
    // Nunca dejamos el bloque inferior dibujado y luego lo repetimos.
    await resetPageOne();
    let y=await renderTop();

    // En página 1 aprovechamos todo el espacio para conceptos reales.
    // Las filas vacías son secundarias; mínimo visual 5 solo si caben.
    const firstPageTable=vItems(doc,y,rows,pageBottom-2,Math.max(5,rows.length));
    const remaining=firstPageTable.remaining;

    // 3) Página 2: solo lo que realmente falta + bloque inferior una única vez.
    doc.addPage();
    doc.setPage(2);
    y=VPDF.m;

    if(remaining.length){
      const table2Bottom=pageBottom-finalReserve;
      y=vItemsPage2(doc,y,remaining,table2Bottom);
      y+=2.2;
    }

    const finalResult=await renderFinal(y);
    if(!finalResult.fits){
      throw new Error('El documento supera dos páginas A4. Reduce texto o líneas de concepto.');
    }
  }





  async function activitySvgToPng(type, px=128){
    const raw = getActivityIconSvg(type);
    if(!raw) return '';
    const svg = raw
      .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
      .replaceAll('currentColor', '#244d39');
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try{
      const img = await new Promise((resolve,reject)=>{
        const el = new Image();
        el.onload = ()=>resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = px;
      canvas.height = px;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0,0,px,px);
      ctx.drawImage(img,0,0,px,px);
      return canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function vHeader(doc,y,f,company){
    const logo=companyHeaderLogo(company);
    const isRapidLogo=logo===RAPID_LOGO_PATH;
    const metaW=51, logoW=isRapidLogo?37:28;
    const metaX=VPDF.w-VPDF.m-metaW;
    let tx=VPDF.m;
    let logoData=null;
    const activityType=getActivityIconType(company);

    if(!logo && activityType){
      try{
        const isRoof = activityType === 'roof';
        const activityImage = isRoof
          ? new Uint8Array(await (await fetch(RFG_ICON_PATH)).arrayBuffer())
          : await activitySvgToPng(activityType,128);
        if(activityImage){
          const iconWidth = isRoof ? 36 : 8.5;
          const iconHeight = isRoof ? iconWidth * 445 / 1380 : iconWidth;
          doc.addImage(activityImage,isRoof?'JPEG':'PNG',VPDF.m,y+(isRoof?6:3),iconWidth,iconHeight,undefined,'FAST');
          tx=VPDF.m+iconWidth+2.5;
        }
      }catch(_){}
    }

    if(logo){
      try{
        const sz=await vImageSize(logo);
        if(sz){
          logoData={...sz, image:logo, format:vImageFormat(logo)};
          if(isRapidLogo){
            const response=await fetch(logo);
            if(!response.ok) throw new Error('No se pudo cargar el logo de Antenas Rapid');
            logoData.image=new Uint8Array(await response.arrayBuffer());
            logoData.format='PNG';
          }
          tx=VPDF.m+logoW+3.5;
        }
      }catch(_){logoData=null;}
    }

    const textW=Math.max(44,metaX-tx-4);
    const name=String(company?.name||'EMPRESA').toUpperCase();
    const slogan=String(company?.slogan||'').trim();
    const contact=companyContacts(company).join('  ·  ');
    const owner=String(company?.owner||'').trim();

    doc.setFont('helvetica','bold'); doc.setFontSize(11.2);
    const nameLines=doc.splitTextToSize(name,textW).slice(0,3);
    doc.setFont('helvetica','normal'); doc.setFontSize(6.9);
    const sloganLines=slogan?doc.splitTextToSize(slogan,textW).slice(0,4):[];
    const contactLines=contact?doc.splitTextToSize(contact,textW).slice(0,2):[];
    doc.setFont('helvetica','bold'); doc.setFontSize(7.2);
    const ownerLines=owner?doc.splitTextToSize(owner,textW).slice(0,2):[];

    // La altura nace del contenido REAL para impedir solapes en empresas largas como R.F.G.
    const contentH=5.7 + nameLines.length*4.6 + sloganLines.length*3.25 + contactLines.length*3.25 + ownerLines.length*3.45 + 2.2;
    const h=Math.max(29,contentH);

    if(logoData){
      const scale=Math.min(logoW/logoData.w,(h-2)/logoData.h);
      const w=logoData.w*scale, hh=logoData.h*scale;
      doc.addImage(logoData.image,logoData.format,VPDF.m+(logoW-w)/2,y+(h-hh)/2,w,hh,undefined,'FAST');
    }

    let ly=y+5.7;
    doc.setFont('helvetica','bold'); doc.setFontSize(11.2); doc.setTextColor(...VPDF.ink);
    doc.text(nameLines,tx,ly); ly+=nameLines.length*4.6;
    if(sloganLines.length){doc.setFont('helvetica','normal');doc.setFontSize(6.9);doc.text(sloganLines,tx,ly);ly+=sloganLines.length*3.25;}
    if(contactLines.length){doc.setFont('helvetica','normal');doc.setFontSize(6.9);doc.text(contactLines,tx,ly);ly+=contactLines.length*3.25;}
    if(ownerLines.length){doc.setFont('helvetica','bold');doc.setFontSize(7.2);doc.text(ownerLines,tx,ly);}

    vBox(doc,metaX,y,metaW,h);
    const rh=h/3;
    const meta=[['DOCUMENTO',f.documentType||'Presupuesto'],['N.º',f.documentNumber||''],['FECHA',formatDateForDisplay(f.documentDate)||'']];
    meta.forEach((r,i)=>{
      const ry=y+i*rh;
      if(i){doc.setDrawColor(...VPDF.line);doc.line(metaX,ry,metaX+metaW,ry);}
      vLabel(doc,r[0],metaX+2.5,ry+3.5);
      vText(doc,r[1],metaX+2.5,ry+rh-2.0,8.4,'bold',{maxWidth:metaW-5});
    });

    const legal=company?.legalLine||[company?.taxId?`NIF/CIF: ${company.taxId}`:'',company?.address].filter(Boolean).join(' · ');
    let end=y+h;
    if(legal){
      const legalLines=doc.splitTextToSize(legal,vContentW()).slice(0,2);
      vText(doc,legalLines,VPDF.m,end+2.6,6.3,'normal');
      end+=legalLines.length*2.6;
    }
    doc.setDrawColor(...VPDF.green);doc.setLineWidth(.55);doc.line(VPDF.m,end+1,VPDF.w-VPDF.m,end+1);
    return end+1;
  }


  function vServiceTextLines(doc,value,maxWidth,fontSize=7.5){
    const raw=String(value||'').replace(/\r\n?/g,'\n');
    const out=[];
    doc.setFont('helvetica','normal');
    doc.setFontSize(fontSize);
    raw.split('\n').forEach(part=>{
      if(part===''){out.push('');return;}
      const wrapped=doc.splitTextToSize(part,maxWidth);
      (Array.isArray(wrapped)?wrapped:[String(wrapped)]).forEach(line=>{
        // Final physical-width guard: shrink line by characters only if jsPDF still reports it too wide.
        let rest=String(line);
        while(rest && doc.getTextWidth(rest)>maxWidth){
          let cut=rest.length;
          while(cut>1 && doc.getTextWidth(rest.slice(0,cut))>maxWidth) cut--;
          out.push(rest.slice(0,cut));
          rest=rest.slice(cut);
        }
        if(rest) out.push(rest);
      });
    });
    return out;
  }

  function vClient(doc,y,f){ const h=31;vBox(doc,VPDF.m,y,vContentW(),h);vLabel(doc,'Datos del cliente',VPDF.m+2.8,y+4.7);
    const vals=[['CLIENTE / EMPRESA',f.clientCompany],['NOMBRE',f.clientName],['TELÉFONO',f.clientPhone],['CORREO',f.clientEmail],['DIRECCIÓN',f.clientAddress],['POBLACIÓN',f.clientCity],['PROVINCIA',f.clientProvince],['NIF / DNI',f.clientTaxId]];
    const cw=(vContentW()-6)/2; vals.forEach((r,i)=>{const c=i%2,rr=Math.floor(i/2),x=VPDF.m+3+c*cw,yy=y+10.2+rr*4.55;vLabel(doc,r[0],x,yy);vText(doc,r[1]||'',x+30,yy,7.5,'normal',{maxWidth:cw-32});}); return y+h;
  }
  function vCheck(doc,x,y,checked,size=3){
    const scale=size/3;
    doc.setDrawColor(...VPDF.muted);
    doc.setLineWidth(.25);
    if(checked){
      doc.setFillColor(...VPDF.green);
      doc.rect(x,y,size,size,'FD');
      doc.setDrawColor(255,255,255);
      doc.setLineWidth(.35);
      doc.line(x+.6*scale,y+1.6*scale,x+1.3*scale,y+2.3*scale);
      doc.line(x+1.3*scale,y+2.3*scale,x+2.5*scale,y+.7*scale);
    }else doc.rect(x,y,size,size);
  }
  function vGroup(doc,x,y,w,title,items,f,compact=false){
    const columns=compact?3:2;
    const rows=Math.ceil(items.length/columns);
    const h=compact?22.9:Math.max(22,10.0+rows*4.3);
    vBox(doc,x,y,w,h);
    vLabel(doc,title,x+2.5,y+4.3);
    items.forEach((it,i)=>{
      const col=i%columns,row=Math.floor(i/columns);
      const cx=x+2.5+col*((w-(compact?4:0))/columns);
      const cy=y+(compact?8.4+row*2.9:10.4+row*4);
      vCheck(doc,cx,cy-(compact?2:2.5),!!f[it[0]],compact?2.3:3);
      let size=compact?6:7.1;
      const labelOffset=compact?3.5:5;
      if(compact){
        doc.setFont('helvetica','normal');doc.setFontSize(size);
        const available=(w-4)/columns-labelOffset-1.2;
        const measured=doc.getTextWidth(it[1]);
        if(measured>available) size*=available/measured;
      }
      vText(doc,it[1],cx+labelOffset,cy,size);
    });
    return h;
  }
  function vServiceGroups(doc,y,f,company){
    const gap=3,w=(vContentW()-gap)/2;
    const req=[['requestInstallation','Instalación'],['requestRepair','Reparación'],['requestMaintenance','Mantenimiento'],['requestInformation','Información'],['requestEstimate','Presupuesto'],['requestSupply','Suministro']];
    const work=workTypesForCompany(company);
    const reqH=vGroup(doc,VPDF.m,y,w,'Solicitud de',req,f);
    const workH=vGroup(doc,VPDF.m+w+gap,y,w,'Tipo de trabajo',work,f,company?.id==='company-rfg-servicios');
    return y+Math.max(reqH,workH);
  }
  function vAntennaWarrantyNotice(doc,y,company){
  const isAntenna=ANTENNA_COMPANY_IDS.has(company?.id);
  const isRoof=company?.id==='company-rfg-servicios';
  if(!isAntenna && !isRoof)return y;

  const companyName=String(company?.name||'').trim();
  const text=isAntenna
    ? `Quedan excluidos de la garantía los trabajos en los que exista manipulación posterior sin autorización de ${companyName}, así como los problemas ocasionados por el mal uso de los elementos que son objetos de esta garantía tanto como fenómenos atmosféricos, rayos, alteraciones eléctricas y cortocircuitos. Es imprescindible la presentación de este documento para cualquier reclamación o consulta relacionada con el mismo. Garantía de instalación 2 años.`
    : `Quedan excluidos de la garantía los trabajos que hayan sido manipulados o modificados posteriormente por terceros sin autorización de ${companyName}, así como los daños ocasionados por falta de mantenimiento, uso inadecuado, temporales, viento, granizo u otras causas externas ajenas al trabajo realizado. Es imprescindible presentar este documento para cualquier reclamación relacionada con la intervención realizada.`;

  doc.setFont('helvetica','normal');doc.setFontSize(4.8);doc.setTextColor(...VPDF.muted);
  const lines=doc.splitTextToSize(text,vContentW()-5),h=2.2+lines.length*1.55;
  doc.setDrawColor(...VPDF.line);doc.rect(VPDF.m,y,vContentW(),h);
  doc.text(lines,VPDF.m+2.5,y+2.25,{lineHeightFactor:1.0});
  doc.setTextColor(...VPDF.ink);return y+h;
}
function vDescription(doc,y,f){
    const title='DESCRIPCIÓN DEL SERVICIO SOLICITADO';
    const x=VPDF.m, width=vContentW();
    const padX=3.2, fontSize=7.35;
    // Extra safety gutter: text never approaches the physical right border.
    const maxTextWidth=width-(padX*2)-2.5;
    const lines=vServiceTextLines(doc,f.serviceDescription||'',maxTextWidth,fontSize);
    const lineH=3.35, textTop=8.5, bottomPad=2.1;
    const h=Math.max(13.5,textTop+Math.max(1,lines.length)*lineH+bottomPad);
    vBox(doc,x,y,width,h);
    vLabel(doc,title,x+padX,y+3.5);
    if(lines.length){
      doc.setFont('helvetica','normal');doc.setFontSize(fontSize);doc.setTextColor(...VPDF.ink);
      let ty=y+textTop;
      for(const line of lines){if(line!=='')doc.text(line,x+padX,ty);ty+=lineH;}
    }
    return y+h;
  }


  function vChooseVisualRows(startY,tableLimit,realRows){
    const headerH=5.2,rowH=4.85;
    const available=Math.max(0,tableLimit-startY-headerH);
    const fit=Math.max(0,Math.floor(available/rowH));
    const minimumVisual=5;

    // Si hay más de 5 líneas reales, se respetan todas.
    // Si hay menos, usamos entre 5 y 10 filas según el espacio físico disponible.
    const desired=Math.min(10,Math.max(minimumVisual,fit));
    return Math.max(realRows,desired);
  }

  function vItems(doc,y,items,availableBottom=VPDF.h-VPDF.m,minVisualRows=0){
    const real=(items||[]).map(i=>[
      String(i.qty||''),String(i.concept||''),i.price?vUnitPrice(i.price):'',i.amount?vMoney(i.amount):''
    ]);
    const headerH=5.6,rowH=5.35;
    const room=Math.max(0,availableBottom-y-headerH);
    const maxRows=Math.max(0,Math.floor(room/rowH));
    const wanted=Math.max(real.length,minVisualRows);
    const take=Math.min(wanted,maxRows);
    const body=[];
    for(let i=0;i<take;i++) body.push(real[i]||['','','','']);

    doc.autoTable({
      startY:y,margin:{left:VPDF.m,right:VPDF.m,top:VPDF.m,bottom:VPDF.m},
      head:[['CANTIDAD','CONCEPTO','PRECIO','IMPORTE']],body,
      theme:'grid',showHead:'firstPage',pageBreak:'avoid',rowPageBreak:'avoid',
      styles:{font:'helvetica',fontSize:7.0,textColor:VPDF.ink,lineColor:VPDF.line,lineWidth:.18,
        cellPadding:.82,valign:'middle',minCellHeight:rowH,overflow:'linebreak'},
      headStyles:{fillColor:VPDF.head,textColor:VPDF.muted,fontStyle:'bold',fontSize:6.4,
        halign:'center',minCellHeight:headerH},
      columnStyles:{0:{cellWidth:17,halign:'center'},1:{cellWidth:'auto',halign:'left',overflow:'linebreak'},
        2:{cellWidth:25,halign:'right'},3:{cellWidth:27,halign:'right'}}
    });
    const consumedReal=Math.min(real.length,take);
    return {y:doc.lastAutoTable.finalY,remaining:real.slice(consumedReal)};
  }


  function vItemsPage2(doc,y,rows,maxBottom){
    if(!rows.length) return y;
    const available=Math.max(0,maxBottom-y-6);
    const headerH=5.8;
    const rowH=5.4;
    const maxRows=Math.max(0,Math.floor((available-headerH)/rowH));

    if(rows.length>maxRows){
      throw new Error(`Demasiados conceptos para un PDF de 2 páginas (${rows.length} pendientes; caben ${maxRows}). Reduce líneas o divide el trabajo.`);
    }

    doc.autoTable({
      startY:y,
      margin:{left:VPDF.m,right:VPDF.m,top:VPDF.m,bottom:VPDF.m},
      head:[['CANTIDAD','CONCEPTO','PRECIO','IMPORTE']],
      body:rows,
      theme:'grid',
      showHead:'firstPage',
      pageBreak:'avoid',
      rowPageBreak:'avoid',
      styles:{
        font:'helvetica',fontSize:7.1,textColor:VPDF.ink,
        lineColor:VPDF.line,lineWidth:.18,cellPadding:1.1,
        valign:'middle',minCellHeight:rowH,overflow:'linebreak'
      },
      headStyles:{
        fillColor:VPDF.head,textColor:VPDF.muted,fontStyle:'bold',
        fontSize:6.4,halign:'center',minCellHeight:headerH
      },
      columnStyles:{
        0:{cellWidth:17,halign:'center'},
        1:{cellWidth:'auto',halign:'left',overflow:'linebreak'},
        2:{cellWidth:25,halign:'right'},
        3:{cellWidth:27,halign:'right'}
      }
    });
    return doc.lastAutoTable.finalY;
  }


  function vBottom(doc,y,f){
    const gap=3,rightW=60,leftW=vContentW()-rightW-gap;
    let ly=y;
    const payH=11.5;vBox(doc,VPDF.m,ly,leftW,payH);const third=leftW/3;
    [['Anotaciones para cobro',f.collectionNotes],['Forma de pago',f.paymentMethod],['Recibí',f.receivedBy]].forEach((r,i)=>{if(i){doc.setDrawColor(...VPDF.line);doc.line(VPDF.m+i*third,ly,VPDF.m+i*third,ly+payH);}vLabel(doc,r[0],VPDF.m+i*third+2,ly+3.5);vText(doc,r[1]||'',VPDF.m+i*third+2,ly+8,7.3,'normal',{maxWidth:third-4});});ly+=payH+1.5; const ibanH=9;vBox(doc,VPDF.m,ly,leftW,ibanH);vLabel(doc,'Cuenta / IBAN',VPDF.m+2,ly+3.3);vText(doc,f.bankAccount||'',VPDF.m+2,ly+7.3,7.6,'normal',{maxWidth:leftW-4});ly+=ibanH+1.5; const timeH=9;vBox(doc,VPDF.m,ly,leftW,timeH);const t3=leftW/3;[['Fecha',formatDateForDisplay(f.serviceDate)],['Llegada',f.arrivalTime],['Salida',f.departureTime]].forEach((r,i)=>{if(i){doc.setDrawColor(...VPDF.line);doc.line(VPDF.m+i*t3,ly,VPDF.m+i*t3,ly+timeH);}vLabel(doc,r[0],VPDF.m+i*t3+2,ly+3.3);vText(doc,r[1]||'',VPDF.m+i*t3+2,ly+7.2,7.4);});ly+=timeH+1.5; const obsH=15;vBox(doc,VPDF.m,ly,leftW,obsH);vLabel(doc,'Observaciones generales',VPDF.m+2,ly+3.5);const obs=String(f.generalObservations||'').trim();if(obs){const lines=doc.splitTextToSize(obs,leftW-4).slice(0,3);vText(doc,lines,VPDF.m+2,ly+7.3,7.2);}ly+=obsH;

    const rx=VPDF.m+leftW+gap; const totalsBottom=vTotals(doc,rx,y,rightW,f); return Math.max(ly,totalsBottom);
  }
  function vTotals(doc,x,y,w,f){
    let cy=y;const split=x+w-24;
    const detail=[['Materiales',f.materialsAmount],['Mano de obra',f.laborAmount],['Desplazamiento',f.travelAmount],['Plus extra',f.extraAmount]];
    detail.forEach(r=>{const h=7;vBox(doc,x,cy,w,h);doc.setDrawColor(...VPDF.line);doc.line(split,cy,split,cy+h);vText(doc,r[0],x+2.5,cy+4.6,7.1);vText(doc,r[1]?vMoney(r[1]):'',x+w-2.5,cy+4.6,7.6,'bold',{align:'right'});cy+=h;});
    const totalRows=[['TOTAL IMPORTE',vMoney(f.subtotalAmount||0),9,VPDF.greenSoft,VPDF.green],['I.V.A. '+(f.vatPercent||0)+' %',vMoney(f._legacyVatAmount ?? (parseNumber(f.subtotalAmount)*parseQuantity(f.vatPercent)/100)),8.5,null,VPDF.ink],['TOTAL FACTURA',vMoney(f.grandTotalAmount||0),10,VPDF.green,null]];
    totalRows.forEach((r,idx)=>{const [lab,val,h,fill,textColor]=r;vBox(doc,x,cy,w,h,fill);doc.setDrawColor(...(idx===2?[255,255,255]:VPDF.line));doc.line(split,cy,split,cy+h);doc.setFont('helvetica','bold');doc.setFontSize(idx===2?8:7.4);doc.setTextColor(...(idx===2?[255,255,255]:(textColor||VPDF.ink)));doc.text(lab,x+2.5,cy+h/2+1.2);doc.setFontSize(idx===2?10.5:8.6);doc.text(val,x+w-2.5,cy+h/2+1.2,{align:'right'});cy+=h;});
    doc.setTextColor(...VPDF.ink);return cy;
  }

  function vRepairWarrantyLine(doc,y,company){
if(!ANTENNA_COMPANY_IDS.has(company?.id) && company?.id!=='company-rfg-servicios')return y;
doc.setFont('helvetica','normal');doc.setFontSize(5.0);doc.setTextColor(...VPDF.muted);
doc.text('Todas las reparaciones tienen una garantía de 3 meses, sobre piezas y mano de obra, de la reparación efectuada.',VPDF.m,y,{maxWidth:vContentW()});
doc.setTextColor(...VPDF.ink);return y+2.8;
}
async function vConsentSignatures(doc,y,f,sigs){
    const consentH=11;vBox(doc,VPDF.m,y,vContentW(),consentH);vCheck(doc,VPDF.m+2.5,y+2.2,!!f.waivesEstimate);vText(doc,'Renuncia a presupuesto previo y autoriza la reparación',VPDF.m+7,y+4.5,6.8);vCheck(doc,VPDF.m+2.5,y+6.3,!!f.repairAccepted);vText(doc,'Conforme con la reparación / presupuesto',VPDF.m+7,y+8.6,6.8);vLabel(doc,'Presupuesto n.º',VPDF.m+125,y+3.8);vText(doc,f.acceptedEstimateNumber||'',VPDF.m+125,y+8.2,7.5);
    y+=consentH+2;const gap=3,w=(vContentW()-gap)/2,h=15.5;await vSignature(doc,VPDF.m,y,w,h,'Firma del cliente',sigs.clientSignature);await vSignature(doc,VPDF.m+w+gap,y,w,h,'Recibí / firma del técnico',sigs.technicianSignature);return y+h;
  }
  async function vSignature(doc,x,y,w,h,title,dataUrl){vBox(doc,x,y,w,h);vLabel(doc,title,x+2.5,y+3.8);if(dataUrl){try{const sz=await vImageSize(dataUrl);if(sz){const aw=w-5,ah=h-7,sc=Math.min(aw/sz.w,ah/sz.h);const iw=sz.w*sc,ih=sz.h*sc;doc.addImage(dataUrl,'PNG',x+(w-iw)/2,y+5+(ah-ih)/2,iw,ih,undefined,'FAST');}}catch(_){}}}
  function vFooter(doc,y,company){const terms=String(company?.terms||'').trim();doc.setFont('helvetica','normal');doc.setFontSize(5.8);doc.setTextColor(...VPDF.muted);if(terms){const lines=doc.splitTextToSize(terms,vContentW()-55).slice(0,2);doc.text(lines,VPDF.m,y+2);}doc.setFont('helvetica','bold');doc.setTextColor(...VPDF.ink);doc.text('EL EJEMPLAR TIENE EFECTOS DE RECIBO',VPDF.w-VPDF.m,y+2,{align:'right'});}

  function formatAllMoneyFields() {
    document.querySelectorAll('.money-input').forEach(formatMoneyField);
  }

  function formatMoneyField(field) {
    const raw = field.value.trim();
    if (!raw) return;
    const number = numericInputValue(field);
    if (!Number.isFinite(number)) return; // keep the original invalid text visible
    field.value = field.dataset?.field === 'price' ? formatUnitPrice(number) : formatMoney(number);
  }

  // Spanish input: comma is decimal, including three or more digits. For quantities
  // a single dot is also decimal (mobile keyboards); grouped money uses ES thousands.
  // Reject malformed text instead of silently deleting letters or punctuation.
  function parseLocalizedNumber(value, decimalDot = false) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    const text = String(value ?? '').trim();
    if (!text) return 0;
    const clean = text.replace(/\s*€\s*$/, '').trim();
    if (/\d\s+\d/.test(clean)) return NaN;
    const match = clean.match(/^([+-]?)([0-9.,]+)$/);
    if (!match) return NaN;
    const [, sign, digits] = match;
    let normalized;
    const commas = (digits.match(/,/g) || []).length;
    const dots = (digits.match(/\./g) || []).length;
    if (commas && dots) {
      if (digits.lastIndexOf(',') > digits.lastIndexOf('.')) {
        if (!/^\d{1,3}(?:\.\d{3})+,\d+$/.test(digits)) return NaN;
        normalized = digits.replace(/\./g, '').replace(',', '.');
      } else {
        if (!/^\d{1,3}(?:,\d{3})+\.\d+$/.test(digits)) return NaN;
        normalized = digits.replace(/,/g, '');
      }
    } else if (commas === 1) {
      if (!/^(?:\d+(?:,\d*)?|,\d+)$/.test(digits)) return NaN;
      normalized = digits.replace(',', '.');
    } else if (commas > 1) {
      if (!/^\d{1,3}(?:,\d{3})+$/.test(digits)) return NaN;
      normalized = digits.replace(/,/g, '');
    } else if (dots === 1) {
      if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(digits)) return NaN;
      if (!decimalDot && /^\d{1,3}\.\d{3}$/.test(digits) && !/^0\./.test(digits)) normalized = digits.replace('.', '');
      else normalized = digits;
    } else if (dots > 1) {
      if (!/^\d{1,3}(?:\.\d{3})+$/.test(digits)) return NaN;
      normalized = digits.replace(/\./g, '');
    } else normalized = digits;
    const number = Number(sign + normalized);
    return Number.isFinite(number) ? number : NaN;
  }

  function parseLegacyNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    let text = String(value ?? '').trim().replace(/\s/g, '').replace(/€/g, '');
    if (!text) return 0;

    const commaCount = (text.match(/,/g) || []).length;
    const dotCount = (text.match(/\./g) || []).length;
    const comma = text.lastIndexOf(',');
    const dot = text.lastIndexOf('.');

    if (comma >= 0 && dot >= 0) {
      // 1.234,56 (ES) o 1,234.56 (EN)
      if (comma > dot) text = text.replace(/\./g, '').replace(',', '.');
      else text = text.replace(/,/g, '');
    } else if (commaCount > 1) {
      // 1,234,567 => separadores de miles
      text = text.replace(/,/g, '');
    } else if (dotCount > 1) {
      // 1.234.567 => separadores de miles
      text = text.replace(/\./g, '');
    } else if (commaCount === 1) {
      const [left, right = ''] = text.split(',');
      // En campos monetarios, tres cifras finales suelen indicar miles: 1,234 => 1234.
      // Con 1-2 cifras finales se trata como decimal: 12,5 / 12,50.
      text = right.length === 3 && left.replace(/^[+-]/, '').length >= 1 && left !== '0'
        ? `${left}${right}`
        : `${left}.${right}`;
    } else if (dotCount === 1) {
      const [left, right = ''] = text.split('.');
      // Igual para formato español escrito con punto: 1.234 => 1234; 12.50 => 12,50.
      text = right.length === 3 && left.replace(/^[+-]/, '').length >= 1 && left !== '0'
        ? `${left}${right}`
        : `${left}.${right}`;
    }

    text = text.replace(/[^0-9+\-.]/g, '');
    const number = Number.parseFloat(text);
    return Number.isFinite(number) ? number : 0;
  }

  function parseNumber(value) { return parseLocalizedNumber(value); }
  function parseQuantity(value) { return parseLocalizedNumber(value, true); }

  function numericInputValue(field, quantity = false) {
    if (!field) return 0;
    const value = quantity ? parseQuantity(field.value) : parseNumber(field.value);
    const precisePrice = field.dataset?.field !== 'price' || !Number.isFinite(value) || Number(value.toFixed(6)) === value;
    const valid = Number.isFinite(value) && precisePrice;
    field.setCustomValidity?.(valid ? '' : precisePrice ? 'Introduce una cantidad válida. Usa coma para los decimales.' : 'El precio unitario admite hasta seis decimales.');
    if (valid) field.removeAttribute?.('aria-invalid');
    else field.setAttribute?.('aria-invalid', 'true');
    return valid ? value : NaN;
  }

  function validateNumericFields(showError = false) {
    const fields = [
      ...document.querySelectorAll('#itemsBody [data-field="qty"], #itemsBody [data-field="price"], #itemsBody [data-field="amount"]'),
      ...document.querySelectorAll('#materialsAmount, #laborAmount, #travelAmount, #extraAmount, #subtotalAmount, #vatPercent, #grandTotalAmount')
    ];
    let firstInvalid = null;
    for (const field of fields) {
      const quantity = field.dataset?.field === 'qty' || field.id === 'vatPercent';
      if (!Number.isFinite(numericInputValue(field, quantity)) && !firstInvalid) firstInvalid = field;
    }
    if (firstInvalid && showError) {
      showToast('Revisa las cantidades y los importes marcados. Usa coma para los decimales.', 'error');
      firstInvalid.focus?.();
    }
    return !firstInvalid;
  }

  function formatMoney(number) {
    return moneyFormatter.format(Number.isFinite(number) ? number : 0);
  }
  function formatUnitPrice(number) {
    return unitPriceFormatter.format(Number.isFinite(number) ? number : 0);
  }

  function formatCurrency(number) {
    return currencyFormatter.format(Number.isFinite(number) ? number : 0);
  }

  function normalizeDateField(field) {
    const text = String(field.value || '').trim();
    if (!text) return;
    const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) {
      field.value = `${iso[3]}/${iso[2]}/${iso[1]}`;
      return;
    }
    const digits = text.replace(/\D/g, '');
    if (digits.length === 8) {
      field.value = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    }
  }

  function normalizeTimeField(field) {
    const text = String(field.value || '').trim();
    if (!text) return;
    const digits = text.replace(/\D/g, '');
    if (digits.length === 4) {
      field.value = `${digits.slice(0, 2)}:${digits.slice(2)}`;
    }
  }

  function formatDateForDisplay(value) {
    if (!value) return '';
    const text = String(value).trim();
    const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    return text;
  }

  function formatDateTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short' }).format(date);
  }

  function autoGrow(textarea) {
    if (!textarea) return;
    textarea.style.height = 'auto';
    const minimum = textarea.closest('.items-table') ? 28 : 0;
    textarea.style.height = `${Math.max(textarea.scrollHeight, minimum)}px`;
  }

  function openModal(modal) {
    modal.classList.add('is-open');
    if(modal.id==='documentsModal'){
      const desktop=!window.matchMedia('(max-width: 760px)').matches;
      firmaEl('documentFilters').open=desktop;firmaEl('firmaAlertsPanel').open=desktop;
      modal.querySelector('.modal__dialog').scrollTop=0;
      clearInterval(historyPoll);historyPoll=setInterval(()=>{if(!document.hidden&&modal.classList.contains('is-open'))void refreshHistorySignatures();},20000);}
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => modal.querySelector('button, input, select, textarea')?.focus());
  }

  function closeModal(modal) {
    if (!modal) return;
    if(modal.id==='documentsModal'){clearInterval(historyPoll);historyPoll=null;historyGeneration++;historyEntries=[];historyBusy=false;}
    if(modal.id==='pdfChoiceModal'){clearInterval(firmaPoll);firmaGeneration++;clearFirmaLink();firmaRetry=null;firmaRefreshing=false;firmaEl('firmaLink').value='';firmaEl('firmaSharePanel').hidden=true;firmaEl('firmaHistory').replaceChildren();firmaMessage('');}
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('.modal.is-open')) document.body.classList.remove('modal-open');
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast${type === 'error' ? ' toast--error' : ''}`;
    toast.textContent = message;
    els.toastRegion.appendChild(toast);
    setTimeout(() => toast.remove(), 3600);
  }

  function getStorageItem(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return memoryStorage.get(key) ?? null;
    }
  }

  function setStorageItem(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (error) {
      memoryStorage.set(key, String(value));
      return false;
    }
  }

  function saveJSON(key, value) {
    const serialized = JSON.stringify(value);
    const stored = setStorageItem(key, serialized);
    if (!stored && document.body) {
      console.warn(`No se pudo guardar ${key} en localStorage; se usará memoria temporal.`);
    }
    return stored;
  }

  function loadJSON(key, fallback) {
    try {
      const value = getStorageItem(key);
      return value ? JSON.parse(value) : structuredClone(fallback);
    } catch (error) {
      console.warn(`No se pudo leer ${key}`, error);
      return structuredClone(fallback);
    }
  }

  function makeId(prefix) {
    if (crypto.randomUUID) return `${prefix}-${crypto.randomUUID()}`;
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function slugify(value) {
    return String(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'documento';
  }

  function normalizeSearch(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function escapeAttribute(value) {
    return escapeHtml(value).replace(/\n/g, '&#10;');
  }

  function nextFrame() {
    return new Promise(resolve => requestAnimationFrame(resolve));
  }

  init();
  // Only a configured, explicitly opted-in cloud workspace can access this adapter.
  // Existing local keys, identities, dates, PDF functions and normal startup stay unchanged.
  if (window.ParteCloudUI?.mount && window.ParteCloudCore) {
    const Core = window.ParteCloudCore;
    const keyFor = kind => kind === 'company' ? 'companies' : 'documents';
    const durableList = kind => {
      const type = keyFor(kind), records = state[type];
      const saved = JSON.parse(localStorage.getItem(STORAGE[type]) || '[]');
      if (Core.canonical(saved) !== Core.canonical(records)) throw Error('PARTE_LOCAL_CHANGED_OR_UNSAVED');
      return structuredClone(records);
    };
    const localAdapter = {
      list: durableList,
      isPristineCompany(id, record) {
        // Adopt shared custom data over the exact factory placeholder only on a genuinely blank history.
        // Existing custom profiles and all documents continue through the conflict-safe merge.
        if (state.documents.length || state.currentDocumentId || state.dirty || state.editingCompanyId) return false;
        const template = defaultCompanies.find(company => company.id === id);
        return !!template && Core.canonical(record) === Core.canonical(normalizeCompany(template));
      },
      get(kind, id) { return durableList(kind).find(record => record.id === id) || null; },
      replace(kind, id, expected, payload) {
        // Do not overwrite a recovered document or an edited company's active sheet.
        if (kind === 'document' && state.currentDocumentId === id) return false;
        if (kind === 'company' && state.activeCompanyId === id && (state.currentDocumentId || state.dirty)) return false;
        try {
          const type = keyFor(kind), records = durableList(kind);
          const index = records.findIndex(record => record.id === id);
          const original = index >= 0 ? records[index] : null;
          if (original ? Core.canonical(original) !== expected : expected !== null) return false;
          if (!payload || payload.id !== id) return false;
          if (kind === 'document' && (!payload.fields || !state.companies.some(c => c.id === payload.companyId))) return false;
          if (index >= 0) records[index] = structuredClone(payload);
          else records.push(structuredClone(payload));
          if (kind === 'document') records.sort((a,b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
          // Record imported provenance before the cache write; even a lost cloud acknowledgement
          // must not expose the imported record in a signed-out history.
          if (kind === 'document') markCloudCached(id);
          // Confirm durable write before altering in-memory state; no RAM fallback for cloud imports.
          localStorage.setItem(STORAGE[type], JSON.stringify(records));
          state[type] = records;
          if (kind === 'document') refreshAutomaticNumber();
          if (kind === 'company') {
            if (state.activeCompanyId === id) {
              const bank = els.documentForm.elements.namedItem('bankAccount');
              const existingBank = String(bank?.value || '').trim();
              if (bank && (!existingBank || existingBank === String(original?.iban || '').trim())) bank.value = payload.iban || '';
            }
            renderCompanySelect();
            renderCompanyHeader();
          }
          if (els.documentsModal.classList.contains('is-open')) renderDocumentsList();
          return true;
        } catch (_) { return false; }
      },
      reserveNumbers(rows) {
        // Preserve numbering even if a document only exists in the cloud or is retired there.
        try {
          const counters = { ...loadJSON(STORAGE.counters, {}) };
          for (const [key,value] of Object.entries(state.counters)) counters[key] = Math.max(Number(counters[key] || 0), Number(value || 0));
          for (const row of rows) {
            const match = String(row.document_number || '').match(/^(\d{6})-(\d{2,})$/);
            if (!match) continue;
            const key = companyNumberKey(row.company_id, match[1]);
            counters[key] = Math.max(Number(counters[key] || 0), Number(match[2]) || 0);
          }
          localStorage.setItem(STORAGE.counters, JSON.stringify(counters));
          state.counters = counters;
          refreshAutomaticNumber();
        } catch (_) { /* The server still refuses duplicate numbers. Do not block offline edits. */ }
      },
      isCloudCached,
      onVisibilityChange: refreshDocumentVisibility,
      beforeSignOut() {
        const active=state.documents.find(item=>item.id===state.currentDocumentId);
        if(state.exportingPdf || firmaBusy || active && state.dirty && !canViewWithoutSession(active)) {
          showToast(state.exportingPdf?'Espera a que termine el PDF.':'Guarda los cambios del documento antes de cerrar sesión.','error');
          return false;
        }
        return true;
      },
      onSyncStatusChange: refreshDocumentVisibility,
      snapshot() {
        return {
          format: 'parte-digital-local-backup-v1', exportedAt: new Date().toISOString(),
          companies: structuredClone(state.companies), documents: structuredClone(state.documents),
          counters: structuredClone(state.counters), activeCompany: state.activeCompanyId,
          draft: serializeDocument()
        };
      }
    };
    try { cloudSync = window.ParteCloudUI.mount(localAdapter) || cloudSync; }
    catch (_) { /* A cloud setup error must not stop local documents or PDF export. */ }
  }
})();
