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
    this.bindNewCanvasModal();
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
      const empty = this.els.galleryEmpty;
      const foldersEl = this.els.galleryFolders;
      const recentEl = this.els.galleryRecent;
      if (!grid) return;
      const q = (this.els.gallerySearch?.value || this.els.gallerySearchInput?.value || '').trim().toLowerCase();
      const filter = this.galleryFilter || 'all';
      let all = [];
      try { all = await ASP.Storage.listProjects(); } catch(e){ console.warn(e); all=[]; }
      all.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));

      // recent
      if (recentEl) {
        recentEl.innerHTML='';
        all.slice(0,6).forEach(p=>{
          const b=document.createElement('button');
          b.className='recent-chip';
          b.innerHTML = `<span class="dot"></span><span class="name">${this.escape(p.name||'Sem nome')}</span>`;
          b.onclick=()=>this.openProject(p.id);
          recentEl.appendChild(b);
        });
      }
      // folders chips
      const folders = Array.from(new Set(all.map(p=>p.folder).filter(Boolean))).sort((a,b)=>a.localeCompare(b,'pt-BR'));
      if (foldersEl){
        foldersEl.innerHTML='';
        const makeChip=(label,val)=>{ const b=document.createElement('button'); b.className='folder-chip'+(filter===val?' active':''); b.textContent=label; b.onclick=()=>{ this.galleryFilter=val; this.renderProjects(); }; foldersEl.appendChild(b); };
        makeChip('Tudo','all');
        makeChip('Sem pasta','none');
        makeChip('Pastas','folders');
        folders.forEach(f=> makeChip(f, 'folder:'+f));
      }

      grid.innerHTML = '';
      let items = all.filter(p => {
        const name=(p.name||'').toLowerCase();
        if (q && !name.includes(q)) return false;
        if (filter==='all') return true;
        if (filter==='none') return !p.folder;
        if (filter==='folders') return true;
        if (filter.startsWith('folder:')) return p.folder === filter.slice(7);
        return true;
      });
      items.sort((a,b)=> (b.updatedAt||0)-(a.updatedAt||0));

      if (filter === 'folders' && !q) {
        if (!folders.length) { empty && (empty.style.display='flex'); this._setEmptyHint(empty,'Nenhuma pasta','Crie uma pasta para organizar seus projetos.'); return; }
        empty && (empty.style.display='none');
        folders.forEach(folder => {
          const count = all.filter(p=>p.folder===folder).length;
          const card = document.createElement('div'); card.className='project-card folder-card';
          card.innerHTML = `<div class="project-thumb folder-thumb"><div class="folder-glyph">??</div></div>
            <div class="project-meta"><div class="project-name">${U.escape(folder)}</div><div class="project-sub">${count} projeto(s)</div></div>`;
          card.querySelector('.project-thumb').onclick = ()=>{ this.galleryFilter='folder:'+folder; this.renderProjects(); };
          card.onclick = ()=>{ this.galleryFilter='folder:'+folder; this.renderProjects(); };
          grid.appendChild(card);
        });
        return;
      }

      const make = (title, sub, cls, onClick) => {
        const card = document.createElement('div');
        card.className = 'project-card ' + (cls||'');
        card.innerHTML = `
          <div class="project-thumb thumb-new">
            <div class="thumb-plus">${cls==='import-tile'?'??':'?'}</div>
            <div class="thumb-label">${U.escape(title)}</div>
          </div>
          <div class="project-meta">
            <div class="project-name">${U.escape(title)}</div>
            <div class="project-sub">${U.escape(sub)}</div>
          </div>`;
        card.onclick = onClick;
        grid.appendChild(card);
      };

      if (!q) {
        make('Novo desenho', 'Criar canvas', 'new-tile', ()=> this.openNewProject());
        make('Importar imagem', 'Abrir arquivo', 'import-tile', ()=> this.els.importImageInput?.click());
      }

      if (!items.length && q) { empty && (empty.style.display='flex'); this._setEmptyHint(empty,'Nada encontrado','Tente outro nome.'); return; }
      empty && (empty.style.display='none');

      items.forEach(p => {
        const card = document.createElement('div');
        card.className = 'project-card';
        const thumb = p.thumbnail
          ? `<div class="project-thumb"><img src="${p.thumbnail}" alt="thumb" loading="lazy"/>${p.folder?`<span class="gallery-folder-badge">${U.escape(p.folder)}</span>`:''}</div>`
          : `<div class="project-thumb"><div class="project-thumb-empty">Sem preview</div>${p.folder?`<span class="gallery-folder-badge">${U.escape(p.folder)}</span>`:''}</div>`;
        const date = new Date(p.updatedAt||p.createdAt||Date.now()).toLocaleString('pt-BR');
        const meta = `${p.width||0}?${p.height||0} ? ${p.dpi||300} DPI`;
        card.innerHTML = `
          ${thumb}
          <div class="project-meta">
            <div class="project-name">${U.escape(p.name || 'Sem nome')}</div>
            <div class="project-sub">${meta}</div>
            <div class="project-sub subtle">${date}</div>
            <div class="project-actions">
              <button class="mini-btn" data-action="open">Abrir</button>
              <button class="mini-btn" data-action="menu">?</button>
            </div>
          </div>`;
        card.querySelector('[data-action="open"]').onclick = (e)=>{ e.stopPropagation(); this.openProject(p.id); };
        card.querySelector('[data-action="menu"]').onclick = (e)=>{ e.stopPropagation(); this.showProjectMenu(p, e.currentTarget); };
        card.onclick = ()=> this.openProject(p.id);
        grid.appendChild(card);
      });

  showProjectMenu(p, anchor){
    document.querySelectorAll('.project-menu').forEach(m=>m.remove());
    const menu=document.createElement('div'); menu.className='project-menu';
    menu.innerHTML=`<button data-act="open">Abrir</button><button data-act="rename">Renomear</button><button data-act="move">Mover p/ pasta</button><button data-act="dup">Duplicar</button><button class="danger" data-act="del">Excluir</button>`;
    document.body.appendChild(menu);
    const r=anchor.getBoundingClientRect();
    menu.style.position='fixed'; menu.style.top=(r.bottom+6)+'px'; menu.style.left=Math.min(r.left, window.innerWidth-180)+'px'; menu.style.zIndex=9999;
    const close=()=>{ menu.remove(); document.removeEventListener('click', close, true); };
    setTimeout(()=>document.addEventListener('click', close, true),0);
    menu.querySelector('[data-act="open"]').onclick=()=>{ close(); this.openProject(p.id); };
    menu.querySelector('[data-act="rename"]').onclick=()=>{ close(); this.renameProject(p.id); };
    menu.querySelector('[data-act="move"]').onclick=()=>{ close(); this.moveProjectToFolder(p.id); };
    menu.querySelector('[data-act="dup"]').onclick=()=>{ close(); this.duplicateProject(p.id); };
    menu.querySelector('[data-act="del"]').onclick=()=>{ close(); this.deleteProject(p.id); };
  }
  async duplicateProject(id) {
    const p = await ASP.Storage.getProject(id); if(!p) return;
    const clone = JSON.parse(JSON.stringify(p));
    clone.id = U.uid('proj');
    clone.name = (p.name||'Projeto') + ' copia';
    clone.createdAt = Date.now(); clone.updatedAt = Date.now();
    await ASP.Storage.putProject(clone);
    await this.renderProjects();
    this.setStatus('Projeto duplicado', 'ok');
  }
  async deleteProject(id) {
    const ok = await this.confirmBox('Excluir este projeto? Essa acao nao pode ser desfeita.', 'Excluir projeto');
    if(!ok) return;
    await ASP.Storage.deleteProject(id);
    if (this.project?.id === id) this.project = null;
    await this.renderProjects();
    this.setStatus('Projeto excluido', 'ok');
  }
  async renameProject(id) {
    const p = await ASP.Storage.getProject(id); if(!p) return;
    const name = await this.promptBox('Novo nome do projeto:', p.name || 'Projeto', 'Renomear projeto');
    if (name == null) return;
    p.name = (name.trim() || p.name || 'Projeto');
    p.updatedAt = Date.now();
    await ASP.Storage.putProject(p);
    if (this.project?.id === p.id) { this.project.name = p.name; this.syncProjectMeta(); this.draw?.requestRender?.(); }
    await this.renderProjects();
  }
  async moveProjectToFolder(id) {
    const p = await ASP.Storage.getProject(id); if(!p) return;
    const folder = await this.promptBox('Nome da pasta (vazio = sem pasta):', p.folder || '', 'Mover para pasta');
    if (folder == null) return;
    p.folder = (folder || '').trim();
    p.updatedAt = Date.now();
    await ASP.Storage.putProject(p);
    await this.renderProjects();
  }

  openNewProject() {
    const m = this.els.newProjectModal; if(!m) return;
    this.els.newProjectName && (this.els.newProjectName.value = `Projeto ${new Date().toLocaleDateString('pt-BR')}`);
    this._renderPresetGrid(this._newCanvasCat || 'illustration');
    const first = this.els.presetGrid?.querySelector('.preset-card');
    if (first) this._applyPresetCard(first);
    else { this.els.newW && (this.els.newW.value = 1080); this.els.newH && (this.els.newH.value = 1920); this._syncNewProjectSummary(); }
    m.classList.remove('hidden');
    setTimeout(()=>this.els.newProjectName?.focus(), 50);
  }
  closeNewProject() {
    this.els.newProjectModal?.classList.add('hidden');
  }
  _getBgValue() {
    const active = this.$('.bg-choice.active', this.els.newProjectModal) || document.querySelector('.bg-choice.active');
    const t = active?.dataset?.bg || 'white';
    if (t==='transparent') return 'transparent';
    if (t==='color') return (this.els.npBgColor||document.getElementById('npBgColor'))?.value || '#1a1a1a';
    return '#ffffff';
  }
  _syncNewProjectSummary() {
    const w = parseInt((this.els.npW||document.getElementById('npW'))?.value,10)||2048;
    const h = parseInt((this.els.npH||document.getElementById('npH'))?.value,10)||2048;
    const dpi = parseInt((this.els.npDpi||document.getElementById('npDpi'))?.value,10)||300;
    const bg = this._getBgValue();
    const bgLabel = bg==='transparent' ? 'Transparente' : (bg==='#ffffff' ? 'Branco' : 'Cor');
    const el = this.els.npSummary || document.getElementById('npSummary');
    if (el) el.textContent = `${w} ? ${h} px ? ${dpi} DPI ? ${bgLabel}`;
    // orientation
    this.$$('.orientation-seg .seg').forEach(b=>{
      const o=b.dataset.orient;
      const on = (o==='square'&&w===h) || (o==='landscape'&&w>h) || (o==='portrait'&&h>w);
      b.classList.toggle('active', on);
    });
  }
  _renderPresetGrid(cat='illustration') {
    const grid = this.els.presetGrid || document.getElementById('presetGrid');
    if (!grid) return;
    const PRESETS = {
      illustration: [
        {name:'Tela', w:1024,h:1024, dpi:72, desc:'1024 ? 1024 px'},
        {name:'Ilustra??o A4 (retrato)', w:2894,h:4093, dpi:350, desc:'A4 350dpi'},
        {name:'Ilustra??o A4 (paisagem)', w:4093,h:2894, dpi:350, desc:'A4 350dpi'},
        {name:'Papel de parede (celular)', w:1440,h:3200, dpi:72, desc:'1440 ? 3200'},
        {name:'Papel de parede (PC)', w:3840,h:2160, dpi:72, desc:'3840 ? 2160 (4K)'},
        {name:'Retrato 3:4', w:1536,h:2048, dpi:300, desc:'1536 ? 2048'},
        {name:'Paisagem 4:3', w:2048,h:1536, dpi:300, desc:'2048 ? 1536'},
        {name:'Quadrado 1:1', w:2048,h:2048, dpi:300, desc:'2048 ? 2048'},
        {name:'Story 9:16', w:1080,h:1920, dpi:72, desc:'1080 ? 1920'},
      ],
      comic: [
        {name:'P?gina mang? (retrato)', w:2480,h:3508, dpi:300, desc:'B4/A4 300dpi'},
        {name:'Webtoon', w:800,h:1280, dpi:72, desc:'800 ? 1280'},
        {name:'Tira c?mica', w:1600,h:800, dpi:300, desc:'1600 ? 800'},
        {name:'Quadro 1:1', w:2000,h:2000, dpi:300, desc:'2000 ? 2000'},
      ],
      print: [
        {name:'A3 (retrato)', w:3508,h:4961, dpi:300, desc:'A3 300dpi'},
        {name:'A4 (retrato)', w:2480,h:3508, dpi:300, desc:'A4 300dpi'},
        {name:'A5 (retrato)', w:1748,h:2480, dpi:300, desc:'A5 300dpi'},
        {name:'Cart?o postal', w:1748,h:1240, dpi:300, desc:'6x4 in 300dpi'},
      ],
      social: [
        {name:'Post Instagram 1:1', w:1080,h:1080, dpi:72, desc:'1080 ? 1080'},
        {name:'Post retrato 4:5', w:1080,h:1350, dpi:72, desc:'1080 ? 1350'},
        {name:'Story/Reels 9:16', w:1080,h:1920, dpi:72, desc:'1080 ? 1920'},
        {name:'YouTube Thumb', w:1280,h:720, dpi:72, desc:'1280 ? 720'},
        {name:'Banner X/Header', w:1500,h:500, dpi:72, desc:'1500 ? 500'},
      ],
      screen: [
        {name:'HD 1280?720', w:1280,h:720, dpi:72, desc:'16:9'},
        {name:'Full HD 1920?1080', w:1920,h:1080, dpi:72, desc:'16:9'},
        {name:'2K 2560?1440', w:2560,h:1440, dpi:72, desc:'16:9'},
        {name:'4K 3840?2160', w:3840,h:2160, dpi:72, desc:'16:9'},
        {name:'iPad', w:2048,h:2732, dpi:264, desc:'2048 ? 2732'},
      ],
      animation: [
        {name:'Anima??o HD', w:1280,h:720, dpi:72, desc:'1280 ? 720'},
        {name:'Anima??o Full HD', w:1920,h:1080, dpi:72, desc:'1920 ? 1080'},
        {name:'Anima??o quadrada', w:1080,h:1080, dpi:72, desc:'1080 ? 1080'},
        {name:'Sticker animado', w:512,h:512, dpi:72, desc:'512 ? 512'},
      ]
    };
    const items = PRESETS[cat] || PRESETS.illustration;
    grid.innerHTML = '';
    items.forEach(p => {
      const card = document.createElement('button');
      card.type='button';
      card.className='preset-card';
      const max=44;
      const scale = Math.min(max/p.w, max/p.h);
      const pw=Math.max(10, Math.round(p.w*scale));
      const ph=Math.max(10, Math.round(p.h*scale));
      card.innerHTML = `<div class="preset-icon"><div class="paper" style="width:${pw}px;height:${ph}px"></div></div>
        <div class="preset-name">${U.escape(p.name)}</div>
        <div class="preset-meta">${U.escape(p.desc||'')}</div>`;
      card.onclick = () => {
        grid.querySelectorAll('.preset-card').forEach(c=>c.classList.remove('active'));
        card.classList.add('active');
        const wEl=this.els.npW||document.getElementById('npW');
        const hEl=this.els.npH||document.getElementById('npH');
        const dEl=this.els.npDpi||document.getElementById('npDpi');
        if(wEl) wEl.value=p.w; if(hEl) hEl.value=p.h; if(dEl) dEl.value=p.dpi;
        this._syncNewProjectSummary();
      };
      grid.appendChild(card);
    });
  }

  bindNewCanvasModal() {
    const on=(el,ev,fn)=>el&&el.addEventListener(ev,fn);
    on(this.els.btnCreateProject,'click', ()=> this.createProjectFromModal());
    on(this.els.btnCancelNewProject,'click', ()=> this.closeNewProject());
    this.els.newProjectModal?.addEventListener('click',(e)=>{ if(e.target===this.els.newProjectModal) this.closeNewProject(); });
    // category tabs
    this.els.canvasCatTabs?.querySelectorAll('[data-cat]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        this.els.canvasCatTabs.querySelectorAll('[data-cat]').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        this._npCat = btn.dataset.cat;
        this.renderNewCanvasPresets();
      });
    });
    // presets click (delegation)
    on(this.els.presetGrid,'click',(e)=>{
      const card=e.target.closest('.preset-card'); if(!card) return;
      this.applyPreset(card.dataset.preset);
      this.els.presetGrid.querySelectorAll('.preset-card').forEach(c=>c.classList.toggle('active', c===card));
    });
    // custom inputs
    const sync=()=>{ this.updateNewCanvasPreview(); this.updateOrientationButtons(); };
    ['newW','newH','newDpi','newBg','newBgColor'].forEach(id=>{ const el=this.els[id]; if(!el) return; el.addEventListener('input',sync); el.addEventListener('change',sync); });
    // orientation
    this.$$('.seg[data-orient]').forEach(btn=>btn.addEventListener('click',()=>{
      const o=btn.dataset.orient; const w=parseInt(this.els.newW.value,10)||1080; const h=parseInt(this.els.newH.value,10)||1080;
      if(o==='portrait' && w>h){ this.els.newW.value=h; this.els.newH.value=w; }
      if(o==='landscape' && h>w){ this.els.newW.value=h; this.els.newH.value=w; }
      sync();
    }));
    // bg choices
    this.els.newProjectModal?.querySelectorAll('.bg-choice').forEach(btn=>{
      btn.addEventListener('click',()=>{
        this.els.newProjectModal.querySelectorAll('.bg-choice').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        const bg=btn.dataset.bg;
        if(this.els.newBg) this.els.newBg.value = bg==='custom' ? (this.els.newBgColor?.value||'#ffffff') : bg;
        sync();
      });
    });
    // recent/folders side buttons
    on(this.els.btnRecent,'click', ()=>{ this.galleryFilter='all'; this.renderProjects(); this.els.gallerySearch?.focus(); });
    on(this.els.btnFolders,'click', ()=>{ this.galleryFilter='folders'; this.renderProjects(); });
  }

  newProject(name='Novo desenho', width=2048, height=2048, bg='#ffffff', dpi=300) {
    const id = (ASP.U && ASP.U.uid ? ASP.U.uid('proj') : ('proj_' + Date.now() + '_' + Math.random().toString(36).slice(2,8)));
    const now = Date.now();
    const layerId = (ASP.U && ASP.U.uid ? ASP.U.uid('layer') : ('layer_' + now));
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    // background as a base layer for solid colors; transparent stays transparent
    if (bg && bg !== 'transparent') {
      ctx.fillStyle = bg;
      ctx.fillRect(0,0,width,height);
    }
    const dataUrl = canvas.toDataURL('image/png');
    const project = {
      id, name, width, height, dpi: dpi||300, bg: bg||'#ffffff',
      createdAt: now, updatedAt: now, folder: this.galleryFilter?.startsWith('folder:') ? this.galleryFilter.slice(7) : (this.galleryFilter==='none'? '' : (this._activeFolder||'')),
      layers: [
        { id: layerId, name: 'Camada 1', visible: true, opacity: 1, blend: 'source-over', locked: false, data: dataUrl }
      ],
      activeLayerId: layerId,
      thumb: dataUrl,
      meta: { version: 1, app: 'ArtStudioPro' }
    };
    return project;
  }
  async createProjectFromModal() {
    const name = ((this.els.npName||document.getElementById('npName'))?.value || 'Novo desenho').trim() || 'Novo desenho';
    const w = Math.min(8000, Math.max(1, parseInt((this.els.npW||document.getElementById('npW'))?.value,10)||2048));
    const h = Math.min(8000, Math.max(1, parseInt((this.els.npH||document.getElementById('npH'))?.value,10)||2048));
    const dpi = Math.min(600, Math.max(72, parseInt((this.els.npDpi||document.getElementById('npDpi'))?.value,10)||300));
    const bg = this._getBgValue();
    const proj = this.newProject(name, w, h, bg, dpi);
    await ASP.Storage.saveProject(proj);
    this.closeNewProject();
    await this.loadProject(proj);
    this.showToast('Desenho criado.');
  }

  async openProject(id) {
    const p = await ASP.Storage.getProject(id);
    if (!p) { this.showToast('Projeto n?o encontrado.'); return; }
    await this.loadProject(p);
  }
  async loadProject(project) {
    if (!project) return;
    // normalize
    project.layers = Array.isArray(project.layers) && project.layers.length ? project.layers : [{
      id: ASP.Utils.uid('layer'), name:'Camada 1', visible:true, opacity:1, blend:'source-over', locked:false,
      data: project.thumb || null
    }];
    project.activeLayerId = project.activeLayerId || project.layers[0].id;
    this.project = project;
    ASP.state.project = project;
    // ensure drawing exists
    if (!ASP.drawing) {
      // wait for drawing module
      if (ASP.Drawing && ASP.Drawing.create) { ASP.drawing = ASP.Drawing.create(); }
    }
    if (ASP.drawing && typeof ASP.drawing.loadProject === 'function') {
      ASP.drawing.loadProject(project);
    } else if (ASP.drawing && typeof ASP.drawing.setProject === 'function') {
      ASP.drawing.setProject(project);
    } else {
      // fallback: store and let drawing pick up
      ASP._pendingProject = project;
    }
    // apply meta
    if (this.els.canvasW) this.els.canvasW.value = project.width || 2048;
    if (this.els.canvasH) this.els.canvasH.value = project.height || 2048;
    this.showEditor();
    this.renderLayers();
    this.renderTimeline();
    this.syncProjectMeta();
    this.updateBrushCursor();
    this.showToast('Projeto aberto.');
  }
  async confirmDeleteProject(id) { return this.deleteProject(id); }
  }
  }

  window.ASP = window.ASP || {};
  ASP.UI = UI;

  window.addEventListener('DOMContentLoaded', async () => {
    try {
      const ui = new UI();
      await ui.init();
      window.__artstudio_ui = ui;
    } catch (e) {
      console.error('ArtStudio boot error', e);
      const msg = (e && (e.stack || e.message)) ? (e.stack || e.message) : String(e);
      document.body.innerHTML = '<pre style="color:#fff;background:#111;padding:16px;white-space:pre-wrap">' + msg.replace(/[<&>]/g, c=>({"<":"&lt;",">":"&gt;","&":"&amp;"}[c])) + '</pre>';
    }
  });
})();
