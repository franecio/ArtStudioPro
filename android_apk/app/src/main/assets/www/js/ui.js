/* ArtStudio Pro - UI controller (clean rebuild) */
(() => {
  'use strict';
  const ASP = window.ASP;
  const U = ASP.Utils;
  const $ = ASP.$;

  class UIController {
    constructor() {
      this.project = null;
      this.activeTool = 'brush';
      this.primaryColor = '#7aa2ff';
      this.secondaryColor = '#ffffff';
      this.recent = [];
      this.galleryFilter = 'all';
      this.view = 'gallery';
      this._presetCategory = 'illustration';
      this._raf = null;
      this._needsRender = true;
      this._isDrawing = false;
      this._spaceDown = false;
      this._lastPointer = null;
      this._pointerId = null;
      this._pendingImportAfterCreate = false;
      this._dragState = null;
      this.els = {};
    }

    el(id){ return document.getElementById(id); }

    cacheEls() {
      const ids = [
        'galleryView','editorView','projectsGrid','emptyGallery','gallerySearch','galleryFilter','galleryViewMode','gallerySort','projectCountLabel',
        'btnNewProject','btnNewProjectEmpty','btnOpenProject','btnImportImageHome','btnNewFolder','btnBackGallery',
        'fileImportImage','fileOpenProject','newProjectModal','btnCancelNewProject','btnCreateProject',
        'newProjectName','newW','newH','newDpi','newBg','newBgColor','customBgSwatch','presetGrid','canvasCatTabs',
        'canvasPreviewPaper','canvasPreviewMeta','canvasPreviewRatio','canvasSizeLabel','canvasSizeNote','orientationSeg',
        'docTitle','docMeta','canvasViewport','stageWrap','canvasStack','checkerCanvas','mainCanvas','overlayCanvas',
        'btnUndo','btnRedo','toolBrush','toolEraser','toolSmudge','toolFill','toolEyedropper','toolShape','toolText','toolMove','toolLasso','btnToolSelectRect','btnToolSelectEllipse','btnToolTransform',
        'setSize','setSizeVal','setOpacity','setOpacityVal','setHardness','setHardnessVal','setSpacing','setSpacingVal','setFlow','setFlowVal','setStab','setStabVal','setTexture','setTextureVal',
        'brushList','btnAddBrush','colorWheel','valueSquare','svCursor','hueRange','colorHex','colorR','colorG','colorB','rgbLabel','hsvLabel','primaryColorSwatch','btnSwapColors','recentColors','paletteColors','btnAddSwatch','btnAddPalette',
        'layersList','btnAddLayer','btnDeleteLayer','btnDuplicateLayer','btnMergeLayer','btnClearLayer','layerOpacity','layerOpacityVal','layerBlend',
        'zoomLabel','zoomRange','btnZoomIn','btnZoomOut','btnResetView','rotationLabel','toggleGrid','gridSize','btnGuides','btnSymmetry','symmetryPos','guidesModal','toggleSymmetry',
        'btnExport','btnShare','btnAnimation','exportModal','exportFormat','exportQuality','exportMerged','btnDoExport',
        'animationPanel','btnAddFrame','btnDupFrame','btnDeleteFrame','btnAnimPlay','btnAnimStop','btnExportGif','animFrames','animFps','animFpsLabel','animOnion',
        'statusLeft','statusRight','statusBar','toolHint','brushSizeRail','brushSizeRailLabel',
        'menuFile','menuFileBtn','menuFileDropdown'
      ];
      ids.forEach(id => this.els[id] = this.el(id));
      // aliases used by old code paths
      this.els.importImageInput = this.els.fileImportImage;
      this.els.openProjectInput = this.els.fileOpenProject;
      this.els.newProjectBtn = this.els.btnNewProject;
      this.els.openProjectBtn = this.els.btnOpenProject;
      this.els.importImageBtn = this.els.btnImportImageHome;
      this.els.newFolderBtn = this.els.btnNewFolder;
      this.els.backGalleryBtn = this.els.btnBackGallery;
      this.els.saveProjectBtn = this.el('btnSaveProject');
      this.els.exportBtn = this.els.btnExport;
      this.els.shareBtn = this.els.btnShare;
      this.els.undoBtn = this.els.btnUndo;
      this.els.redoBtn = this.els.btnRedo;
    }

    toast(msg) {
      let t = document.querySelector('.toast');
      if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(this._toastT);
      this._toastT = setTimeout(()=>t.classList.remove('show'), 1800);
    }

    setStatus(left, right) {
      if (left !== undefined && this.els.statusLeft) this.els.statusLeft.textContent = left;
      if (right !== undefined && this.els.statusRight) this.els.statusRight.textContent = right;
    }

    async init() {
      this.cacheEls();
      await ASP.DB.init();
      this.bindGlobal();
      this.bindGallery();
      this.bindEditor();
      this.bindColor();
      this.bindBrushes();
      this.bindAnimationExport();
      this.buildPresetGrid('illustration');
      this.setActiveTool('brush');
      this.showGallery();
      await this.renderProjects();
      this.renderColorUI();
      this.loop();
      window.addEventListener('resize', ()=> this.resizeEditor());
    }

    showGallery() {
      this.view = 'gallery';
      this.els.galleryView?.classList.remove('hidden');
      this.els.editorView?.classList.add('hidden');
      this.setStatus('Galeria', '');
    }
    showEditor() {
      this.view = 'editor';
      this.els.galleryView?.classList.add('hidden');
      this.els.editorView?.classList.remove('hidden');
      this.resizeEditor();
      this.renderLayers();
      this.syncProjectMeta();
      this.markDirtyRender();
    }

    // ---------- Gallery ----------
    async renderProjects() {
      const grid = this.els.projectsGrid;
      const empty = this.els.emptyGallery;
      if (!grid) return;
      const q = (this.els.gallerySearch?.value || '').toLowerCase().trim();
      const filter = this.galleryFilter || 'all';
      let items = await ASP.DB.listProjects();
      if (filter === 'recent') items = items.filter(p => (Date.now() - (p.updatedAt||p.createdAt||0)) < 1000*60*60*24*14);
      if (q) items = items.filter(p => (p.name||'').toLowerCase().includes(q));
      // folder filter support
      if (filter.startsWith('folder:')) {
        const folder = filter.slice(7);
        items = items.filter(p => (p.folder||'') === folder);
      }
      items.sort((a,b)=> (b.updatedAt||0)-(a.updatedAt||0));
      grid.innerHTML = '';
      if (this.els.projectCountLabel) this.els.projectCountLabel.textContent = String(items.length);
      if (!items.length) { empty && (empty.style.display='block'); return; }
      empty && (empty.style.display='none');

      // if folders view, show folder cards then items
      if (filter === 'folders') {
        const all = await ASP.DB.listProjects();
        const folders = Array.from(new Set(all.map(p=>p.folder).filter(Boolean))).sort();
        if (!folders.length) { empty && (empty.style.display='block'); empty && (empty.innerHTML='<div class="empty-icon">??</div><h3>Nenhuma pasta</h3><p>Crie uma pasta para organizar seus projetos.</p>'); return; }
        empty && (empty.style.display='none');
        folders.forEach(folder => {
          const count = all.filter(p=>p.folder===folder).length;
          const card = document.createElement('div');
          card.className = 'project-card';
          card.innerHTML = `
            <div class="project-thumb"><div class="project-thumb-empty">??</div></div>
            <div class="project-meta">
              <div class="project-name">${U.escape(folder)}</div>
              <div class="project-sub">${count} projeto(s)</div>
              <div class="project-actions">
                <button class="mini-btn" data-action="open-folder">Abrir</button>
                <button class="mini-btn" data-action="rename-folder">Renomear</button>
              </div>
            </div>`;
          card.querySelector('[data-action="open-folder"]').onclick = (e)=>{ e.stopPropagation(); this.galleryFilter='folder:'+folder; this.renderProjects(); };
          card.querySelector('[data-action="rename-folder"]').onclick = async (e)=>{ e.stopPropagation(); const nn = prompt('Novo nome da pasta:', folder); if(!nn||!nn.trim()) return; await this.renameFolder(folder, nn.trim()); };
          card.onclick = ()=>{ this.galleryFilter='folder:'+folder; this.renderProjects(); };
          grid.appendChild(card);
        });
        return;
      }

      // folder header when inside a folder
      if (filter.startsWith('folder:')) {
        const folder = filter.slice(7);
        const head = document.createElement('div');
        head.style.cssText='grid-column:1/-1;display:flex;gap:8px;align-items:center;margin-bottom:4px;';
        head.innerHTML = `<button class="btn ghost" id="backFoldersBtn">? Pastas</button><div style="font-weight:700">?? ${U.escape(folder)}</div>`;
        grid.appendChild(head);
        head.querySelector('#backFoldersBtn').onclick = ()=>{ this.galleryFilter='folders'; this.renderProjects(); };
      }

      for (const p of items) {
        const card = document.createElement('div');
        card.className = 'project-card';
        const thumb = p.thumbnail ? `<img class="project-thumb-img" src="${p.thumbnail}" alt="thumb">` : `<div class="project-thumb-empty">??</div>`;
        const date = new Date(p.updatedAt||p.createdAt||Date.now()).toLocaleDateString('pt-BR');
        card.innerHTML = `
          <div class="project-thumb">${thumb}</div>
          <div class="project-meta">
            <div class="project-name">${U.escape(p.name || 'Sem nome')}</div>
            <div class="project-sub">${p.width||0}?${p.height||0} ? ${date}${p.folder?` ? ?? ${U.escape(p.folder)}`:''}</div>
            <div class="project-actions">
              <button class="mini-btn" data-action="open">Abrir</button>
              <button class="mini-btn" data-action="dup">Duplicar</button>
              <button class="mini-btn" data-action="move">Pasta</button>
              <button class="mini-btn danger" data-action="del">Excluir</button>
            </div>
          </div>`;
        card.querySelector('[data-action="open"]').onclick = (e)=>{ e.stopPropagation(); this.openProject(p.id); };
        card.querySelector('[data-action="dup"]').onclick = async (e)=>{ e.stopPropagation(); await this.duplicateProject(p.id); };
        card.querySelector('[data-action="move"]').onclick = async (e)=>{ e.stopPropagation(); await this.moveProjectToFolder(p.id); };
        card.querySelector('[data-action="del"]').onclick = async (e)=>{ e.stopPropagation(); await this.deleteProject(p.id); };
        card.onclick = () => this.openProject(p.id);
        grid.appendChild(card);
      }
    }

    async renameFolder(oldName, newName) {
      const all = await ASP.DB.listProjects();
      for (const p of all) { if (p.folder === oldName) { p.folder = newName; await ASP.DB.putProject(p); } }
      if (this.galleryFilter === 'folder:'+oldName) this.galleryFilter = 'folder:'+newName;
      await this.renderProjects();
      this.toast('Pasta renomeada.');
    }
    async moveProjectToFolder(id) {
      const p = await ASP.DB.getProject(id);
      if (!p) return;
      const all = await ASP.DB.listProjects();
      const folders = Array.from(new Set(all.map(x=>x.folder).filter(Boolean)));
      const hint = folders.length ? ('Pastas: ' + folders.join(', ')) : 'Nenhuma pasta ainda.';
      const name = prompt('Nome da pasta para este projeto (vazio = remover da pasta):\n'+hint, p.folder||'');
      if (name === null) return;
      p.folder = name.trim();
      p.updatedAt = Date.now();
      await ASP.DB.putProject(p);
      await this.renderProjects();
      this.toast(p.folder ? 'Movido para pasta.' : 'Removido da pasta.');
    }

    async duplicateProject(id) {
      const p = await ASP.DB.getProject(id); if(!p) return;
      const clone = JSON.parse(JSON.stringify(p));
      clone.id = U.uid('proj');
      clone.name = (p.name||'Projeto') + ' c?pia';
      clone.createdAt = Date.now(); clone.updatedAt = Date.now();
      await ASP.DB.putProject(clone);
      await this.renderProjects();
      this.toast('Projeto duplicado.');
    }
    async deleteProject(id) {
      if (!confirm('Excluir este projeto?')) return;
      await ASP.DB.deleteProject(id);
      await this.renderProjects();
      this.toast('Projeto exclu?do.');
    }

  showView(view) {
    const gal = view === 'gallery';
    this.els.galleryView?.classList.toggle('active', gal);
    this.els.galleryView?.classList.toggle('hidden', !gal);
    this.els.editorView?.classList.toggle('hidden', gal);
    this.els.editorView?.classList.toggle('active', !gal);
    document.body.classList.toggle('in-editor', !gal);
  }

  bindTop() {
    this.els.btnHome?.addEventListener('click', async () => { await this.goHome(); });
    this.els.btnSave?.addEventListener('click', async () => { await this.saveCurrent(); });
    this.els.btnUndo?.addEventListener('click', () => { if (this.project) this.history.undo(this.project); });
    this.els.btnRedo?.addEventListener('click', () => { if (this.project) this.history.redo(this.project); });
    this.els.btnExport?.addEventListener('click', () => this.openExport());
    this.els.btnAnimation?.addEventListener('click', () => this.animation?.togglePanel());
    this.els.btnFullscreen?.addEventListener('click', () => this.toggleFullscreen());
    this.els.btnGuides?.addEventListener('click', () => this.toggleGuides());
    this.els.btnSymmetry?.addEventListener('click', () => this.toggleSymmetry());
  }

  async goHome() {
    try { if (this.project) await this.saveCurrent(true); } catch (e) { console.warn(e); }
    this.project = null;
    this.showView('gallery');
    await this.renderProjects();
  }

  async saveCurrent(silent=false) {
    if (!this.project) return;
    this.syncProjectMeta();
    const thumb = this.getProjectThumbnail(this.project);
    await ASP.Storage.saveProject(this.project, thumb);
    this.markClean();
    if (!silent) this.toast('Projeto salvo.');
    await this.renderProjects();
  }

  syncProjectMeta() {
    if (!this.project) return;
    const name = (this.els.projectName?.value || '').trim() || 'Sem t?tulo';
    this.project.name = name;
    this.project.modified = U.now();
    if (this.els.projectName) this.els.projectName.value = name;
  }

  getProjectThumbnail(project) {
    try {
      const p = project || this.project;
      if (!p) return null;
      const src = p._compositeCanvas || this.renderer?.compositeCanvas || p.layers?.[p.activeLayerIndex]?.canvas;
      if (!src) return null;
      const max = 420;
      const scale = Math.min(1, max / Math.max(src.width, src.height));
      const w = Math.max(1, Math.round(src.width * scale));
      const h = Math.max(1, Math.round(src.height * scale));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#1a1b1f';
      ctx.fillRect(0,0,w,h);
      ctx.drawImage(src, 0, 0, w, h);
      return c.toDataURL('image/jpeg', 0.82);
    } catch (e) { return null; }
  }

  markDirty() {
    this._dirty = true;
    this.els.saveDot?.classList.remove('clean');
    this.syncProjectMeta();
  }
  markClean() {
    this._dirty = false;
    this.els.saveDot?.classList.add('clean');
  }

  setupAutoSave() {
    clearInterval(this._autoSaveTimer);
    this._autoSaveTimer = setInterval(async () => {
      if (this.project && this._dirty) {
        try { await this.saveCurrent(true); } catch (e) { console.warn('autosave', e); }
      }
    }, 20000);
  }

  toast(msg) {
    const el = this.els.toast;
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
  }

  confirmBox(message, title='Confirmar') {
    return new Promise((resolve) => {
      const modal = this.els.confirmModal;
      if (!modal) { resolve(window.confirm(message)); return; }
      this.els.confirmModalTitle.textContent = title;
      this.els.confirmModalText.textContent = message;
      modal.classList.remove('hidden');
      const cleanup = (val) => {
        modal.classList.add('hidden');
        ok.removeEventListener('click', onOk);
        cancel.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBg);
        resolve(val);
      };
      const ok = this.els.confirmOk;
      const cancel = this.els.confirmCancel;
      const onOk = () => cleanup(true);
      const onCancel = () => cleanup(false);
      const onBg = (e) => { if (e.target === modal) cleanup(false); };
      ok.addEventListener('click', onOk);
      cancel.addEventListener('click', onCancel);
      modal.addEventListener('click', onBg);
    });
  }

  bindModalClose() {
    this.$$('.modal-close, [data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.closeModal;
        if (id) this.$('#'+id)?.classList.add('hidden');
        else btn.closest('.modal')?.classList.add('hidden');
      });
    });
    this.$$('.modal').forEach(modal => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal && modal.id !== 'confirmModal') modal.classList.add('hidden');
      });
    });
  }

  async bindGallery() {
    this.els.btnNewProject?.addEventListener('click', () => this.openNewProject());
    this.els.btnNewProjectSmall?.addEventListener('click', () => this.openNewProject());
    this.els.btnEmptyCreate?.addEventListener('click', () => this.openNewProject());
    this.els.btnImportImage?.addEventListener('click', () => this.triggerImport());
    this.els.btnOpenProject?.addEventListener('click', () => this.els.openProjectInput?.click());
    this.els.btnNewFolder?.addEventListener('click', () => this.promptCreateFolder());
    this.els.createFolderInline?.addEventListener('click', () => this.promptCreateFolder());

    this.els.importImageInput?.addEventListener('change', (e) => this.handleImportImage(e));
    this.els.openProjectInput?.addEventListener('change', (e) => this.handleOpenProjectFile(e));

    this.els.gallerySearch?.addEventListener('input', () => this.renderProjects());
    this.els.gallerySort?.addEventListener('change', () => this.renderProjects());

    this.els.galleryFilter?.addEventListener('click', (e) => {
      const tab = e.target.closest('.seg');
      if (!tab) return;
      this.els.galleryFilter.querySelectorAll('.seg').forEach(s => s.classList.remove('active'));
      tab.classList.add('active');
      this.galleryFilter = tab.dataset.filter || 'all';
      this.renderProjects();
    });

    this.els.newProjectModal?.addEventListener('click', (e) => {
      if (e.target === this.els.newProjectModal) this.closeNewProject();
    });
    this.els.cancelNewProject?.addEventListener('click', () => this.closeNewProject());
    this.els.createProject?.addEventListener('click', () => this.createProjectFromModal());

    this.els.presetGrid?.addEventListener('click', (e) => {
      const btn = e.target.closest('.preset');
      if (!btn) return;
      this.els.presetGrid.querySelectorAll('.preset').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      this.applyPreset(btn);
    });

    this.$$('.canvas-cat').forEach(btn => btn.addEventListener('click', () => {
      this.$$('.canvas-cat').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      this.renderPresetCategory(btn.dataset.cat || 'illustration');
    }));

    const syncCustom = () => this.syncCustomFromInputs();
    ['newW','newH','newDpi','newBg','newName','newColorProfile','newPresetSearch'].forEach(id => {
      const el = this.els[id];
      if (!el) return;
      const ev = (el.tagName === 'SELECT') ? 'change' : 'input';
      el.addEventListener(ev, syncCustom);
    });
    this.els.orientationSeg?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-orient]');
      if (!b) return;
      this.els.orientationSeg.querySelectorAll('[data-orient]').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      this.applyOrientation(b.dataset.orient);
    });

    this.$$('.bg-choice').forEach(btn => btn.addEventListener('click', () => {
      this.$$('.bg-choice').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (this.els.newBg) this.els.newBg.value = btn.dataset.bg || '#ffffff';
      this.updateCanvasPreview();
    }));

    this.els.folderSelect?.addEventListener('change', () => {
      // just selection persistence for new projects
    });
  }

  bindDropImport() {
    const zone = this.els.galleryView;
    if (!zone) return;
    zone.addEventListener('dragover', (e) => { e.preventDefault(); });
    zone.addEventListener('drop', async (e) => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith('image/')) await this.importImageFile(file);
    });
  }

  renderPresetCategory(cat) {
    const grid = this.els.presetGrid;
    if (!grid) return;
    const q = (this.els.newPresetSearch?.value || '').toLowerCase().trim();
    const presets = (this._presets || []).filter(p => (cat === 'all' || p.cat === cat) && (!q || p.name.toLowerCase().includes(q) || `${p.w}x${p.h}`.includes(q)));
    grid.innerHTML = '';
    presets.forEach(p => {
      const btn = document.createElement('button');
      btn.className = 'preset';
      btn.dataset.w = p.w; btn.dataset.h = p.h; btn.dataset.name = p.name;
      const ratio = Math.max(1, p.w) / Math.max(1, p.h);
      const iconW = ratio >= 1 ? 28 : Math.max(12, Math.round(28 * ratio));
      const iconH = ratio >= 1 ? Math.max(12, Math.round(28 / ratio)) : 28;
      btn.innerHTML = `<div class="preset-icon" style="width:${iconW}px;height:${iconH}px"></div><div class="preset-name">${U.escape(p.name)}</div><div class="preset-size">${p.w} x ${p.h}</div>`;
      btn.addEventListener('dblclick', () => { this.applyPreset(btn); this.createProjectFromModal(); });
      grid.appendChild(btn);
    });
    if (!presets.length) {
      grid.innerHTML = '<div class="muted tiny" style="padding:8px;">Nenhum preset encontrado.</div>';
    }
  }

  applyPreset(btn) {
    if (!btn) return;
    const w = parseInt(btn.dataset.w,10) || 2048;
    const h = parseInt(btn.dataset.h,10) || 2048;
    if (this.els.newW) this.els.newW.value = w;
    if (this.els.newH) this.els.newH.value = h;
    const name = (this.els.newName?.value || '').trim();
    if (this.els.newName && (!name || name === 'Sem t?tulo')) this.els.newName.value = btn.dataset.name || 'Novo desenho';
    this.syncOrientationButtons(w,h);
    this.updateCanvasPreview();
  }

  syncOrientationButtons(w,h) {
    const o = h >= w ? 'portrait' : 'landscape';
    this.els.orientationSeg?.querySelectorAll('[data-orient]').forEach(x => x.classList.toggle('active', x.dataset.orient === o));
  }

  applyOrientation(orient) {
    const w = parseInt(this.els.newW?.value,10) || 2048;
    const h = parseInt(this.els.newH?.value,10) || 2048;
    if (orient === 'portrait' && w > h) { this.els.newW.value = h; this.els.newH.value = w; }
    if (orient === 'landscape' && h > w) { this.els.newW.value = h; this.els.newH.value = w; }
    this.updateCanvasPreview();
  }

  syncCustomFromInputs() {
    const w = Math.max(1, parseInt(this.els.newW?.value,10) || 1);
    const h = Math.max(1, parseInt(this.els.newH?.value,10) || 1);
    this.syncOrientationButtons(w,h);
    this.els.presetGrid?.querySelectorAll('.preset').forEach(p => {
      const match = parseInt(p.dataset.w,10) === w && parseInt(p.dataset.h,10) === h;
      p.classList.toggle('active', match);
    });
    this.updateCanvasPreview();
  }

  updateCanvasPreview() {
    const box = this.els.canvasPreviewBox;
    if (!box) return;
    const w = Math.max(1, parseInt(this.els.newW?.value,10) || 2048);
    const h = Math.max(1, parseInt(this.els.newH?.value,10) || 2048);
    const bg = this.els.newBg?.value || '#ffffff';
    const maxW = 240, maxH = 280;
    const scale = Math.min(maxW / w, maxH / h, 1);
    box.style.width = Math.max(40, Math.round(w * scale)) + 'px';
    box.style.height = Math.max(40, Math.round(h * scale)) + 'px';
    box.style.background = bg;
  }

  openNewProject() {
    if (this.els.newName) this.els.newName.value = 'Novo desenho';
    if (this.els.newW) this.els.newW.value = 2048;
    if (this.els.newH) this.els.newH.value = 2048;
    if (this.els.newDpi) this.els.newDpi.value = 300;
    if (this.els.newBg) this.els.newBg.value = '#ffffff';
    this.$$('.bg-choice').forEach(b => b.classList.toggle('active', b.dataset.bg === '#ffffff'));
    this.renderPresetCategory(this.$('.canvas-cat.active')?.dataset.cat || 'illustration');
    this.syncOrientationButtons(2048,2048);
    this.updateCanvasPreview();
    this.populateFolderSelect();
    this.els.newProjectModal?.classList.remove('hidden');
  }

  closeNewProject() {
    this.els.newProjectModal?.classList.add('hidden');
  }

  async createProjectFromModal() {
    const name = (this.els.newName?.value || 'Sem t?tulo').trim() || 'Sem t?tulo';
    const width = Math.min(8000, Math.max(1, parseInt(this.els.newW?.value,10) || 2048));
    const height = Math.min(8000, Math.max(1, parseInt(this.els.newH?.value,10) || 2048));
    const dpi = Math.min(1200, Math.max(1, parseInt(this.els.newDpi?.value,10) || 300));
    const bg = this.els.newBg?.value || '#ffffff';
    const folderId = this.els.folderSelect?.value || '';
    const project = {
      id: U.uid('proj'),
      name, width, height, dpi,
      background: bg,
      folderId: folderId || null,
      created: U.now(),
      modified: U.now(),
      activeLayerIndex: 0,
      layers: [this.makeLayer('Camada 1', width, height, null, true)],
      guides: { grid:false, symmetry:false, symmetryPos:0.5 },
      camera: { zoom:1, panX:0, panY:0, rotation:0 },
      brushState: { ...this.brushes?.state },
      colorState: { primary: this.color?.primary || '#7aa2ff', recent: this.color?.recent || [], palette: this.color?.palette || [] },
      animation: { fps: 12, frames: [] }
    };
    await ASP.Storage.saveProject(project, this.getProjectThumbnail(project));
    this.closeNewProject();
    await this.loadProject(project);
    this.toast('Canvas criado.');
  }

  makeLayer(name, w, h, fill=null, visible=true) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(0,0,w,h); }
    return { id: U.uid('layer'), name, visible, opacity:1, blend:'source-over', canvas };
  }

  async loadProject(project) {
    this.project = project;
    // ensure at least one layer
    if (!this.project.layers || !this.project.layers.length) {
      this.project.layers = [this.makeLayer('Camada 1', this.project.width, this.project.height, this.project.background || '#ffffff', true)];
    }
    // ensure canvases are canvas elements
    this.project.layers = this.project.layers.map((l, i) => {
      const c = l.canvas instanceof HTMLCanvasElement ? l.canvas : U.canvasFromImageLike(l.canvas, this.project.width, this.project.height);
      if (!c) {
        const blank = document.createElement('canvas'); blank.width=this.project.width; blank.height=this.project.height;
        return { ...l, canvas: blank, name: l.name || `Camada ${i+1}` };
      }
      if (c.width !== this.project.width || c.height !== this.project.height) {
        const fixed = document.createElement('canvas'); fixed.width=this.project.width; fixed.height=this.project.height;
        fixed.getContext('2d').drawImage(c,0,0);
        return { ...l, canvas: fixed, name: l.name || `Camada ${i+1}` };
      }
      return { ...l, canvas: c, name: l.name || `Camada ${i+1}` };
    });
    if (typeof this.project.activeLayerIndex !== 'number' || this.project.activeLayerIndex < 0) this.project.activeLayerIndex = 0;
    if (this.project.activeLayerIndex >= this.project.layers.length) this.project.activeLayerIndex = this.project.layers.length-1;
    this.project.guides = this.project.guides || { grid:false, symmetry:false, symmetryPos:0.5 };
    this.project.camera = this.project.camera || { zoom:1, panX:0, panY:0, rotation:0 };

    this.showView('editor');
    this.els.projectName.value = this.project.name || 'Sem t?tulo';
    this.renderer.setProject(this.project);
    this.renderer.resizeToStage();
    this.renderer.fitToView();
    this.layers.setProject(this.project);
    this.layers.renderList();
    this.history.reset(this.project);
    this.color?.setPrimary?.(this.project.colorState?.primary || '#7aa2ff', true);
    if (Array.isArray(this.project.colorState?.recent)) this.color.recent = this.project.colorState.recent;
    if (Array.isArray(this.project.colorState?.palette)) this.color.palette = this.project.colorState.palette;
    this.color?.refreshSwatches?.();
    if (this.project.brushState) this.brushes?.applyState?.(this.project.brushState);
    this.refreshBrushUI();
    this.animation?.setProject?.(this.project);
    this.updateHUD();
    this.markClean();
    await this.renderProjects();
  }

  async openProjectFromId(id) {
    const p = await ASP.Storage.getProject(id);
    if (!p) { this.toast('Projeto n?o encontrado.'); return; }
    await this.loadProject(p);
  }

  async handleOpenProjectFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const project = await ASP.Storage.importProjectFile(file);
      await ASP.Storage.saveProject(project, this.getProjectThumbnail(project));
      await this.loadProject(project);
      this.toast('Projeto aberto.');
    } catch (err) {
      console.error(err);
      this.toast('Falha ao abrir projeto.');
    }
  }

  async triggerImport() {
    // if not in editor, import will create a new project from image
    this.els.importImageInput?.click();
  }

  async handleImportImage(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await this.importImageFile(file);
  }

  async importImageFile(file) {
    try {
      const dataUrl = await U.readFileAsDataURL(file);
      const img = await U.loadImage(dataUrl);
      if (!this.project) {
        // create project sized to image
        const maxSide = 4096;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        const scale = Math.min(1, maxSide / Math.max(w,h));
        w = Math.max(1, Math.round(w*scale));
        h = Math.max(1, Math.round(h*scale));
        const project = {
          id: U.uid('proj'),
          name: (file.name || 'Imagem importada').replace(/\.[^.]+$/, '') || 'Imagem importada',
          width: w, height: h, dpi: 300,
          background: '#ffffff',
          folderId: this.els.folderSelect?.value || null,
          created: U.now(),
          modified: U.now(),
          activeLayerIndex: 1,
          layers: [
            this.makeLayer('Fundo', w, h, '#ffffff', true),
            (() => { const l=this.makeLayer('Imagem', w, h, null, true); l.canvas.getContext('2d').drawImage(img,0,0,w,h); return l; })()
          ],
          guides: { grid:false, symmetry:false, symmetryPos:0.5 },
          camera: { zoom:1, panX:0, panY:0, rotation:0 },
          colorState: { primary: this.color?.primary || '#7aa2ff', recent: this.color?.recent || [], palette: this.color?.palette || [] },
          brushState: { ...this.brushes?.state },
          animation: { fps: 12, frames: [] }
        };
        await ASP.Storage.saveProject(project, this.getProjectThumbnail(project));
        await this.loadProject(project);
        this.toast('Imagem importada.');
        return;
      }
      // import into current project as new layer
      this.history.push(this.project, 'Importar imagem');
      const l = this.makeLayer(file.name.replace(/\.[^.]+$/,'') || 'Imagem', this.project.width, this.project.height, null, true);
      const ctx = l.canvas.getContext('2d');
      // fit image into canvas
      const scale = Math.min(this.project.width / img.width, this.project.height / img.height);
      const dw = img.width * scale, dh = img.height * scale;
      const dx = (this.project.width - dw) / 2, dy = (this.project.height - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);
      this.project.layers.push(l);
      this.project.activeLayerIndex = this.project.layers.length - 1;
      this.layers.renderList();
      this.renderer.requestRender();
      this.animation?.captureFrame?.(this.project.activeLayerIndex);
      this.markDirty();
      this.toast('Imagem importada.');
    } catch (err) {
      console.error(err);
      this.toast('Falha ao importar imagem.');
    }
  }

  async populateFolderSelect(selectedId='') {
    const sel = this.els.folderSelect;
    if (!sel) return;
    const folders = await ASP.Storage.getFolders();
    const keep = selectedId || sel.value || '';
    sel.innerHTML = '<option value="">Sem pasta</option>';
    folders.forEach(f => {
      const opt = document.createElement('option');
      opt.value = f.id; opt.textContent = f.name;
      sel.appendChild(opt);
    });
    sel.value = keep;
  }

  async refreshFolderUI() {
    const list = this.els.folderList;
    const count = this.els.folderCountLabel;
    const folders = await ASP.Storage.getFolders();
    if (count) count.textContent = `${folders.length} pasta${folders.length===1?'':'s'}`;
    if (list) {
      list.innerHTML = '';
      folders.forEach(f => {
        const btn = document.createElement('button');
        btn.className = 'folder-item';
        btn.innerHTML = `<span>??</span><span class="name">${U.escape(f.name)}</span>`;
        btn.addEventListener('click', () => {
          this.galleryFilter = 'all';
          this.els.galleryFilter?.querySelectorAll('.seg').forEach(s => s.classList.toggle('active', s.dataset.filter === 'all'));
          if (this.els.gallerySearch) this.els.gallerySearch.value = f.name;
          this.renderProjects();
        });
        list.appendChild(btn);
      });
    }
    await this.populateFolderSelect();
  }

  async promptCreateFolder() {
    const name = window.prompt('Nome da nova pasta:', 'Nova pasta');
    if (name === null) return;
    await this.createFolder(name);
  }

  async createFolder(name) {
    const clean = (name || '').trim();
    if (!clean) { this.toast('Nome de pasta inv?lido.'); return null; }
    const folder = await ASP.Storage.saveFolder({ name: clean, created: U.now(), modified: U.now() });
    await this.refreshFolderUI();
    await this.renderProjects();
    this.toast('Pasta criada.');
    return folder;
  }

  async confirmDeleteProject(id) {
    const projects = await ASP.Storage.getProjects();
    const p = projects.find(x => x.id === id);
    if (!p) return;
    if (!window.confirm(`Excluir "${p.name}"?`)) return;
    await ASP.Storage.deleteProject(id);
    if (this.project?.id === id) { this.project = null; this.showView('gallery'); }
    await this.renderProjects();
    this.toast('Projeto exclu?do.');
  }

  async renameProject(id) {
    const projects = await ASP.Storage.getProjects();
    const p = projects.find(x => x.id === id);
    if (!p) return;
    const name = window.prompt('Novo nome:', p.name);
    if (name === null) return;
    p.name = (name||'').trim() || p.name;
    p.modified = U.now();
    await ASP.Storage.saveProject(p);
    if (this.project?.id === id) { this.project.name = p.name; if (this.els.projectName) this.els.projectName.value = p.name; }
    await this.renderProjects();
  }

  async duplicateProject(id) {
    const p = await ASP.Storage.getProject(id);
    if (!p) return;
    const copy = structuredClone ? structuredClone(p) : JSON.parse(JSON.stringify(p));
    copy.id = U.uid('proj');
    copy.name = (p.name || 'Projeto') + ' c?pia';
    copy.created = U.now();
    copy.modified = U.now();
    // regenerate canvas elements from image data if needed
    if (Array.isArray(p.layers)) {
      copy.layers = p.layers.map(l => {
        const c = document.createElement('canvas'); c.width = p.width; c.height = p.height;
        const ctx = c.getContext('2d');
        if (l.canvas instanceof HTMLCanvasElement) ctx.drawImage(l.canvas,0,0);
        else if (l.imageData) { const img = new Image(); /* will be async-less fallback */ }
        return { ...l, canvas: c };
      });
      // safer: load then resave with proper canvases
    }
    // easiest: deep-load via storage reconstruction by saving original as template
    const full = await ASP.Storage.getProject(id);
    full.id = U.uid('proj'); full.name = (p.name||'Projeto') + ' c?pia'; full.created = U.now(); full.modified = U.now();
    await ASP.Storage.saveProject(full, this.getProjectThumbnail(full));
    await this.renderProjects();
    this.toast('Projeto duplicado.');
  }

  getProjectThumbnail(project) {
    try {
      const src = project || this.project;
      if (!src) return '';
      const w = 512, h = 512;
      const c = document.createElement('canvas'); c.width=w; c.height=h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = src.background || '#ffffff';
      ctx.fillRect(0,0,w,h);
      const scale = Math.min(w/src.width, h/src.height);
      const dw = src.width*scale, dh = src.height*scale;
      const dx = (w-dw)/2, dy=(h-dh)/2;
      const layers = (src.layers||[]).filter(l=>l && l.visible !== false);
      layers.forEach(l => {
        ctx.save();
        ctx.globalAlpha = l.opacity ?? 1;
        ctx.globalCompositeOperation = l.blend || 'source-over';
        if (l.canvas instanceof HTMLCanvasElement) ctx.drawImage(l.canvas, dx,dy,dw,dh);
        ctx.restore();
      });
      return c.toDataURL('image/jpeg', 0.82);
    } catch (e) { return ''; }
  }

  bindTopbar() {
    this.els.btnBackGallery?.addEventListener('click', async () => {
      await this.saveProject(false);
      this.showView('gallery');
      await this.renderProjects();
    });
    this.els.projectName?.addEventListener('change', () => {
      if (!this.project) return;
      this.project.name = (this.els.projectName.value || 'Sem t?tulo').trim() || 'Sem t?tulo';
      this.markDirty();
    });

    this.els.btnUndo?.addEventListener('click', () => this.undo());
    this.els.btnRedo?.addEventListener('click', () => this.redo());
    this.els.btnSave?.addEventListener('click', () => this.saveProject(true));
    this.els.btnExport?.addEventListener('click', () => this.openExportModal());
    this.els.btnAnimation?.addEventListener('click', () => this.animation?.open?.());
    this.els.btnFit?.addEventListener('click', () => { this.renderer?.fitToView(); this.updateHUD(); });
    this.els.btnZoomIn?.addEventListener('click', () => { this.renderer?.zoomBy(1.1); this.updateHUD(); });
    this.els.btnZoomOut?.addEventListener('click', () => { this.renderer?.zoomBy(0.9); this.updateHUD(); });
    this.els.zoomRange?.addEventListener('input', () => {
      const z = (parseInt(this.els.zoomRange.value,10)||100)/100;
      if (this.renderer) { this.renderer.camera.zoom = Math.min(20, Math.max(0.05, z)); this.renderer.requestRender(); this.updateHUD(); }
    });

    window.addEventListener('keydown', (e) => this.handleKey(e));
    window.addEventListener('beforeunload', (e) => {
      if (this._dirty) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  handleKey(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
    else if (ctrl && (k === 'y')) { e.preventDefault(); this.redo(); }
    else if (ctrl && k === 's') { e.preventDefault(); this.saveProject(true); }
    else if (ctrl && k === 'e') { e.preventDefault(); this.openExportModal(); }
    else if (ctrl && k === 'o') { e.preventDefault(); this.els.openProjectInput?.click(); }
    else if (ctrl && k === 'n') { e.preventDefault(); this.openNewProject(); }
    else if (k === 'b') this.selectTool('brush');
    else if (k === 'e' && !ctrl) this.selectTool('eraser');
    else if (k === 'v') this.selectTool('move');
    else if (k === 'g') this.selectTool('fill');
    else if (k === 'i') this.selectTool('eyedropper');
    else if (k === 's' && !ctrl) this.selectTool('smudge');
    else if (k === 'r') this.selectTool('shape');
    else if (k === 't' && !ctrl) this.selectTool('text');
    else if (k === '[') this.adjustBrushSize(-2);
    else if (k === ']') this.adjustBrushSize(2);
  }

  adjustBrushSize(delta) {
    if (!this.brushes) return;
    this.brushes.state.size = Math.max(1, Math.min(500, (this.brushes.state.size||10) + delta));
    this.syncBrushControls();
    this.updateHUD();
  }

  selectTool(tool) {
    this.activeTool = tool;
    this.$$('.tool').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
    const names = {brush:'Pincel',eraser:'Borracha',smudge:'Smudge',fill:'Balde',eyedropper:'Conta-gotas',shape:'Forma',text:'Texto',move:'Mover'};
    if (this.els.toolHint) this.els.toolHint.textContent = names[tool] || tool;
    if (this.renderer?.canvas) this.renderer.canvas.style.cursor = (tool === 'move') ? 'grab' : 'crosshair';
  }

  bindToolRail() {
    this.$$('.tool').forEach(btn => btn.addEventListener('click', () => this.selectTool(btn.dataset.tool)));
    this.selectTool('brush');
  }

  bindBrushControls() {
    const b = () => this.brushes?.state || {};
    const sync = () => { this.brushes?.renderPreview?.(); this.markBrushDirty(); };
    const bindRange = (id, key, outId, fmt=(v)=>v) => {
      const el = this.els[id]; const out = this.els[outId];
      if (!el) return;
      el.addEventListener('input', () => {
        let v = el.type === 'range' ? parseFloat(el.value) : el.value;
        if (key === 'size' || key === 'opacity' || key === 'flow' || key === 'spacing' || key === 'hardness' || key === 'stabilization') {
          if (key === 'opacity' || key === 'flow' || key === 'hardness') v = v/100;
        }
        if (this.brushes) this.brushes.state[key] = v;
        if (out) out.textContent = fmt(el.value);
        if (key === 'size' && this.els.brushSizeRail) this.els.brushSizeRail.value = String(this.brushes.state.size);
        if (key === 'size' && this.els.brushSizeRailLabel) this.els.brushSizeRailLabel.textContent = String(Math.round(this.brushes.state.size));
        sync();
      });
    };
    bindRange('setSize','size','setSizeVal',(v)=>v);
    bindRange('setOpacity','opacity','setOpacityVal',(v)=>v+'%');
    bindRange('setFlow','flow','setFlowVal',(v)=>v+'%');
    bindRange('setSpacing','spacing','setSpacingVal',(v)=>v+'%');
    bindRange('setHardness','hardness','setHardnessVal',(v)=>v+'%');
    bindRange('setStab','stabilization','setStabVal',(v)=>v+'%');
    bindRange('setTexture','texture','setTextureVal',(v)=>v+'%');

    this.els.brushSizeRail?.addEventListener('input', () => {
      const v = parseFloat(this.els.brushSizeRail.value)||1;
      if (this.brushes) this.brushes.state.size = v;
      if (this.els.setSize) this.els.setSize.value = String(v);
      if (this.els.setSizeVal) this.els.setSizeVal.textContent = String(Math.round(v));
      if (this.els.brushSizeRailLabel) this.els.brushSizeRailLabel.textContent = String(Math.round(v));
      sync();
    });

    this.els.setPressure?.addEventListener('change', () => { if (this.brushes) this.brushes.state.pressure = this.els.setPressure.checked; this.markBrushDirty(); });
    this.els.setAlphaLock?.addEventListener('change', () => { this.markBrushDirty(); });
    this.els.setClipping?.addEventListener('change', () => { this.markBrushDirty(); });

    this.renderBrushList();
    this.refreshBrushUI();
  }

  renderBrushList() {
    const list = this.els.brushList;
    if (!list || !this.brushes) return;
    list.innerHTML = '';
    this.brushes.presets.forEach(p => {
      const btn = document.createElement('button');
      btn.className = 'brush-item' + (this.brushes.state.presetId === p.id ? ' active':'');
      btn.dataset.brushId = p.id;
      btn.innerHTML = `<span class="brush-dot" style="background:${p.color || '#7aa2ff'}"></span><span class="name">${U.escape(p.name)}</span>`;
      btn.addEventListener('click', () => {
        this.brushes.applyPreset(p.id);
        this.selectTool('brush');
        this.refreshBrushUI();
        this.renderBrushList();
      });
      list.appendChild(btn);
    });
  }

  refreshBrushUI() {
    const s = this.brushes?.state; if (!s) return;
    const set = (id,val) => { const el=this.els[id]; if(el) el.value = String(val); };
    set('setSize', s.size ?? 10);
    set('setOpacity', Math.round((s.opacity ?? 1)*100));
    set('setFlow', Math.round((s.flow ?? 1)*100));
    set('setSpacing', Math.round((s.spacing ?? 0.1)*100));
    set('setHardness', Math.round((s.hardness ?? 0.8)*100));
    set('setStab', Math.round((s.stabilization ?? 0.15)*100));
    set('setTexture', Math.round((s.texture ?? 0)*100));
    if (this.els.setSizeVal) this.els.setSizeVal.textContent = String(Math.round(s.size ?? 10));
    if (this.els.setOpacityVal) this.els.setOpacityVal.textContent = Math.round((s.opacity??1)*100)+'%';
    if (this.els.setFlowVal) this.els.setFlowVal.textContent = Math.round((s.flow??1)*100)+'%';
    if (this.els.setSpacingVal) this.els.setSpacingVal.textContent = Math.round((s.spacing??0.1)*100)+'%';
    if (this.els.setHardnessVal) this.els.setHardnessVal.textContent = Math.round((s.hardness??0.8)*100)+'%';
    if (this.els.setStabVal) this.els.setStabVal.textContent = Math.round((s.stabilization??0.15)*100)+'%';
    if (this.els.setTextureVal) this.els.setTextureVal.textContent = Math.round((s.texture??0)*100)+'%';
    if (this.els.setPressure) this.els.setPressure.checked = !!s.pressure;
    if (this.els.brushSizeRail) this.els.brushSizeRail.value = String(Math.round(s.size ?? 10));
    if (this.els.brushSizeRailLabel) this.els.brushSizeRailLabel.textContent = String(Math.round(s.size ?? 10));
    this.brushes?.renderPreview?.();
  }

  markBrushDirty() {
    if (this.project && this.brushes) this.project.brushState = { ...this.brushes.state };
  }

  bindColorUI() {
    this.els.btnAddPalette?.addEventListener('click', () => { this.color?.addToPalette?.(this.color.primary); this.color?.refreshSwatches?.(); this.markDirty(); });
    this.els.btnAddSwatch?.addEventListener('click', () => { this.color?.addToPalette?.(this.color.primary); this.color?.refreshSwatches?.(); this.markDirty(); });
  }

  bindPanels() {
    // tabs / panel controls minimal
    this.$$('.panel-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const panel = btn.closest('.panel');
        panel?.classList.toggle('collapsed');
      });
    });
    this.$$('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
      const wrap = btn.closest('.tabs') || btn.parentElement;
      wrap?.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.tab;
      const panel = btn.closest('.panel, .panel-body, .sidebar, .inspector');
      panel?.querySelectorAll('[data-tab-pane]').forEach(p => p.style.display = (p.dataset.tabPane===target ? '' : 'none'));
    }));
  }

  bindLayersUI() {
    this.els.btnAddLayer?.addEventListener('click', () => { this.layers?.addLayer?.(); this.animation?.captureFrame?.(); });
    this.els.btnDeleteLayer?.addEventListener('click', () => { this.layers?.deleteActive?.(); });
    this.els.btnDuplicateLayer?.addEventListener('click', () => { this.layers?.duplicateActive?.(); });
    this.els.btnMoveLayerUp?.addEventListener('click', () => { this.layers?.moveActive?.(1); });
    this.els.btnMoveLayerDown?.addEventListener('click', () => { this.layers?.moveActive?.(-1); });
    this.els.btnMergeDown?.addEventListener('click', () => { this.layers?.mergeDown?.(); });
    this.els.btnClearLayer?.addEventListener('click', () => { this.layers?.clearActive?.(); });
    this.els.layerOpacity?.addEventListener('input', () => {
      const l = this.layers?.getActive?.(); if (!l) return;
      l.opacity = (parseInt(this.els.layerOpacity.value,10)||100)/100;
      if (this.els.layerOpacityVal) this.els.layerOpacityVal.textContent = Math.round(l.opacity*100)+'%';
      this.renderer?.requestRender();
      this.markDirty();
    });
    this.els.layerBlend?.addEventListener('change', () => {
      const l = this.layers?.getActive?.(); if (!l) return;
      l.blend = this.els.layerBlend.value;
      this.renderer?.requestRender();
      this.markDirty();
    });
  }

  bindExportModal() {
    const modal = this.els.exportModal;
    if (!modal) return;
    const close = () => modal.style.display = 'none';
    this.els.btnCloseExport?.addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    this.els.btnDoExport?.addEventListener('click', async () => {
      await this.doExport();
    });
  }

  openExportModal() {
    if (!this.project) { this.toast('Nenhum projeto aberto.'); return; }
    const modal = this.els.exportModal;
    if (this.els.exportFormat) this.els.exportFormat.value = this.els.exportFormat.value || 'png';
    if (modal) modal.style.display = 'flex';
  }

  async doExport() {
    if (!this.project) return;
    const format = this.els.exportFormat?.value || 'png';
    const scale = Math.max(0.1, Math.min(4, parseFloat(this.els.exportScale?.value || '1') || 1));
    const bgTransparent = !!this.els.exportTransparent?.checked;
    try {
      await ASP.Export.exportProject(this.project, { format, scale, transparent: bgTransparent, quality: 0.92, name: this.project.name || 'artstudio' });
      this.toast('Exporta??o conclu?da.');
    } catch (e) {
      console.error(e);
      this.toast('Falha ao exportar.');
    }
  }

  bindAnimation() {
    this.els.btnAnimPlay?.addEventListener('click', ()=> this.animation?.play?.());
    this.els.btnAnimStop?.addEventListener('click', ()=> this.animation?.stop?.());
    this.els.btnAddFrame?.addEventListener('click', ()=> this.animation?.addFrame?.());
    this.els.btnDupFrame?.addEventListener('click', ()=> this.animation?.duplicateFrame?.());
    this.els.btnDeleteFrame?.addEventListener('click', ()=> this.animation?.deleteFrame?.());
    this.els.animFps?.addEventListener('input', ()=> {
      const fps = parseInt(this.els.animFps.value,10)||12;
      if (this.animation) this.animation.fps = fps;
      if (this.els.animFpsLabel) this.els.animFpsLabel.textContent = fps + ' FPS';
      this.markDirty();
    });
    this.els.btnAnimClose?.addEventListener('click', ()=> this.animation?.close?.());
    this.els.animOnion?.addEventListener('change', ()=> { if(this.animation) this.animation.onion = !!this.els.animOnion.checked; this.renderer?.requestRender(); });
  }

  bindPointer() {
    const canvas = this.els.overlayCanvas;
    if (!canvas) return;
    let drawing = false;
    let last = null;
    let panning = false;
    let space = false;

    window.addEventListener('keydown', (e)=>{ if(e.code==='Space') space=true; });
    window.addEventListener('keyup', (e)=>{ if(e.code==='Space') space=false; });

    const toWorld = (e) => this.renderer.screenToWorld(e.clientX, e.clientY);

    const begin = (e) => {
      if (!this.project) return;
      canvas.setPointerCapture?.(e.pointerId);
      const pt = toWorld(e);
      if (space || this.activeTool === 'move' || e.button === 1) {
        panning = true; last = { x:e.clientX, y:e.clientY }; return;
      }
      if (this.activeTool === 'eyedropper') {
        this.pickColorAt(pt.x, pt.y);
        return;
      }
      if (this.activeTool === 'fill') {
        this.fillAt(Math.floor(pt.x), Math.floor(pt.y));
        this.commitStroke();
        return;
      }
      if (this.activeTool === 'text') {
        this.placeTextAt(pt.x, pt.y);
        return;
      }
      drawing = true;
      last = pt;
      this.drawing?.beginStroke?.(pt, e.pressure ?? 0.5, this.activeTool, this.brushes?.state);
    };
    const move = (e) => {
      const pt = toWorld(e);
      if (panning && last) {
        const dx = e.clientX - last.x, dy = e.clientY - last.y;
        this.renderer.camera.x += dx;
        this.renderer.camera.y += dy;
        last = {x:e.clientX,y:e.clientY};
        this.renderer.requestRender();
        this.updateHUD();
        return;
      }
      if (this.renderer) {
        this.renderer.cursor = pt;
        this.renderer.requestRender();
      }
      if (!drawing) return;
      this.drawing?.continueStroke?.(pt, e.pressure ?? 0.5);
    };
    const end = (e) => {
      if (panning) { panning=false; last=null; return; }
      if (!drawing) return;
      drawing = false;
      this.drawing?.endStroke?.();
      this.commitStroke();
    };

    canvas.addEventListener('pointerdown', begin);
    canvas.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    // zoom with wheel
    canvas.addEventListener('wheel', (e) => {
      if (!this.renderer) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const before = this.renderer.screenToWorld(e.clientX, e.clientY);
      this.renderer.camera.zoom = Math.min(20, Math.max(0.05, this.renderer.camera.zoom * factor));
      const after = this.renderer.screenToWorld(e.clientX, e.clientY);
      // keep point under cursor stable
      const z = this.renderer.camera.zoom;
      this.renderer.camera.x += (after.x - before.x) * z;
      this.renderer.camera.y += (after.y - before.y) * z;
      this.renderer.requestRender();
      this.updateHUD();
    }, { passive:false });

    // touch pinch basic
    let pinch = null;
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        const [a,b] = e.touches;
        pinch = { d: Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY), z: this.renderer.camera.zoom };
      }
    }, {passive:false});
    canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinch) {
        e.preventDefault();
        const [a,b] = e.touches;
        const d = Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY);
        this.renderer.camera.zoom = Math.min(20, Math.max(0.05, pinch.z * (d/(pinch.d||d))));
        this.renderer.requestRender(); this.updateHUD();
      }
    }, {passive:false});
    canvas.addEventListener('touchend', ()=>{ pinch=null; }, {passive:true});
  }

  pickColorAt(x,y) {
    if (!this.renderer || !this.project) return;
    const c = this.renderer.compositePixel(Math.floor(x), Math.floor(y));
    if (!c) return;
    const hex = U.rgbaToHex(c[0],c[1],c[2],c[3]);
    this.color?.setPrimary?.(hex);
    this.toast('Cor capturada.');
  }

  fillAt(x,y) {
    const layer = this.layers?.getActive?.();
    if (!layer || layer.locked) { this.toast('Camada bloqueada.'); return; }
    if (this.drawing?.floodFill) {
      this.drawing.floodFill(layer, x, y, this.color?.primary || '#000000');
    } else {
      // fallback simple fill
      const ctx = layer.canvas.getContext('2d');
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = this.color?.primary || '#000000';
      ctx.fillRect(0,0,layer.canvas.width, layer.canvas.height);
      ctx.restore();
      this.renderer?.requestRender();
    }
    this.layers?.renderList?.();
  }

  placeTextAt(x,y) {
    const text = window.prompt('Texto:');
    if (!text) return;
    const layer = this.layers?.getActive?.();
    if (!layer || layer.locked) return;
    const ctx = layer.canvas.getContext('2d');
    const size = Math.max(12, (this.brushes?.state?.size || 24) * 2);
    ctx.save();
    ctx.fillStyle = this.color?.primary || '#ffffff';
    ctx.font = `bold ${size}px sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(text, x, y);
    ctx.restore();
    this.renderer?.requestRender();
    this.commitStroke();
  }

  commitStroke() {
    if (!this.project) return;
    this.history?.push?.();
    this.renderer?.requestRender();
    this.layers?.renderList?.();
    this.animation?.captureFrame?.();
    this.markDirty();
  }

  undo() { this.history?.undo?.(); this.layers?.renderList?.(); this.renderer?.requestRender(); this.markDirty(); }
  redo() { this.history?.redo?.(); this.layers?.renderList?.(); this.renderer?.requestRender(); this.markDirty(); }

  bindMisc() {
    this.els.btnClearLayer && this.els.btnClearLayer.title = 'Limpar camada';
  }

  updateHUD() {
    if (this.els.zoomLabel && this.renderer) this.els.zoomLabel.textContent = Math.round(this.renderer.camera.zoom * 100) + '%';
    if (this.els.zoomRange && this.renderer) this.els.zoomRange.value = String(Math.round(this.renderer.camera.zoom * 100));
    if (this.els.rotationLabel && this.renderer) this.els.rotationLabel.textContent = Math.round((this.renderer.camera.rotation||0)*180/Math.PI) + '?';
    if (this.els.toolHint && !this.els.toolHint.textContent) this.els.toolHint.textContent = 'Pincel';
  }

  toast(msg) {
    if (ASP.UI?.toast) { ASP.UI.toast(msg); return; }
    let box = document.getElementById('toastBox');
    if (!box) { box = document.createElement('div'); box.id='toastBox'; box.style.cssText='position:fixed;right:16px;bottom:16px;display:flex;flex-direction:column;gap:8px;z-index:99999;'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText='background:#1e2128;color:#fff;padding:10px 14px;border-radius:10px;border:1px solid #333;box-shadow:0 8px 24px rgba(0,0,0,.35);font:13px sans-serif;opacity:.98;transition:opacity .2s';
    box.appendChild(t);
    setTimeout(()=>{ t.style.opacity='0'; setTimeout(()=>t.remove(),250); }, 1800);
  }
}

window.ASP = window.ASP || {};
ASP.UIController = UIController;
})();
