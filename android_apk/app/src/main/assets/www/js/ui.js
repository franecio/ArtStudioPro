/* ArtStudio Pro - UI controller (v1.0.2 enhanced) */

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

      this._activeFolder = '';

      this._selectedPreset = null;

      this.engine = null;

      this._dirty = false;

      this._saveTimer = null;

      this._lastSavedAt = 0;

      this.cacheEls();

    }

    el(id){ return document.getElementById(id); }

    cacheEls() {

      this.els = {

        galleryView: this.el('galleryView'),

        editorView: this.el('editorView'),

        projectsGrid: this.el('projectsGrid'),

        projectsEmpty: this.el('projectsEmpty'),

        searchProjects: this.el('searchProjects'),

        galleryFilter: this.el('galleryFilter'),

        sortProjects: this.el('sortProjects'),

        newProjectBtn: this.el('btnNewProject'),

        importProjectBtn: this.el('btnImportImage'),

        openFileBtn: this.el('btnOpenProject'),

        btnNewFolder: this.el('btnNewFolder'),

        backGalleryBtn: this.el('btnBackGallery'),

        projectNameLabel: this.el('projectNameLabel'),

        canvasInfoLabel: this.el('canvasInfoLabel'),

        zoomLabel: this.el('zoomLabel'),

        statusText: this.el('statusText'),

        saveProjectBtn: this.el('btnSaveProject'),

        exportBtn: this.el('btnExport'),

        shareBtn: this.el('btnShare'),

        undoBtn: this.el('btnUndo'),

        redoBtn: this.el('btnRedo'),

        tabDraw: this.el('tabDraw'),

        tabAnimate: this.el('tabAnimate'),

        drawWorkspace: this.el('drawWorkspace'),

        animateWorkspace: this.el('animateWorkspace'),

        brushSize: this.el('brushSize'),

        brushOpacity: this.el('brushOpacity'),

        brushHardness: this.el('brushHardness'),

        brushSpacing: this.el('brushSpacing'),

        brushStabilizer: this.el('brushStabilizer'),

        brushSizeValue: this.el('brushSizeValue'),

        brushOpacityValue: this.el('brushOpacityValue'),

        brushHardnessValue: this.el('brushHardnessValue'),

        brushSpacingValue: this.el('brushSpacingValue'),

        stabilizerValue: this.el('stabilizerValue'),

        activeBrushName: this.el('activeBrushName'),

        colorHex: this.el('colorHex'),

        secondaryHex: this.el('secondaryHex'),

        swapColors: this.el('swapColors'),

        toolButtons: Array.from(document.querySelectorAll('[data-tool]')),

        categoryBtns: Array.from(document.querySelectorAll('.brush-cat')),

        brushLibrary: this.el('brushLibrary'),

        layersList: this.el('layersList'),

        addLayerBtn: this.el('addLayerBtn'),

        deleteLayerBtn: this.el('deleteLayerBtn'),

        duplicateLayerBtn: this.el('duplicateLayerBtn'),

        clearLayerBtn: this.el('clearLayerBtn'),

        layerOpacity: this.el('layerOpacity'),

        layerOpacityValue: this.el('layerOpacityValue'),

        layerBlendMode: this.el('layerBlendMode'),

        timelinePanel: this.el('timelinePanel'),

        canvasWrap: this.el('canvasWrap'),

        mainCanvas: this.el('mainCanvas'),

        overlayCanvas: this.el('overlayCanvas'),

        cursorCanvas: this.el('cursorCanvas'),

        zoomRange: this.el('zoomRange'),

        zoomValue: this.el('zoomValue'),

        rotationRange: this.el('rotationRange'),

        rotationValue: this.el('rotationValue'),

        fitScreenBtn: this.el('fitScreenBtn'),

        resetViewBtn: this.el('resetViewBtn'),

        flipHBtn: this.el('flipHBtn'),

        flipVBtn: this.el('flipVBtn'),

        symmetryMode: this.el('symmetryMode'),

        brushSearch: this.el('brushSearch'),

        brushCategory: this.el('brushCategory'),

        recentColors: this.el('recentColors'),

        paletteRow: this.el('paletteRow'),

        brushPreview: this.el('brushPreview'),

        newProjectModal: this.el('newProjectModal'),

        btnCancelNewProject: this.el('btnCancelNewProject'),

        btnCreateProject: this.el('btnCreateProject'),

        npName: this.el('newProjectName'),

        npW: this.el('newW'),

        npH: this.el('newH'),

        npDpi: this.el('newDpi'),

        npBg: this.el('newBg'),

        npBgColor: this.el('newBgColor'),

        presetGrid: this.el('presetGrid'),

        canvasCatTabs: Array.from(document.querySelectorAll('[data-canvas-cat]')),

        newProjectName: this.el('newProjectName'),

        newW: this.el('newW'),

        newH: this.el('newH'),

        newDpi: this.el('newDpi'),

        newBg: this.el('newBg'),

        newBgColor: this.el('newBgColor'),

        customBgSwatch: this.el('customBgSwatch'),

        importImageInput: this.el('fileImportImage'),

        openProjectInput: this.el('fileOpenProject'),

        fpsInput: this.el('fpsInput'),

        framePrevBtn: this.el('framePrevBtn'),

        framePlayBtn: this.el('framePlayBtn'),

        frameNextBtn: this.el('frameNextBtn'),

        addFrameBtn: this.el('addFrameBtn'),

        duplicateFrameBtn: this.el('duplicateFrameBtn'),

        deleteFrameBtn: this.el('deleteFrameBtn'),

        onionSkinBtn: this.el('onionSkinBtn'),

        exportGifBtn: this.el('exportGifBtn'),

        exportPngSeqBtn: this.el('exportPngSeqBtn'),

        exportSpriteBtn: this.el('exportSpriteBtn'),

        projectMenu: this.el('projectMenu'),

      };

      this.els.newProjectName = this.els.npName;

      this.els.newW = this.els.npW;

      this.els.newH = this.els.npH;

      this.els.newDpi = this.els.npDpi;

      this.els.newBg = this.els.npBg;

      this.els.newBgColor = this.els.npBgColor;

    }



    toast(msg) {

      let t = document.querySelector('.toast');

      if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }

      t.textContent = msg;

      t.classList.add('show');

      clearTimeout(this._toastT); this._toastT = setTimeout(()=>t.classList.remove('show'), 1600);

    }

    escape(s){ return (window.ASP?.Utils?.escape ? ASP.Utils.escape(String(s||'')) : String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))); }

    confirmBox(message, title){

      return new Promise(resolve=>{

        const ok = window.confirm((title?title+'\n\n':'') + (message||'Confirmar?'));

        resolve(ok);

      });

    }

    promptBox(message, def, title){

      return new Promise(resolve=>{

        const v = window.prompt((title?title+'\n\n':'') + (message||''), def||'');

        resolve(v);

      });

    }

    setStatus(msg){ if(this.els && this.els.statusText) this.els.statusText.textContent = msg; const m=this.el('statusText'); if(m) m.textContent=msg; }



    async init() {

      await ASP.Storage.init?.();

      await ASP.BrushEngine.init?.();

      this.engine = ASP.drawing;

      this.bindGallery();

      this.bindNewCanvasModal();

      this.bindEditor();

      this.bindColor();

      
      this.bindBrushCatalog();
this.bindBrushes();

      this.bindAnimationExport();

      this.buildPresetGrid('illustration');

      this.setActiveTool('brush');

      this.showGallery();

      await this.renderProjects();

      this.renderColorUI();

      this.loop();

      window.addEventListener('resize', ()=> this.resizeEditor());

      window.addEventListener('beforeunload', (e)=>{ if(this._dirty){ this._saveNow(true); } });

      document.addEventListener('visibilitychange', ()=>{ if(document.hidden) this._saveNow(true); });

    }



    showGallery() {

      this.view = 'gallery';

      this.els.galleryView?.classList.remove('hidden');

      this.els.editorView?.classList.add('hidden');

      this.setStatus('Galeria');

      this.renderProjects();

    }

    showEditor() {

      this.view = 'editor';

      this.els.galleryView?.classList.add('hidden');

      this.els.editorView?.classList.remove('hidden');

      this.resizeEditor();

      this.renderLayers();

      this.syncProjectMeta();

      this.markDirtyRender();

      this.setStatus('Pronto');

      setTimeout(()=>this.resizeEditor(), 30);

    }



    bindGallery(){

      const on=(el,ev,fn)=>el&&el.addEventListener(ev,fn);

      on(this.els.newProjectBtn,'click', ()=> this.openNewProject());

      on(this.els.importProjectBtn,'click', ()=> this.els.importImageInput?.click());

      on(this.els.openFileBtn,'click', ()=> this.els.openProjectInput?.click());

      on(this.els.btnNewFolder,'click', ()=> this.createFolder());

      on(this.els.searchProjects,'input', ()=> this.renderProjects());

      on(this.els.galleryFilter,'change', ()=> { this.galleryFilter = this.els.galleryFilter.value; this.renderProjects(); });

      on(this.els.sortProjects,'change', ()=> this.renderProjects());

      on(this.els.backGalleryBtn,'click', async ()=> { await this._saveNow(true); this.showGallery(); });

      on(this.els.importImageInput,'change', (e)=> this.handleImportImage(e));

      on(this.els.openProjectInput,'change', (e)=> this.handleOpenProjectFile(e));



      this.galleryFilter = this.els.galleryFilter?.value || 'all';

      // Quick filter chips from top tabs if present

      document.querySelectorAll('[data-gallery-filter]').forEach(btn=>{

        btn.addEventListener('click', ()=>{

          const v = btn.getAttribute('data-gallery-filter');

          if(this.els.galleryFilter){ this.els.galleryFilter.value = v; this.galleryFilter=v; }

          document.querySelectorAll('[data-gallery-filter]').forEach(b=>b.classList.toggle('active', b===btn));

          this.renderProjects();

        });

      });

    }



    async renderProjects() {

      const grid = this.els.projectsGrid;

      const empty = this.els.projectsEmpty;

      if (!grid) return;

      const q = (this.els.searchProjects?.value || '').toLowerCase().trim();

      const filter = this.els.galleryFilter?.value || this.galleryFilter || 'all';

      const sort = this.els.sortProjects?.value || 'updated-desc';

      let items = await ASP.Storage.listProjects();

      items = (items||[]).filter(p => !q || (p.name||'').toLowerCase().includes(q));

      if (filter === 'recent') items = items.filter(p => (Date.now() - (p.updatedAt||p.createdAt||0)) < 1000*60*60*24*14);

      if (filter === 'favorites') items = items.filter(p => !!p.favorite);

      if (filter === 'foldered') items = items.filter(p => !!p.folder);

      if (filter === 'unfiled' || filter==='none') items = items.filter(p => !p.folder);

      if (filter.startsWith('folder:')) {

        const f = filter.slice(7);

        items = items.filter(p => (p.folder||'') === f);

      }

      items.sort((a,b)=>{

        const an=(a.name||'').toLowerCase(), bn=(b.name||'').toLowerCase();

        const au=a.updatedAt||a.createdAt||0, bu=b.updatedAt||b.createdAt||0;

        const ac=a.createdAt||0, bc=b.createdAt||0;

        if (sort==='updated-asc') return au-bu;

        if (sort==='name-asc') return an.localeCompare(bn);

        if (sort==='name-desc') return bn.localeCompare(an);

        if (sort==='created-desc') return bc-ac;

        return bu-au;

      });



      const all = await ASP.Storage.listProjects();

      this._refreshFolderChips(all||[]);



      grid.innerHTML = '';

      // New card

      const make = document.createElement('button');

      make.className = 'project-card project-card-new';

      make.innerHTML = `<div class="project-thumb project-thumb-empty"><span class="plus">+</span></div><div class="project-meta"><div class="project-name">Novo desenho</div><div class="project-sub">Criar canvas</div></div>`;

      make.onclick = ()=> this.openNewProject();

      grid.appendChild(make);



      // Import card

      const imp = document.createElement('button');

      imp.className = 'project-card project-card-new';

      imp.innerHTML = `<div class="project-thumb project-thumb-empty"><span class="plus">?</span></div><div class="project-meta"><div class="project-name">Importar imagem</div><div class="project-sub">Criar a partir de arquivo</div></div>`;

      imp.onclick = ()=> this.els.importImageInput?.click();

      grid.appendChild(imp);



      for (const p of items) {

        const card = document.createElement('div');

        card.className = 'project-card';

        const thumb = p.thumbnail

          ? `<div class="project-thumb"><img src="${p.thumbnail}" alt="thumb"></div>`

          : `<div class="project-thumb project-thumb-empty">??</div>`;

        const date = new Date(p.updatedAt || p.createdAt || Date.now()).toLocaleString('pt-BR');

        const safeName = this.escape(p.name || 'Sem nome');

        const folder = p.folder ? `<span class="meta-pill">${this.escape(p.folder)}</span>` : '';

        const fav = p.favorite ? `<span class="meta-pill">?</span>` : '';

        card.innerHTML = `

          ${thumb}

          <div class="project-meta">

            <div class="project-name" title="${safeName}">${safeName}</div>

            <div class="project-sub">${p.width||0} ? ${p.height||0} ? ${date}</div>

            <div class="project-tags">${fav}${folder}</div>

          </div>

          <button class="project-menu-btn" title="A??es">?</button>

        `;

        card.addEventListener('click', (e)=>{

          if (e.target.closest('.project-menu-btn')) return;

          this.openProject(p.id);

        });

        card.querySelector('.project-menu-btn').addEventListener('click', (e)=>{

          e.stopPropagation();

          this.openProjectMenu(p, e.currentTarget);

        });

        grid.appendChild(card);

      }



      if (empty) empty.style.display = items.length ? 'none' : 'grid';

      this._renderRecent(items);

    }



    _renderRecent(items){

      const wrap = this.els.recentProjects || this.els.recentList;

      if(!wrap) return;

      const list = (items||[]).slice().sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).slice(0,6);

      wrap.innerHTML='';

      for(const p of list){

        const b=document.createElement('button');

        b.className='recent-chip';

        b.innerHTML=`<span class="name">${this.escape(p.name||'Sem nome')}</span>`;

        b.onclick=()=>this.openProject(p.id);

        wrap.appendChild(b);

      }

    }



    _refreshFolderChips(all){

      const sel = this.els.galleryFilter;

      if(!sel) return;

      // Keep base options, append folder options

      const base = [

        ['all','Todos'],['recent','Recentes'],['favorites','Favoritos'],['unfiled','Sem pasta']

      ];

      const folders = Array.from(new Set((all||[]).map(p=>(p.folder||'').trim()).filter(Boolean))).sort((a,b)=>a.localeCompare(b,'pt-BR'));

      const current = sel.value || this.galleryFilter || 'all';

      sel.innerHTML = '';

      for(const [v,l] of base){ const o=document.createElement('option'); o.value=v; o.textContent=l; sel.appendChild(o); }

      if(folders.length){

        const og=document.createElement('optgroup'); og.label='Pastas';

        for(const f of folders){ const o=document.createElement('option'); o.value='folder:'+f; o.textContent=f; og.appendChild(o); }

        sel.appendChild(og);

      }

      sel.value = Array.from(sel.options).some(o=>o.value===current) ? current : 'all';

      this.galleryFilter = sel.value;

      // folder chips row

      const row = this.els.folderChips;

      if(row){

        row.innerHTML='';

        const mk=(label,val)=>{ const b=document.createElement('button'); b.className='folder-chip'+( (sel.value===val)?' active':''); b.textContent=label; b.onclick=()=>{ sel.value=val; this.galleryFilter=val; this.renderProjects(); }; row.appendChild(b); };

        mk('Todos','all');

        for(const f of folders.slice(0,8)) mk(f,'folder:'+f);

      }

    }



    openProjectMenu(project, anchor){

      document.querySelectorAll('.project-menu').forEach(m=>m.remove());

      const menu = document.createElement('div');

      menu.className='project-menu';

      menu.innerHTML = `

        <button data-act="open">Abrir</button>

        <button data-act="rename">Renomear</button>

        <button data-act="dup">Duplicar</button>

        <button data-act="move">Mover para pasta</button>

        <button data-act="fav">${project.favorite ? 'Remover favorito' : 'Favoritar'}</button>

        <button data-act="export">Exportar PNG</button>

        <button data-act="delete" class="danger">Excluir</button>

      `;

      document.body.appendChild(menu);

      const r = anchor.getBoundingClientRect();

      menu.style.position='fixed';

      menu.style.top = Math.min(window.innerHeight-260, r.bottom+8)+'px';

      menu.style.left = Math.min(window.innerWidth-220, r.right-200)+'px';

      menu.style.zIndex='9999';

      const close = ()=>{ menu.remove(); document.removeEventListener('click', onDoc, true); };

      const onDoc=(e)=>{ if(!menu.contains(e.target) && e.target!==anchor) close(); };

      setTimeout(()=>document.addEventListener('click', onDoc, true),0);

      menu.querySelector('[data-act="open"]').onclick=()=>{ close(); this.openProject(project.id); };

      menu.querySelector('[data-act="rename"]').onclick=()=>{ close(); this.renameProject(project.id); };

      menu.querySelector('[data-act="dup"]').onclick=()=>{ close(); this.duplicateProject(project.id); };

      menu.querySelector('[data-act="move"]').onclick=()=>{ close(); this.moveProjectToFolder(project.id); };

      menu.querySelector('[data-act="fav"]').onclick=async()=>{ close(); const p=await ASP.Storage.getProject(project.id); if(!p) return; p.favorite=!p.favorite; p.updatedAt=Date.now(); await ASP.Storage.putProject(p); this.renderProjects(); this.toast(p.favorite?'Favoritado.':'Favorito removido.'); };

      menu.querySelector('[data-act="export"]').onclick=async()=>{ close(); const p=await ASP.Storage.getProject(project.id); if(p) this._exportProjectRecord(p); };

      menu.querySelector('[data-act="delete"]').onclick=()=>{ close(); this.deleteProject(project.id); };

    }



    async renameProject(id) {

      const p = await ASP.Storage.getProject(id); if(!p) return;

      const name = await this.promptBox('Novo nome do projeto:', p.name || 'Projeto', 'Renomear projeto');

      if (name == null) return;

      p.name = (name.trim() || p.name || 'Projeto');

      p.updatedAt = Date.now();

      await ASP.Storage.putProject(p);

      if (this.project?.id === p.id) { this.project.name = p.name; this.syncProjectMeta(); }

      this.renderProjects();

      this.toast('Projeto renomeado.');

    }

    async moveProjectToFolder(id) {

      const p = await ASP.Storage.getProject(id); if(!p) return;

      const folder = await this.promptBox('Nome da pasta (vazio para remover):', p.folder || '', 'Mover para pasta');

      if (folder == null) return;

      p.folder = folder.trim();

      p.updatedAt = Date.now();

      await ASP.Storage.putProject(p);

      this.renderProjects();

      this.toast(p.folder ? 'Projeto movido.' : 'Projeto sem pasta.');

    }

    async duplicateProject(id) {

      const p = await ASP.Storage.getProject(id); if(!p) return;

      const clone = JSON.parse(JSON.stringify(p));

      clone.id = U.uid('proj');

      clone.name = (p.name || 'Projeto') + ' (c?pia)';

      clone.createdAt = Date.now(); clone.updatedAt = Date.now();

      await ASP.Storage.putProject(clone);

      this.renderProjects();

      this.toast('Projeto duplicado.');

    }

    async deleteProject(id) {

      const p = await ASP.Storage.getProject(id); if(!p) return;

      const ok = await this.confirmBox(`Excluir "${p.name || 'Projeto'}"? Essa a??o n?o pode ser desfeita.`, {title:'Excluir projeto', okText:'Excluir', danger:true});

      if (!ok) return;

      await ASP.Storage.deleteProject(id);

      if (this.project?.id === id) { this.project = null; this.showGallery(); }

      this.renderProjects();

      this.toast('Projeto exclu?do.');

    }

    async exportProjectFromGallery(id){

      const p = await ASP.Storage.getProject(id); if(p) this._exportProjectRecord(p);

    }

    async _exportProjectRecord(p){

      // export flattened thumbnail/source if available

      const src = p.thumbnail || (p.layers && (p.layers.find(l=>!l.isGroup)?.dataUrl)) || null;

      if(!src){ this.toast('Projeto sem imagem para exportar.'); return; }

      const a=document.createElement('a');

      a.href=src; a.download = (p.name||'artstudio') + '.png';

      document.body.appendChild(a); a.click(); a.remove();

      this.toast('PNG exportado.');

    }

    async createFolder(){

      const name = await this.promptBox('Nome da nova pasta:', '', 'Nova pasta');

      if(name==null) return;

      const f = name.trim();

      if(!f){ this.toast('Nome inv?lido.'); return; }

      // no folder entity; just switch filter hint

      this._activeFolder = f;

      if(this.els.galleryFilter){

        // ensure option exists next render

        this.galleryFilter = 'folder:'+f;

      }

      this.toast('Pasta pronta. Mova projetos para ela.');

      this.renderProjects();

    }

    async openProject(id){

      const p = await ASP.Storage.getProject(id);

      if(!p){ this.toast('Projeto n?o encontrado.'); return; }

      await this.loadProject(p);

    }

    async loadProject(project){

      this.project = project;

      ASP.state.project = project;

      this.showEditor();

      if (window.ASP.Drawing && ASP.Drawing.loadProject) {

        ASP.Drawing.loadProject(project);

      } else if (window.DrawingEngine && DrawingEngine.loadProject) {

        DrawingEngine.loadProject(project);

      } else {

        // minimal fallback: draw thumbnail/base onto canvas

        this.resizeEditor();

        const c=this.els.mainCanvas, ctx=c?.getContext('2d');

        if(c&&ctx){ ctx.clearRect(0,0,c.width,c.height); ctx.fillStyle=project.bg||'#ffffff'; ctx.fillRect(0,0,c.width,c.height);

          const src=(project.layers||[]).find(l=>l.dataUrl)?.dataUrl || project.thumbnail;

          if(src){ const img=new Image(); img.onload=()=>{ ctx.drawImage(img,0,0,c.width,c.height); }; img.src=src; }

        }

      }

      this.syncProjectMeta();

      this.toast('Projeto aberto.');

    }



    async handleOpenProjectFile(e){

      const f = e.target.files?.[0]; e.target.value='';

      if(!f) return;

      try{

        const text = await f.text();

        const data = JSON.parse(text);

        if(!data || !data.width || !data.height) throw new Error('Arquivo inv?lido');

        data.id = U.uid('proj');

        data.name = data.name || f.name.replace(/\.json$/i,'') || 'Projeto importado';

        data.createdAt = Date.now(); data.updatedAt = Date.now();

        await ASP.Storage.putProject(data);

        this.toast('Projeto importado.');

        await this.renderProjects();

      }catch(err){ console.error(err); this.toast('Falha ao importar projeto.'); }

    }



    async handleImportImage(e){

      const f = e.target.files?.[0]; e.target.value='';

      if(!f) return;

      const url = URL.createObjectURL(f);

      const img = new Image();

      img.onload = async ()=>{

        const w=img.naturalWidth||img.width, h=img.naturalHeight||img.height;

        const c=document.createElement('canvas'); c.width=w; c.height=h;

        const ctx=c.getContext('2d'); ctx.fillStyle='#ffffff'; ctx.fillRect(0,0,w,h); ctx.drawImage(img,0,0,w,h);

        const dataUrl=c.toDataURL('image/png');

        const now=Date.now();

        const project = {

          id: U.uid('proj'),

          name: f.name.replace(/\.[^.]+$/,'') || 'Imagem importada',

          width:w,height:h,dpi:72,bg:'#ffffff', createdAt:now, updatedAt:now, folder:'',

          layers:[{id:U.uid('layer'),name:'Imagem',visible:true,opacity:1,blend:'source-over',dataUrl}],

          activeLayerId:null, thumbnail:dataUrl, meta:{imported:true}

        };

        project.activeLayerId = project.layers[0].id;

        await ASP.Storage.putProject(project);

        URL.revokeObjectURL(url);



    async importImage(file) {

      if (!file) return;

      const url = URL.createObjectURL(file);

      const img = new Image();

      img.onload = async () => {

        const w = img.naturalWidth || img.width;

        const h = img.naturalHeight || img.height;

        const c = document.createElement('canvas');

        c.width = w; c.height = h;

        const ctx = c.getContext('2d');

        ctx.drawImage(img,0,0,w,h);

        const dataUrl = c.toDataURL('image/png');

        const now=Date.now();

        const project = {

          id: U.uid('proj'),

          name: (file.name||'Imagem').replace(/\.[^.]+$/,'') || 'Imagem importada',

          width:w,height:h,dpi:72,bg:'#ffffff', createdAt:now, updatedAt:now, folder:'',

          layers:[{id:U.uid('layer'),name:'Imagem',visible:true,opacity:1,blend:'source-over',dataUrl}],

          activeLayerId:null, strokes:[], guides:{enabled:false}, symmetry:{enabled:false}, animation:{frames:[],fps:12}

        };

        project.activeLayerId = project.layers[0].id;

        URL.revokeObjectURL(url);

        await ASP.Storage.putProject(project);

        await this.renderProjects();

        await this.loadProject(project);

        this.toast('Imagem importada.');

      };

      img.onerror=()=>{ URL.revokeObjectURL(url); this.toast('N?o foi poss?vel ler a imagem.'); };

      img.src=url;

    }



    async exportPNG(){

      if (!this.project) { this.toast('Abra um projeto.'); return; }

      await this.saveCurrentProject();

      const src = this.project.layers?.[this.project.layers.length-1]?.dataUrl || this.project.layers?.[0]?.dataUrl;

      // composite all visible layers

      const c = document.createElement('canvas'); c.width=this.project.width; c.height=this.project.height;

      const ctx=c.getContext('2d');

      if (this.project.bg && this.project.bg!=='transparent'){ ctx.fillStyle=this.project.bg; ctx.fillRect(0,0,c.width,c.height); }

      const layers = (this.project.layers||[]).filter(l=>l.visible!==false);

      for (const l of layers){

        if (!l.dataUrl) continue;

        const img = await new Promise(res=>{ const im=new Image(); im.onload=()=>res(im); im.onerror=()=>res(null); im.src=l.dataUrl; });

        if (!img) continue;

        ctx.save();

        ctx.globalAlpha = (l.opacity==null?1:l.opacity);

        ctx.globalCompositeOperation = l.blend || 'source-over';

        ctx.drawImage(img,0,0,c.width,c.height);

        ctx.restore();

      }

      const a=document.createElement('a');

      a.download = (this.project.name||'artstudio') + '.png';

      a.href = c.toDataURL('image/png');

      a.click();

      this.toast('PNG exportado.');

    }



    bindGlobalShortcuts(){

      window.addEventListener('keydown', async (e)=>{

        const tag=(e.target?.tagName||'').toLowerCase();

        if (tag==='input' || tag==='textarea' || e.target?.isContentEditable) return;

        const ctrl=e.ctrlKey||e.metaKey;

        if (ctrl && e.key.toLowerCase()==='s'){ e.preventDefault(); await this.saveCurrentProject(); this.toast('Projeto salvo.'); }

        if (ctrl && e.key.toLowerCase()==='n'){ e.preventDefault(); this.openNewProject(); }

        if (ctrl && e.key.toLowerCase()==='o'){ e.preventDefault(); this.els.openProjectInput?.click(); }

        if (ctrl && e.key.toLowerCase()==='e'){ e.preventDefault(); await this.exportPNG(); }

        if (!ctrl && e.key==='b') this.setTool('brush');

        if (!ctrl && e.key==='e') this.setTool('eraser');

        if (!ctrl && e.key==='v') this.setTool('move');

        if (!ctrl && e.key==='g') this.setTool('bucket');

        if (e.key==='[') { const r=this.els.brushSize; if(r){ r.value=Math.max(1,(+r.value||10)-2); r.dispatchEvent(new Event('input')); } }

        if (e.key===']') { const r=this.els.brushSize; if(r){ r.value=Math.min(400,(+r.value||10)+2); r.dispatchEvent(new Event('input')); } }

      });

    }



    async init(){ return this.boot(); }



    bindTopbar(){

      const on=(el,ev,fn)=>el&&el.addEventListener(ev,fn);

      on(this.els.saveProjectBtn,'click', async ()=>{ await this.saveCurrentProject(); this.toast('Projeto salvo.'); });

      on(this.els.exportBtn,'click', ()=> this.exportPNG());

      on(this.els.btnUndo,'click', ()=> this.undo());

      on(this.els.btnRedo,'click', ()=> this.redo());

      on(this.els.btnClear,'click', ()=> { if(confirm('Limpar camada ativa?')){ const p=this.project; if(!p) return; const l=p.layers.find(x=>x.id===p.activeLayerId)||p.layers[0]; if(l){ l.dataUrl=null; p.strokes=[]; this.markDirtyRender(); } } });

      on(this.els.btnResize,'click', ()=>{

        if(!this.project) return;

        const w=parseInt(prompt('Largura:', this.project.width),10);

        const h=parseInt(prompt('Altura:', this.project.height),10);

        if(w>0&&h>0){ this.project.width=w; this.project.height=h; this.markDirtyRender(); this.resizeEditor(); this.syncProjectMeta(); this.toast('Tamanho atualizado.'); }

      });

    }



    async boot(){

      this.cacheEls();

      await ASP.Storage.init();

      this.bindGallery();

      this.bindEditor();

      this.bindTopbar();

      this.bindGlobalShortcuts();

      await this.renderProjects();

      this.showGallery();

      this.setStatus('Pronto');

      console.log('[ArtStudioPro] pronto');

    }

  }



    _getBrushCatalog(){
      // 100-brush catalog from ASP.BrushCatalog, fallback to legacy list
      const base = (window.ASP && ASP.BrushCatalog && Array.isArray(ASP.BrushCatalog.BRUSHES)) ? ASP.BrushCatalog.BRUSHES : null;
      if(base && base.length){
        return base.map(b=>({
          id:b.id, name:b.name, category:b.category, icon:b.icon||'🖌️', favorite:!!b.favorite,
          settings: Object.assign({size:10,opacity:1,hardness:0.8,spacing:0.1,flow:1,stabilization:20}, b.settings||{})
        }));
      }
      // fallback: build from legacy categories
      const cats = (window.ASP && ASP.BrushCatalog && ASP.BrushCatalog.LEGACY_CATEGORIES) ? ASP.BrushCatalog.LEGACY_CATEGORIES : [];
      const out=[]; let i=0;
      for(const c of cats){ for(const n of (c.items||[])){ out.push({id:'legacy_'+(i++), name:n, category:c.id, icon:'🖌️', favorite:false, settings:{size:10,opacity:1,hardness:0.8,spacing:0.1,flow:1,stabilization:20}}); } }
      return out;
    }

    _brushFavKey(){ return 'artstudio.brushFavs.v1'; }
    _loadBrushFavs(){ try{ return new Set(JSON.parse(localStorage.getItem(this._brushFavKey())||'[]')); }catch(_){ return new Set(); } }
    _saveBrushFavs(set){ try{ localStorage.setItem(this._brushFavKey(), JSON.stringify([...set])); }catch(_){ } }
    _brushRecentKey(){ return 'artstudio.brushRecent.v1'; }
    _loadBrushRecent(){ try{ return JSON.parse(localStorage.getItem(this._brushRecentKey())||'[]'); }catch(_){ return []; } }
    _pushBrushRecent(id){ const arr=this._loadBrushRecent().filter(x=>x!==id); arr.unshift(id); try{ localStorage.setItem(this._brushRecentKey(), JSON.stringify(arr.slice(0,12))); }catch(_){ } }

    bindBrushCatalog(){
      const search = this.el('brushSearch');
      const cat = this.el('brushCategory');
      const list = this.el('brushList');
      if(!list) return;
      const countEl = this.el('brushCount');
      const favBtn = this.el('brushFavOnlyBtn');
      const resetBtn = this.el('brushResetBtn');
      const randomBtn = this.el('brushRandomBtn');
      const nameEl = this.el('activeBrushName');
      const catEl = this.el('activeBrushCategory');
      const size = this.el('brushSize');
      const op = this.el('brushOpacity');
      const hard = this.el('brushHardness');
      const spacing = this.el('brushSpacing');
      const stab = this.el('brushStabilization');
      const sizeVal = this.el('brushSizeValue');
      const opVal = this.el('brushOpacityValue');
      const hardVal = this.el('brushHardnessValue');
      const spacingVal = this.el('brushSpacingValue');
      const stabVal = this.el('brushStabilizationValue');
      const drawSize = this.el('drawSize');

      const syncLabels = ()=>{
        if(sizeVal && size) sizeVal.textContent = size.value + ' px';
        if(opVal && op) opVal.textContent = Math.round((+op.value||1)*100) + '%';
        if(hardVal && hard) hardVal.textContent = Math.round((+hard.value||0)*100) + '%';
        if(spacingVal && spacing) spacingVal.textContent = Math.round((+spacing.value||0.1)*100) + '%';
        if(stabVal && stab) stabVal.textContent = String(stab.value||0);
        if(drawSize && size) drawSize.textContent = size.value;
      };

      const getSettings = ()=>({
        size: +(size?.value||10),
        opacity: +(op?.value||1),
        hardness: +(hard?.value??0.8),
        spacing: +(spacing?.value??0.1),
        flow: 1,
        stabilization: +(stab?.value||20),
      });

      const applyToEngine = ()=>{
        const s = getSettings();
        if(this.engine){
          this.engine.state.size = s.size;
          this.engine.state.opacity = s.opacity;
          this.engine.state.hardness = s.hardness;
          this.engine.state.spacing = s.spacing;
          this.engine.state.stabilization = s.stabilization;
          // map to brush def
          const cur = this._activeBrushDef || {};
          this.engine.setBrush(Object.assign({id:cur.id||'brush',type:cur.engineType||'round',name:cur.name||'Pincel'}, cur.settings||{}, s));
        }
        syncLabels();
        this.markDirty?.();
      };

      const favs = this._loadBrushFavs();
      let favOnly = false;
      let activeId = null;
      const catalog = this._getBrushCatalog();
      // mark favorites from storage
      catalog.forEach(b=>{ if(favs.has(b.id)) b.favorite=true; });

      const populateCategories = ()=>{
        if(!cat) return;
        const cats = [...new Set(catalog.map(b=>b.category))];
        const keep = cat.value || 'all';
        cat.innerHTML = '';
        const add=(v,l)=>{ const o=document.createElement('option'); o.value=v; o.textContent=l; cat.appendChild(o); };
        add('all','Todas categorias');
        add('favorites','★ Favoritos');
        add('recent','Recentes');
        for(const c of cats) add('cat:'+c, c);
        if([...cat.options].some(o=>o.value===keep)) cat.value=keep;
      };

      const render = ()=>{
        const q = (search?.value||'').trim().toLowerCase();
        const cv = cat?.value || 'all';
        const recent = new Set(this._loadBrushRecent());
        let items = catalog.filter(b=>{
          if(favOnly && !favs.has(b.id)) return false;
          if(cv==='favorites' && !favs.has(b.id)) return false;
          if(cv==='recent' && !recent.has(b.id)) return false;
          if(cv.startsWith('cat:') && b.category !== cv.slice(4)) return false;
          if(q){
            const hay = (b.name+' '+b.category).toLowerCase();
            if(!hay.includes(q)) return false;
          }
          return true;
        });
        // recent ordering
        if(cv==='recent'){
          const order=this._loadBrushRecent();
          items.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
        }
        if(countEl) countEl.textContent = items.length + ' / ' + catalog.length + ' pincéis';
        list.innerHTML = '';
        const frag = document.createDocumentFragment();
        items.forEach(b=>{
          const row = document.createElement('div');
          row.className = 'brush-item' + (b.id===activeId ? ' active':'');
          row.dataset.id = b.id;
          row.innerHTML = `
            <div class="brush-item-icon">${b.icon||'🖌️'}</div>
            <div class="brush-item-meta">
              <div class="brush-item-name">${(b.name||'Pincel')}</div>
              <div class="brush-item-cat">${(b.category||'Geral')}</div>
            </div>
            <button class="brush-fav ${favs.has(b.id)?'active':''}" data-fav="${b.id}" title="Favoritar">${favs.has(b.id)?'★':'☆'}</button>
          `;
          row.addEventListener('click', (e)=>{
            if(e.target && e.target.closest('[data-fav]')) return;
            selectBrush(b.id);
          });
          row.querySelector('[data-fav]')?.addEventListener('click', (e)=>{
            e.stopPropagation();
            if(favs.has(b.id)) favs.delete(b.id); else favs.add(b.id);
            this._saveBrushFavs(favs);
            render();
          });
          frag.appendChild(row);
        });
        if(!items.length){
          const empty=document.createElement('div');
          empty.className='muted small';
          empty.style.padding='10px';
          empty.textContent='Nenhum pincel encontrado. Limpe a busca ou filtro.';
          frag.appendChild(empty);
        }
        list.appendChild(frag);
      };

      const selectBrush = (id, silent)=>{
        const b = catalog.find(x=>x.id===id) || catalog[0];
        if(!b) return;
        activeId = b.id;
        this._activeBrushDef = b;
        // apply settings to UI
        const s = Object.assign({size:10,opacity:1,hardness:0.8,spacing:0.1,stabilization:20}, b.settings||{});
        if(size) size.value = s.size;
        if(op) op.value = s.opacity;
        if(hard) hard.value = s.hardness;
        if(spacing) spacing.value = s.spacing;
        if(stab) stab.value = s.stabilization;
        if(nameEl) nameEl.textContent = b.name;
        if(catEl) catEl.textContent = b.category;
        // set tool to brush when selecting a brush
        if(this.state) this.state.tool = 'brush';
        this._pushBrushRecent(b.id);
        applyToEngine();
        // update active state visuals
        list.querySelectorAll('.brush-item').forEach(el=>el.classList.toggle('active', el.dataset.id===b.id));
        // also update mobile brush name
        const mobileName = this.el('activeBrushNameMobile');
        if(mobileName) mobileName.textContent = b.name;
        if(!silent) this.setStatus?.('Pincel: ' + b.name);
      };

      // wire inputs
      search?.addEventListener('input', ()=>render());
      cat?.addEventListener('change', ()=>render());
      [size,op,hard,spacing,stab].forEach(inp=> inp?.addEventListener('input', applyToEngine));
      favBtn?.addEventListener('click', ()=>{ favOnly=!favOnly; favBtn.classList.toggle('active', favOnly); render(); });
      resetBtn?.addEventListener('click', ()=>{ if(activeId) selectBrush(activeId); });
      randomBtn?.addEventListener('click', ()=>{ const b=catalog[Math.floor(Math.random()*catalog.length)]; if(b) selectBrush(b.id); render(); });

      populateCategories();
      render();
      // initial selection: recent or first
      const recent = this._loadBrushRecent();
      const first = catalog.find(b=>b.id===recent[0]) || catalog[0];
      if(first) selectBrush(first.id, true);

      // expose for other code
      this._brushCatalogApi = { render, selectBrush, getSettings, catalog };
    }

  window.ASP = window.ASP || {};

  ASP.UI = UI;



  window.addEventListener('DOMContentLoaded', async () => {

    try {

      const ui = new UI();

      await ui.init ? ui.init() : ui.boot();

    } catch (e) {

      console.error('ArtStudioPro boot error', e);

      const msg = (e && (e.stack || e.message)) ? (e.stack || e.message) : String(e);

      document.body.innerHTML = '<pre style="color:#fff;background:#111;padding:16px;white-space:pre-wrap">' + msg.replace(/[<&>]/g, c=>({"<":"&lt;",">":"&gt;","&":"&amp;"}[c])) + '</pre>';

    }

  });

})();

