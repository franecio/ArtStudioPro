
/* ArtStudio Pro - UI controller */
(() => {
  'use strict';
  const ASP = window.ASP;
  const U = ASP.Utils;
  const $ = ASP.$;

  class UIController {
    $(sel){ if(!sel) return null; if(sel.startsWith('#')||sel.startsWith('.')||sel.includes(' ')||sel.startsWith('[')) return document.querySelector(sel); return document.getElementById(sel); }
    $$(sel){ return Array.from(document.querySelectorAll(sel)); }
    constructor() {
      this.db = ASP.db;
      this.drawing = ASP.drawing;
      this.project = null;
      this._els = null;
      this.db = ASP.db;
      this.projectsCache = [];
      this.galleryFilter = 'all';
      this.dragLayerId = null;
    }

        init() {
      this.brushes = ASP.BrushEngine;
      this.layers = ASP.layers;
      this.color = ASP.ColorManager;
      this.animation = new ASP.AnimationEditor();
      this.cacheEls();
      this.bindTopbar();
      this.bindTools();
      this.bindPanels();
      this.bindModals();
      this.bindEvents();
      try{ this.color.init?.(); }catch(e){}
      this.bindCanvasModal?.();
      this.drawing = new ASP.DrawingEngine(this.els.drawCanvas, this.els.overlayCanvas);
      this.history = ASP.history;
      try{
        const origSet = this.color?.setColor?.bind(this.color);
        if (origSet && this.color && !this.color.__patched){
          this.color.__patched=true;
          this.color.setColor = (c)=>{ origSet(c); const dot=document.getElementById('brushColorDot'); if(dot) dot.style.background=c; this.drawing?.setColor?.(c); };
        }
      }catch(e){}
      this.syncBrushUI();
      this.syncToolUI();
      this.showGallery();
      this.refreshGallery();
    }
    async renderProjects(){
      const grid = this.els.projectGrid;
      const empty = this.els.galleryEmpty;
      const q = (this.els.gallerySearch?.value||'').toLowerCase().trim();
      const filter = this.els.gallerySort?.value || 'updated';
      let items = await ASP.db.listProjects();
      if (q) items = items.filter(p => (p.name||'').toLowerCase().includes(q));
      items.sort((a,b)=>{
        if (filter==='created') return (b.createdAt||0)-(a.createdAt||0);
        if (filter==='name') return (a.name||'').localeCompare(b.name||'');
        return (b.updatedAt||0)-(a.updatedAt||0);
      });
      grid.innerHTML='';
      if (!items.length){ empty?.classList.remove('hidden'); return; }
      empty?.classList.add('hidden');
      for (const p of items){
        const card = document.createElement('div');
        card.className='project-card';
        const thumb = p.thumbnail ? `<img src="${p.thumbnail}" alt="">` : `<div class="project-thumb-empty">🎨</div>`;
        const date = new Date(p.updatedAt||p.createdAt||Date.now()).toLocaleDateString();
        card.innerHTML = `
          <div class="project-thumb" data-open="${p.id}">${thumb}</div>
          <div class="project-meta">
            <div class="project-name" title="${(p.name||'Sem nome').replace(/"/g,'&quot;')}">${p.name||'Sem nome'}</div>
            <div class="project-sub">${p.width||0}×${p.height||0} · ${date}</div>
          </div>
          <div class="project-actions">
            <button class="mini-btn" data-dup="${p.id}" title="Duplicar">⧉</button>
            <button class="mini-btn" data-rename="${p.id}" title="Renomear">✎</button>
            <button class="mini-btn danger" data-del="${p.id}" title="Excluir">🗑</button>
          </div>`;
        card.querySelector('[data-open]')?.addEventListener('click', ()=> this.openProject(p.id));
        card.querySelector('[data-dup]')?.addEventListener('click', async (e)=>{ e.stopPropagation(); await this.duplicateProject(p.id); });
        card.querySelector('[data-del]')?.addEventListener('click', async (e)=>{ e.stopPropagation(); await this.deleteProject(p.id); });
        card.querySelector('[data-rename]')?.addEventListener('click', async (e)=>{
          e.stopPropagation();
          const name = prompt('Novo nome do projeto:', p.name||'Projeto');
          if (!name) return;
          const proj = await ASP.db.getProject(p.id);
          if (!proj) return;
          proj.name = name; proj.updatedAt = Date.now();
          await ASP.db.saveProject(proj);
          await this.renderProjects();
        });
        grid.appendChild(card);
      }
    }
    cacheEls() {
      this.els = {
        galleryView: $('#galleryView'),
        editorView: $('#editorView'),
        projectGrid: $('#projectGrid'),
        galleryEmpty: $('#galleryEmpty'),
        gallerySearch: $('#gallerySearch'),
        gallerySort: $('#gallerySort'),
        statusLeft: $('#statusLeft'),
        statusRight: $('#statusRight'),
        canvasViewport: $('#canvasViewport'),
        mainCanvas: $('#mainCanvas'),
        overlayCanvas: $('#overlayCanvas'),
        brushList: $('#brushList'),
        layerList: $('#layerList'),
        animBar: $('#animBar'),
        timelineTrack: $('#timelineTrack'),
        layerBlend: $('#layerBlend'),
        layerOpacity: $('#layerOpacity'),
        layerOpacityVal: $('#layerOpacityVal'),
        brushSize: $('#brushSize'),
        brushSizeVal: $('#brushSizeVal'),
        brushOpacity: $('#brushOpacity'),
        brushOpacityVal: $('#brushOpacityVal'),
        projectNameLabel: $('#projectNameLabel'),
        canvasInfoLabel: $('#canvasInfoLabel'),
        zoomLabel: $('#zoomLabel'),
        brushNameLabel: $('#brushNameLabel'),
        brushSizeHud: $('#brushSizeHud'),
        cursorPos: $('#cursorPos'),
        activeToolLabel: $('#activeToolLabel'),
        colorHex: $('#colorHex'),
        primaryColorDot: $('#primaryColorDot'),
        secondaryColorDot: $('#secondaryColorDot'),
        brushColorDot: $('#brushColorDot'),
      };
    }

    /* ---------- Views ---------- */
    showGallery() {
      this.els.galleryView.classList.remove('hidden');
      this.els.editorView.classList.add('hidden');
      this.setStatus('Galeria');
      this.refreshGallery();
    }
    showEditor() {
      this.els.galleryView.classList.add('hidden');
      this.els.editorView.classList.remove('hidden');
    }
    setStatus(left, right) {
      if (left !== undefined) this.els.statusLeft.textContent = left;
      if (right !== undefined) this.els.statusRight.textContent = right;
    }

    /* ---------- Projects ---------- */
    async refreshGallery() {
      const list = await this.db.getAllProjects();
      this.projectsCache = list;
      this.renderGallery();
    }
    renderGallery() {
      const q = (this.els.gallerySearch.value||'').toLowerCase().trim();
      const sort = this.els.gallerySort.value;
      let items = [...this.projectsCache];
      if (this.galleryFilter === 'recent') {
        const week = Date.now() - 7*86400000;
        items = items.filter(p => (p.updatedAt||0) >= week);
      }
      if (q) items = items.filter(p => (p.name||'').toLowerCase().includes(q));
      items.sort((a,b)=>{
        if (sort==='name_asc') return (a.name||'').localeCompare(b.name||'');
        if (sort==='name_desc') return (b.name||'').localeCompare(a.name||'');
        if (sort==='created_desc') return (b.createdAt||0)-(a.createdAt||0);
        if (sort==='created_asc') return (a.createdAt||0)-(b.createdAt||0);
        if (sort==='updated_asc') return (a.updatedAt||0)-(b.updatedAt||0);
        return (b.updatedAt||0)-(a.updatedAt||0);
      });
      const grid = this.els.projectGrid;
      grid.querySelectorAll('.project-card:not(.new-project-card)').forEach(n=>n.remove());
      this.els.galleryEmpty.classList.toggle('hidden', items.length>0);
      for (const p of items) {
        const card = document.createElement('div');
        card.className = 'project-card';
        card.dataset.id = p.id;
        const thumb = document.createElement('div');
        thumb.className = 'project-thumb';
        if (p.thumbnail) {
          const img = document.createElement('img'); img.src=p.thumbnail; img.alt=p.name||'';
          thumb.appendChild(img);
        } else {
          thumb.innerHTML = '<div class="muted" style="padding:12px;font-size:12px">Sem miniatura</div>';
        }
        const meta = document.createElement('div');
        meta.className='project-meta';
        meta.innerHTML = `<div class="project-name">${U.esc(p.name||'Sem nome')}</div>
          <div class="project-date">${U.esc(U.fmtDate(p.updatedAt||p.createdAt))} ? ${p.width||0}?${p.height||0}</div>`;
        const actions = document.createElement('div');
        actions.className='project-actions';
        actions.innerHTML = `
          <button class="mini-btn" data-act="open" title="Abrir">Abrir</button>
          <button class="mini-btn" data-act="dup" title="Duplicar">Duplicar</button>
          <button class="mini-btn" data-act="rename" title="Renomear">Renomear</button>
          <button class="mini-btn danger" data-act="del" title="Excluir">Excluir</button>`;
        actions.addEventListener('click', async (e)=>{
          e.stopPropagation();
          const btn = e.target.closest('[data-act]'); if(!btn) return;
          const act = btn.dataset.act;
          if (act==='open') this.openProject(p.id);
          if (act==='dup') { await this.db.duplicateProject(p.id); this.refreshGallery(); }
          if (act==='rename') {
            const name = prompt('Novo nome:', p.name||''); if(name!==null){ p.name=name.trim()||p.name; p.updatedAt=Date.now(); await this.db.putProject(p); this.refreshGallery(); }
          }
          if (act==='del') { if(confirm(`Excluir "${p.name||'projeto'}"?`)){ await this.db.deleteProject(p.id); this.refreshGallery(); } }
        });
        card.appendChild(thumb); card.appendChild(meta); card.appendChild(actions);
        card.addEventListener('dblclick', ()=> this.openProject(p.id));
        card.addEventListener('click', (e)=>{ if(!e.target.closest('.project-actions')){} });
        grid.appendChild(card);
      }
    }

    async openProject(id) {
      const proj = await this.db.getProject(id);
      if (!proj) { alert('Projeto n?o encontrado.'); return; }
      await this.loadProject(proj);
    }

    async loadProject(project) {
      ASP.state.project = project;
      ASP.state.activeLayerId = project.activeLayerId || project.layers?.[0]?.id;
      if (!project.frames) project.frames = [];
      this.showEditor();
      this.setupCanvasForProject(project);
      this.syncProjectUI();
      this.renderLayers();
      this.renderBrushes();
      this.syncBrushUI();
      this.syncLayerControls();
      this.setStatus('Projeto carregado');
      this.updateHistoryButtons();
      this.updateUndoRedoLabels();
    }

    setupCanvasForProject(project) {
      const d = ASP.drawing;
      d.setProject(project);
      // ensure layer canvases exist (db gives dataURLs only sometimes)
      for (const l of project.layers) {
        if (!l.canvas) {
          l.canvas = U.makeCanvas(project.width, project.height);
          l.ctx = l.canvas.getContext('2d');
          if (l.dataURL) {
            // async load
            const img = new Image();
            img.onload = ()=>{ l.ctx.clearRect(0,0,project.width,project.height); l.ctx.drawImage(img,0,0); d.render(); };
            img.src = l.dataURL;
          }
        } else {
          l.ctx = l.canvas.getContext('2d');
        }
      }
      d.resizeCanvasToDisplay();
      d.fitToView();
      d.render();
      d.renderOverlay();
      d.setTool(ASP.state.tool || 'brush');
      // wire callbacks
      d.onChange = () => { this.markDirty(); };
      d.onViewChange = () => { this.syncViewUI(); };
      d.onCursor = (p) => { this.els.cursorPos.textContent = `${Math.floor(p.x)}, ${Math.floor(p.y)}`; };
    }

    syncProjectUI() {
      const p = ASP.state.project; if(!p) return;
      this.els.projectNameLabel.textContent = p.name || 'Sem nome';
      this.els.canvasInfoLabel.textContent = `${p.width} ? ${p.height}px`;
      this.syncViewUI();
    }
    syncViewUI(){
      const d = ASP.drawing; if(!d) return;
      this.els.zoomLabel.textContent = Math.round((d.zoom||1)*100) + '%';
      const zl = $('#zoomLabel'); if(zl) zl.textContent = Math.round((d.zoom||1)*100)+'%';
    }

    newProject(opts) {
      const project = ASP.createDefaultProject(opts);
      return project;
    }

    async createAndOpenProject(opts) {
      const p = this.newProject(opts);
      await this.db.putProject(p);
      await this.loadProject(p);
      await this.refreshGallery();
    }

    markDirty() {
      const p = ASP.state.project; if(!p) return;
      p.updatedAt = Date.now();
      // thumbnail async
      clearTimeout(this._thumbTimer);
      this._thumbTimer = setTimeout(async ()=>{
        try {
          const thumb = ASP.drawing.exportMergedCanvas(0.15);
          p.thumbnail = thumb.toDataURL('image/jpeg', 0.72);
          // persist layer snapshots for reload
          for (const l of p.layers) { if (l.canvas) l.dataURL = l.canvas.toDataURL('image/png'); }
          await this.db.putProject(U.cloneProjectMeta(p));
        } catch(e){ console.warn('thumb/save fail', e); }
      }, 600);
      this.updateHistoryButtons();
    }

    /* ---------- Topbar / menus ---------- */

    async saveCurrent(notify){
      const p = ASP.state.project; if(!p) return;
      p.updatedAt = Date.now();
      for (const l of p.layers) { if (l.canvas) l.dataURL = l.canvas.toDataURL('image/png'); }
      try { p.thumbnail = ASP.drawing.exportMergedCanvas(0.15).toDataURL('image/jpeg',0.72); } catch(_){}
      await this.db.putProject(U.cloneProjectMeta(p));
      this.setStatus(notify ? 'Projeto salvo' : 'Salvo');
      if (notify) this.toast('Projeto salvo.');
    }
    renderBrushList(){
      const list=this.els.brushList; if(!list) return;
      const cats=['sketch','ink','paint','texture'];
      const active=this.brushes?.activeId || this.activeBrush;
      const q=(this.els.brushSearch?.value||'').toLowerCase();
      list.innerHTML='';
      this.brushes.list().filter(b=>!q || b.name.toLowerCase().includes(q) || b.category.includes(q)).forEach(b=>{
        const el=document.createElement('button');
        el.className='brush-item'+(b.id===active?' active':'');
        el.dataset.brush=b.id;
        el.innerHTML=`<span class="brush-icon">${b.icon||'?'}</span><span class="brush-name">${b.name}</span><span class="brush-cat">${b.category}</span>`;
        el.addEventListener('click', ()=>{ this.setBrush(b.id); });
        list.appendChild(el);
      });
    }
    setBrush(id){ this.activeBrush=id; this.brushes?.setActive(id); if(this.drawing) this.drawing.setBrush(id); this.renderBrushList(); const b=this.brushes?.get(id); if(this.els.activeBrushLabel) this.els.activeBrushLabel.textContent=b?.name||id; }
    setBrushSize(v){ this.brushSettings.size=v; if(this.els.brushSizeLabel) this.els.brushSizeLabel.textContent=String(v); if(this.els.brushSizeRailLabel) this.els.brushSizeRailLabel.textContent=String(v); if(this.els.brushSizeHud) this.els.brushSizeHud.textContent=v+' px'; this.brushes?.set('size',v); if(this.drawing?.brushEngine) this.drawing.brushEngine.set('size',v); }
    setBrushOpacity(v){ this.brushSettings.opacity=v; if(this.els.brushOpacityLabel) this.els.brushOpacityLabel.textContent=Math.round(v*100)+'%'; this.brushes?.set('opacity',v); if(this.drawing?.brushEngine) this.drawing.brushEngine.set('opacity',v); }
    makeLayerThumb(l){
      const c=U.makeCanvas(96,64); const ctx=c.getContext('2d');
      ctx.fillStyle='#f3f3f3'; ctx.fillRect(0,0,96,64);
      ctx.drawImage(l.canvas,0,0,96,64);
      return c;
    }

    bindLayers() {
      byId('btnAddLayer').addEventListener('click', async () => { await ASP.History.push('Camada'); ASP.layers.add(this.project); this.renderLayers(); this.drawing.render(); this.markDirty(); });
      byId('btnDeleteLayer').addEventListener('click', async () => { await ASP.History.push('Excluir camada'); if(ASP.layers.delete(this.project)){ this.renderLayers(); this.drawing.render(); this.markDirty(); } });
      byId('btnDuplicateLayer').addEventListener('click', async () => { await ASP.History.push('Duplicar camada'); ASP.layers.duplicate(this.project); this.renderLayers(); this.drawing.render(); this.markDirty(); });
      byId('btnMergeLayer').addEventListener('click', async () => { await ASP.History.push('Mesclar'); if(ASP.layers.mergeDown(this.project)){ this.renderLayers(); this.drawing.render(); this.markDirty(); } });
      byId('btnAddMask').addEventListener('click', ()=>{ U.toast('M?scara/clipping: base preparada (expans?vel).'); });
      byId('btnClearLayer').addEventListener('click', async () => { await ASP.History.push('Limpar camada'); if(ASP.layers.clear(this.project)){ this.drawing.render(); this.markDirty(); } });
      byId('layerBlendMode').addEventListener('change', (e)=>{ const l=ASP.layers.getActive(this.project); if(!l) return; l.blend=e.target.value; this.drawing.render(); this.markDirty(); });
      byId('layerOpacity').addEventListener('input', (e)=>{ const l=ASP.layers.getActive(this.project); if(!l) return; l.opacity=Number(e.target.value)/100; byId('layerOpacityVal').textContent=e.target.value+'%'; this.drawing.render(); });
      byId('layerOpacity').addEventListener('change', ()=> this.markDirty());
      byId('layerFilter').addEventListener('input', ()=> this.renderLayers());
    }
    syncLayerControls(){
      const l = ASP.layers.getActive(this.project); if(!l) return;
      byId('layerBlendMode').value = l.blend || 'source-over';
      byId('layerOpacity').value = Math.round((l.opacity??1)*100);
      byId('layerOpacityVal').textContent = Math.round((l.opacity??1)*100)+'%';
    }
    bindTopbar(){
      byId('btnBackGallery').addEventListener('click', async ()=>{ await this.saveNow(true); this.showGallery(); });
      byId('toolSelect').addEventListener('change', (e)=> this.setTool(e.target.value));
      byId('btnUndo').addEventListener('click', ()=> this.undo());
      byId('btnRedo').addEventListener('click', ()=> this.redo());
      byId('btnZoomOut').addEventListener('click', ()=> this.drawing.zoomBy(0.9));
      byId('btnZoomIn').addEventListener('click', ()=> this.drawing.zoomBy(1.1));
      byId('btnFlipH').addEventListener('click', ()=> this.flip('h'));
      byId('btnFlipV').addEventListener('click', ()=> this.flip('v'));
      byId('btnSymmetry').addEventListener('click', ()=>{ this.drawing.symmetry.enabled=!this.drawing.symmetry.enabled; byId('btnSymmetry').classList.toggle('active', this.drawing.symmetry.enabled); this.drawing.renderOverlay(); U.toast(this.drawing.symmetry.enabled?'Simetria ligada':'Simetria desligada'); });
      byId('btnToggleTimeline').addEventListener('click', ()=> this.toggleTimeline());
      byId('btnExportQuick').addEventListener('click', ()=> this.exportImage());
      byId('btnSaveProject').addEventListener('click', ()=> this.saveNow(true));
    }
    async flip(dir){
      const l=ASP.layers.getActive(this.project); if(!l||l.locked) return;
      await ASP.History.push('Espelhar');
      const copy=U.cloneCanvas(l.canvas); l.ctx.save(); l.ctx.setTransform(1,0,0,1,0,0); l.ctx.clearRect(0,0,l.canvas.width,l.canvas.height);
      if(dir==='h'){ l.ctx.translate(l.canvas.width,0); l.ctx.scale(-1,1); } else { l.ctx.translate(0,l.canvas.height); l.ctx.scale(1,-1); }
      l.ctx.drawImage(copy,0,0); l.ctx.restore();
      this.drawing.render(); this.renderLayers(); this.markDirty();
    }
    bindMenus(){
      $$('.menu-btn').forEach(btn => btn.addEventListener('click', (e)=>{
        e.stopPropagation();
        const menu = btn.closest('.menu');
        const wasOpen = menu.classList.contains('open');
        $$('.menu').forEach(m=>m.classList.remove('open'));
        menu.classList.toggle('open', !wasOpen);
      }));
      document.addEventListener('click', ()=> $$('.menu').forEach(m=>m.classList.remove('open')));
      $$('.menu-dropdown [data-action]').forEach(item => item.addEventListener('click', async ()=>{
        $$('.menu').forEach(m=>m.classList.remove('open'));
        await this.handleAction(item.dataset.action);
      }));
    }
    bindGlobal(){
      window.addEventListener('resize', ()=>{ this.drawing.resizeCanvasToDisplay(); this.drawing.fitToView(); this.syncUI(); });
      window.addEventListener('beforeunload', (e)=>{ if(this.dirty){ this.saveNow(false); e.preventDefault(); e.returnValue=''; } });
      document.addEventListener('keydown', (e)=> this.handleKey(e));
      byId('topbarMore').addEventListener('click', (e)=>{ e.stopPropagation(); /* reserved */ });
      // overlay tool pointer dispatch
      const ov = byId('overlayCanvas');
      ov.addEventListener('pointerdown', (e)=>{ if(!this.project) return; this.setStatus('Desenhando...'); if(this.drawing.tool==='eyedropper'){ const p=this.drawing.eventToCanvas(e); this.drawing.pickColor(p.x,p.y); return; } this.drawing.beginStroke(e); });
      ov.addEventListener('pointermove', (e)=>{ if(!this.project) return; this.drawing.moveStroke(e); });
      const end = (e)=>{ if(!this.project) return; this.drawing.endStroke(e); this.setStatus('Pronto'); this.syncUI(); };
      ov.addEventListener('pointerup', end); ov.addEventListener('pointercancel', end); ov.addEventListener('pointerleave', (e)=>{ if(this.drawing.drawing) end(e); });
      ov.addEventListener('dblclick', ()=> this.drawing.resetView());
      // wheel zoom
      ov.addEventListener('wheel', (e)=>{ e.preventDefault(); const factor = e.deltaY < 0 ? 1.1 : 0.9; this.drawing.zoomBy(factor); this.syncUI(); }, {passive:false});
      byId('btnCenterView').addEventListener('click', ()=> { this.drawing.resetView(); this.syncUI(); });
    }
    handleKey(e){
      const tag = (document.activeElement?.tagName||'').toLowerCase();
      if (['input','textarea','select'].includes(tag)) return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase()==='z' && !e.shiftKey){ e.preventDefault(); this.undo(); return; }
      if (ctrl && (e.key.toLowerCase()==='y' || (e.key.toLowerCase()==='z' && e.shiftKey))){ e.preventDefault(); this.redo(); return; }
      if (ctrl && e.key.toLowerCase()==='s'){ e.preventDefault(); this.saveNow(true); return; }
      if (ctrl && e.key.toLowerCase()==='e'){ e.preventDefault(); this.exportImage(); return; }
      if (ctrl && e.key.toLowerCase()==='n'){ e.preventDefault(); this.openNewProject(); return; }
      if (ctrl && e.key.toLowerCase()==='o'){ e.preventDefault(); byId('galleryImport').click(); return; }
      if (ctrl && e.key==='0'){ e.preventDefault(); this.drawing.resetView(); this.syncUI(); return; }
      if (ctrl && (e.key==='=' || e.key==='+')){ e.preventDefault(); this.drawing.zoomBy(1.1); this.syncUI(); return; }
      if (ctrl && e.key==='-'){ e.preventDefault(); this.drawing.zoomBy(0.9); this.syncUI(); return; }
      if (e.key==='['){ this.brush.size=Math.max(1,this.brush.size-2); this.syncBrushUI(); this.drawing.overlay.style.cursor = this.drawing.tool==='eyedropper'?'crosshair':(this.drawing.tool==='hand'?'grab':'crosshair'); }
      if (e.key===']'){ this.brush.size=Math.min(300,this.brush.size+2); this.syncBrushUI(); this.drawing.overlay.style.cursor = this.drawing.tool==='eyedropper'?'crosshair':(this.drawing.tool==='hand'?'grab':'crosshair'); }
      const map={b:'brush',e:'eraser',v:'move',g:'fill',i:'eyedropper',l:'line',r:'rect',o:'ellipse',s:'select'};
      const k=e.key.toLowerCase(); if(map[k] && !ctrl){ this.setTool(map[k]); }
    }
    async handleAction(action){
      const p=this.project; if(!p) return;
      switch(action){
        case 'new-project': this.openNewProject(); break;
        case 'open-gallery': await this.saveNow(true); this.showGallery(); break;
        case 'import-image': byId('galleryImport').click(); break;
        case 'save-project': await this.saveNow(true); break;
        case 'export-png': this.exportImage('png'); break;
        case 'export-jpg': this.exportImage('jpg'); break;
        case 'export-webp': this.exportImage('webp'); break;
        case 'export-gif': this.exportGIF(); break;
        case 'export-mp4': this.exportVideo(); break;
        case 'undo': this.undo(); break;
        case 'redo': this.redo(); break;
        case 'resize-canvas': this.openCanvasSettings(); break;
        case 'clear-layer': byId('btnClearLayer').click(); break;
        case 'flip-h': this.flip('h'); break;
        case 'flip-v': this.flip('v'); break;
        case 'zoom-in': this.drawing.zoomBy(1.1); this.syncUI(); break;
        case 'zoom-out': this.drawing.zoomBy(0.9); this.syncUI(); break;
        case 'zoom-fit': this.drawing.resetView(); this.syncUI(); break;
        case 'toggle-grid': this.drawing.showGrid=!this.drawing.showGrid; byId('toggleGrid').checked=this.drawing.showGrid; this.drawing.renderOverlay(); break;
        case 'toggle-symmetry': byId('btnSymmetry').click(); break;
        case 'add-layer': byId('btnAddLayer').click(); break;
        case 'duplicate-layer': byId('btnDuplicateLayer').click(); break;
        case 'delete-layer': byId('btnDeleteLayer').click(); break;
        case 'merge-layer': byId('btnMergeLayer').click(); break;
        case 'brush-pencil': this.selectBrushByName('L?pis HB'); break;
        case 'brush-ink': this.selectBrushByName('Tinta'); break;
        case 'brush-marker': this.selectBrushByName('Marcador'); break;
        case 'brush-airbrush': this.selectBrushByName('Aer?grafo'); break;
        case 'brush-watercolor': this.selectBrushByName('Aquarela'); break;
        case 'brush-oil': this.selectBrushByName('?leo'); break;
        case 'brush-hair': this.selectBrushByName('Cabelo'); break;
        case 'toggle-timeline': this.toggleTimeline(); break;
        case 'add-frame': this.animAddFrame(); break;
        case 'duplicate-frame': this.animDuplicateFrame(); break;
        case 'delete-frame': this.animDeleteFrame(); break;
        case 'play-animation': this.animPlay(); break;
        case 'shortcuts': this.showShortcuts(); break;
        case 'about': alert('ArtStudio Pro\\nEst?dio de desenho digital web.\\nArquitetura modular preparada para empacotamento Android (Capacitor/WebView).'); break;
      }
    }
    selectBrushByName(name){ const b=this.brushes.brushes.find(x=>x.name===name); if(b){ this.brushes.setActive(b.id); this.renderBrushes(byId('brushCategory').value); this.syncBrushUI(); this.setTool('brush'); } }

    toggleTimeline(force){
      const show = typeof force==='boolean' ? force : byId('timelinePanel').classList.contains('hidden');
      byId('timelinePanel').classList.toggle('hidden', !show);
      if(show) this.renderTimeline();
    }
    bindAnimation(){
      byId('btnAddFrame').addEventListener('click', ()=> this.animAddFrame());
      byId('btnDuplicateFrame').addEventListener('click', ()=> this.animDuplicateFrame());
      byId('btnDeleteFrame').addEventListener('click', ()=> this.animDeleteFrame());
      byId('btnPlayAnim').addEventListener('click', ()=> this.animPlay());
      byId('btnStopAnim').addEventListener('click', ()=> this.animStop());
      byId('fpsInput').addEventListener('change', (e)=>{ this.project.fps = U.clamp(Number(e.target.value)||12,1,60); e.target.value=this.project.fps; this.anim.fps=this.project.fps; this.markDirty(); });
      byId('onionSkinToggle').addEventListener('change', (e)=>{ this.project.onionSkin=!!e.target.checked; this.anim.onionSkin=this.project.onionSkin; this.drawing.render(); });
    }
    renderTimeline(){
      if(!this.project) return;
      byId('fpsInput').value = this.project.fps || 12;
      byId('onionSkinToggle').checked = !!this.project.onionSkin;
      const strip = byId('framesStrip'); strip.innerHTML='';
      this.project.frames.forEach((frame, idx)=>{
        const el=document.createElement('div'); el.className='frame-card'+(idx===this.project.currentFrame?' active':'');
        // build thumbnail from frame snapshot
        const c=U.makeCanvas(this.project.width,this.project.height); const ctx=c.getContext('2d');
        ctx.fillStyle=this.project.background||'#ffffff'; ctx.fillRect(0,0,c.width,c.height);
        frame.layers.forEach(l=>{ if(!l.visible) return; const img=new Image(); img.src=l.dataURL; /* sync draw not guaranteed; fallback */ ctx.save(); ctx.globalAlpha=l.opacity??1; ctx.globalCompositeOperation=l.blend||'source-over'; try{ ctx.drawImage(img,0,0);}catch{} ctx.restore(); });
        el.innerHTML = `<div class="frame-thumb"><canvas width="${this.project.width}" height="${this.project.height}"></canvas></div><div class="frame-num">${idx+1}</div>`;
        // draw after images load
        const thumbCanvas = el.querySelector('canvas'); const tctx=thumbCanvas.getContext('2d');
        tctx.fillStyle=this.project.background||'#ffffff'; tctx.fillRect(0,0,thumbCanvas.width,thumbCanvas.height);
        let pending=0; frame.layers.forEach(l=>{ if(!l.visible) return; pending++; const img=new Image(); img.onload=()=>{ tctx.save(); tctx.globalAlpha=l.opacity??1; tctx.globalCompositeOperation=l.blend||'source-over'; tctx.drawImage(img,0,0); tctx.restore(); }; img.src=l.dataURL; });
        el.addEventListener('click', ()=> this.animGoTo(idx));
        strip.appendChild(el);
      });
    }
    animAddFrame(){ if(!this.project) return; ASP.anim.addFrame(this.project); this.renderTimeline(); this.drawing.render(); this.markDirty(); }
    animDuplicateFrame(){ if(!this.project) return; ASP.anim.duplicateFrame(this.project); this.renderTimeline(); this.drawing.render(); this.markDirty(); }
    animDeleteFrame(){ if(!this.project) return; if(!ASP.anim.deleteFrame(this.project)) { U.toast('Mantenha ao menos 1 frame.'); return; } this.renderTimeline(); this.drawing.render(); this.renderLayers(); this.markDirty(); }
    animGoTo(i){ if(!this.project) return; ASP.anim.goToFrame(this.project,i); this.drawing.setProject(this.project); this.renderLayers(); this.renderTimeline(); this.drawing.render(); this.syncUI(); }
    animPlay(){
      if(!this.project) return;
      if(this.anim.playing){ this.anim.pause(); byId('btnPlayAnim').textContent='? Reproduzir'; return; }
      byId('btnPlayAnim').textContent='? Pausar';
      this.anim.play(this.project, ()=>{ this.drawing.setProject(this.project); this.renderLayers(); this.renderTimeline(); this.drawing.render(); this.syncUI(); });
    }
    animStop(){ this.anim.stop(); byId('btnPlayAnim').textContent='? Reproduzir'; if(this.project){ this.anim.goToFrame(this.project,0); this.drawing.setProject(this.project); this.renderLayers(); this.renderTimeline(); this.drawing.render(); this.syncUI(); } }

    showShortcuts(){
      const body = byId('modalShortcutsBody');
      body.innerHTML = `
        <div class="help-grid">
          <div><span class="kbd">B</span> Pincel</div><div><span class="kbd">E</span> Borracha</div>
          <div><span class="kbd">V</span> Mover</div><div><span class="kbd">G</span> Preencher</div>
          <div><span class="kbd">I</span> Conta-gotas</div><div><span class="kbd">S</span> Sele??o</div>
          <div><span class="kbd">R</span> Ret?ngulo</div><div><span class="kbd">O</span> Elipse</div>
          <div><span class="kbd">L</span> Linha</div><div><span class="kbd">[</span>/<span class="kbd">]</span> Tamanho</div>
          <div><span class="kbd">Ctrl+Z</span> Desfazer</div><div><span class="kbd">Ctrl+Y</span> Refazer</div>
          <div><span class="kbd">Ctrl+S</span> Salvar</div><div><span class="kbd">Ctrl+E</span> Exportar PNG</div>
          <div><span class="kbd">Ctrl+0</span> Ajustar tela</div><div><span class="kbd">Ctrl++/-</span> Zoom</div>
          <div><span class="kbd">Space+Arrastar</span> Mover canvas</div><div><span class="kbd">Duplo clique</span> Resetar vis?o</div>
        </div>`;
      this.openModal('modalShortcuts');
    }

    exportImage(format=null){
      if(!this.project) return;
      format = format || byId('exportFormat').value || 'png';
      const transparent = byId('exportTransparent').checked;
      const scale = Number(byId('exportScale').value || 1);
      const bg = (format==='jpg') ? (this.project.background||'#ffffff') : (transparent ? null : (this.project.background||'#ffffff'));
      const canvas = this.drawing.flatten(scale, bg);
      let mime='image/png', ext='png', quality=0.92;
      if(format==='jpg'){ mime='image/jpeg'; ext='jpg'; }
      if(format==='webp'){ mime='image/webp'; ext='webp'; }
      canvas.toBlob((blob)=>{ if(!blob) return; U.downloadBlob(blob, `${(this.project.name||'arte')}.${ext}`); U.toast(`Exportado ${ext.toUpperCase()}.`); }, mime, quality);
    }
    async exportGIF(){
      if(!this.project) return;
      U.toast('Gerando GIF...');
      try{
        const blob = await ASP.anim.exportGIF(this.project, {fps:this.project.fps||12, scale: Number(byId('exportScale').value||1)});
        U.downloadBlob(blob, `${(this.project.name||'animacao')}.gif`);
        U.toast('GIF exportado.');
      }catch(err){ console.error(err); U.toast('Falha ao exportar GIF.'); }
    }
    async exportVideo(){
      if(!this.project) return;
      U.toast('Gerando WebM...');
      try{
        const blob = await ASP.anim.exportWebM(this.project, {fps:this.project.fps||12, scale: Number(byId('exportScale').value||1)});
        U.downloadBlob(blob, `${(this.project.name||'animacao')}.webm`);
        U.toast('V?deo WebM exportado.');
      }catch(err){ console.error(err); alert('Exporta??o de v?deo n?o suportada neste navegador. Use GIF/PNG.'); }
    }

    async bindGallery(){
      this.refreshGallery();
      const newBtn = byId('btnNewArtwork');
      const newBtn2 = byId('btnNewArtwork2');
      const openNew = ()=> this.openNewProject();
      newBtn.addEventListener('click', openNew); newBtn2.addEventListener('click', openNew);
      byId('newProjectCancel').addEventListener('click', ()=> this.closeModal('modalNewProject'));
      byId('newProjectCreate').addEventListener('click', ()=> this.createProjectFromModal());
      // presets
      $$('.preset').forEach(p=>p.addEventListener('click',()=>{
        $$('.preset').forEach(x=>x.classList.remove('active')); p.classList.add('active');
        byId('newWidth').value=p.dataset.w; byId('newHeight').value=p.dataset.h;
      }));
      // gallery actions
      byId('galleryImport').addEventListener('change', async (e)=>{
        const f=e.target.files?.[0]; if(!f) return;
        const p = await ASP.db.createProjectFromImage(f);
        this.project = ASP.normalizeProject(p);
        ASP.History.reset(this.project);
        this.showEditor();
        U.toast('Imagem importada.');
        e.target.value='';
      });
      byId('btnImportImage').addEventListener('click', ()=> byId('galleryImport').click());
      byId('btnImportProject').addEventListener('click', ()=> byId('galleryImportProject').click());
      byId('galleryImportProject').addEventListener('change', async (e)=>{
        const f=e.target.files?.[0]; if(!f) return;
        try{
          const text = await f.text();
          const data = JSON.parse(text);
          const p = await ASP.db.importProjectObject(data);
          this.project = ASP.normalizeProject(p);
          ASP.History.reset(this.project);
          this.showEditor();
          U.toast('Projeto importado.');
        }catch(err){ console.error(err); alert('Arquivo de projeto inv?lido.'); }
        e.target.value='';
      });
      byId('gallerySearch').addEventListener('input', ()=> this.refreshGallery());
      byId('gallerySort').addEventListener('change', ()=> this.refreshGallery());
      byId('btnOpenGalleryFolder').addEventListener('click', ()=> this.refreshGallery());
      byId('btnExportProjectFile').addEventListener('click', ()=> this.exportProjectFile());
      byId('btnImportProjectFile').addEventListener('click', ()=> byId('galleryImportProject').click());
      byId('btnDuplicateProject').addEventListener('click', async ()=>{ if(!this.project) return; const p=await ASP.db.duplicateProject(this.project.id); if(p){ U.toast('Projeto duplicado.'); await this.refreshGallery(); } });
      // modal close
      $$('.modal-close, [data-close-modal]').forEach(btn=>btn.addEventListener('click', ()=>{
        const id = btn.dataset.closeModal || btn.closest('.modal')?.id; if(id) this.closeModal(id);
      }));
      $$('.modal-backdrop').forEach(b=>b.addEventListener('click', ()=>{ const id=b.closest('.modal')?.id; if(id) this.closeModal(id); }));
    }
    async saveProjectNow(){
      if(!this.project) return;
      this.project.updatedAt = Date.now();
      this.project.thumb = await this.makeThumb?.() || this.project.thumb;
      await ASP.db.putProject(this.project);
      this.setStatus('Projeto salvo');
      await this.refreshGallery?.();
    }
    async exportProjectFile(){
      if(!this.project) return;
      await this.saveNow(false);
      const data = await ASP.db.exportProjectObject(this.project);
      const blob = new Blob([JSON.stringify(data)], {type:'application/json'});
      U.downloadBlob(blob, `${(this.project.name||'projeto')}.artstudio.json`);
      U.toast('Projeto .artstudio.json exportado.');
    }
    bindEvents(){
      // top bar
      this.els.btnBackGallery?.addEventListener('click', ()=> this.showGallery());
      this.els.btnSave?.addEventListener('click', ()=> this.saveProjectNow());
      this.els.btnUndo?.addEventListener('click', ()=> this.drawing?.undo());
      this.els.btnRedo?.addEventListener('click', ()=> this.drawing?.redo());
      this.els.btnClear?.addEventListener('click', ()=> { if(confirm('Limpar camada ativa?')){ this.drawing?.clearActiveLayer(true); this.renderLayers(); this.refreshCanvas(); }});
      this.els.btnExportPNG?.addEventListener('click', ()=> ASP.Export.exportPNG(this.project,'png',1));
      this.els.btnExportJPG?.addEventListener('click', ()=> ASP.Export.exportPNG(this.project,'jpeg',0.92));
      this.els.btnExportWEBP?.addEventListener('click', ()=> ASP.Export.exportPNG(this.project,'webp',0.92));
      this.els.btnExportProject?.addEventListener('click', ()=> this.exportProjectFile());
      this.els.btnExportGIF?.addEventListener('click', ()=> this.exportGIF());
      // size/opacity sliders
      this.els.brushSize?.addEventListener('input', e=>{ this.setBrushSize(+e.target.value); });
      this.els.brushOpacity?.addEventListener('input', e=>{ this.setBrushOpacity(+e.target.value); });
      // symmetry/clear/timeline
      this.els.btnSymmetry?.addEventListener('click', ()=>{ this.symmetry=!this.symmetry; this.els.btnSymmetry.classList.toggle('active',this.symmetry); if(this.drawing) this.drawing.symmetry=this.symmetry; });
      this.els.btnOnion?.addEventListener('click', ()=>{ this.animation.onion=!this.animation.onion; this.els.btnOnion.classList.toggle('active',this.animation.onion); this.refreshCanvas(); });
      this.els.btnPlayAnim?.addEventListener('click', ()=> this.animation.togglePlay());
      this.els.btnPrevFrame?.addEventListener('click', ()=> this.animation.prev());
      this.els.btnNextFrame?.addEventListener('click', ()=> this.animation.next());
      // project modal create handled in bindModal? add safe binds
      this.els.newProjectCreate?.addEventListener('click', ()=> this.createProjectFromModal());
      this.els.newProjectCancel?.addEventListener('click', ()=> this.closeModal('modalNewProject'));
      this.els.btnNewProject2?.addEventListener('click', ()=> this.openNewProject());
      this.els.importImageInput?.addEventListener('change', async (e)=>{
        const f=e.target.files?.[0]; if(!f) return;
        if(!this.project){
          await this.createProjectFromImageFile(f);
        } else {
          await this.importImageToLayer(f);
        }
        e.target.value='';
      });
      this.els.btnImportImage?.addEventListener('click', ()=> this.els.importImageInput?.click());
      // layer buttons
      this.els.btnAddLayer?.addEventListener('click', ()=>{ this.drawing?.addLayer(); this.renderLayers(); this.refreshCanvas(); this.markDirty(); });
      this.els.btnDeleteLayer?.addEventListener('click', ()=>{ this.drawing?.deleteActiveLayer(); this.renderLayers(); this.refreshCanvas(); this.markDirty(); });
      this.els.btnDuplicateLayer?.addEventListener('click', ()=>{ this.drawing?.duplicateActiveLayer(); this.renderLayers(); this.refreshCanvas(); this.markDirty(); });
      this.els.btnMergeDown?.addEventListener('click', ()=>{ this.drawing?.mergeDown(); this.renderLayers(); this.refreshCanvas(); this.markDirty(); });
      this.els.btnClearLayer?.addEventListener('click', ()=>{ this.drawing?.clearActiveLayer(true); this.renderLayers(); this.refreshCanvas(); this.markDirty(); });
      this.els.btnAddGroup?.addEventListener('click', ()=>{ U.toast('Grupos: base pronta (organiza??o visual na pr?xima itera??o).'); });
      // view buttons
      this.els.btnFit?.addEventListener('click', ()=> this.drawing?.fitToScreen());
      this.els.btnResetView?.addEventListener('click', ()=> { if(this.drawing){ this.drawing.zoom=1; this.drawing.rotation=0; this.drawing.pan={x:0,y:0}; this.drawing.applyViewTransform(); this.syncViewUI(); }});
      // color picker bind safe
      this.bindColorPicker?.();
      this.bindTopMenus?.();
      this.bindGallery?.();
      this.bindCanvasPointer?.();
      this.bindKeyboard?.();
    }

    async renameProject(id){
      const p = await ASP.db.getProject(id); if(!p) return;
      const name = prompt('Novo nome do projeto:', p.name||'Projeto'); if(!name) return;
      p.name = name; p.updatedAt = Date.now(); await ASP.db.putProject(p); await this.renderProjects();
      if(this.project && this.project.id===id){ this.project.name=name; const el=this.$('#projectNameTop'); if(el) el.textContent=name; document.title=name+' - ArtStudio Pro'; }
      U.toast('Projeto renomeado.');
    }
    async autoSaveThumbnail(silent=false){
      try{
        if(!this.project) return;
        const c = ASP.layers.flattenForExport(this.project);
        this.project.thumbnail = U.makeThumbnail(c, 640, 480);
        this.project.updatedAt = Date.now();
        await ASP.db.putProject(this.project);
        if(!silent) {}
      }catch(e){ if(!silent) console.warn(e); }
    }
    exportJPG(){ return ASP.Export.exportImage('jpg'); }
    exportWEBP(){ return ASP.Export.exportImage('webp'); }
    exportMP4(){ return ASP.Export.exportMP4(); }


    // ---- compatibility / missing methods ----
    toast(msg){ try{ console.log('[ArtStudio Pro]',msg); const t=this.$('toast'); if(t){ t.textContent=msg; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),1600);} else { const bar=this.$('statusLeft')||this.$('statusBar'); if(bar){ bar.textContent=msg; } } }catch(e){} }
    bindModals(){
      document.querySelectorAll('[data-close-modal]').forEach(btn=>btn.addEventListener('click', ()=> this.closeModal(btn.dataset.closeModal)));
      document.querySelectorAll('.modal').forEach(m=>m.addEventListener('click',(e)=>{ if(e.target===m) m.classList.remove('open'); }));
      this.$('btnNewProject')?.addEventListener('click', ()=>this.openNewProject());
      this.$('btnCreateProject')?.addEventListener('click', ()=>this.createProjectFromModal());
      this.$('btnCancelNewProject')?.addEventListener('click', ()=>this.closeModal('newProjectModal'));
      this.$('btnCreateCanvas')?.addEventListener('click', ()=>this.createCanvasFromModal());
      this.$('btnCancelCanvas')?.addEventListener('click', ()=>this.closeModal('newCanvasModal'));
      this.$('btnOpenResize')?.addEventListener('click', ()=>this.resizeCanvasPrompt());
      this.$('btnApplyResize')?.addEventListener('click', ()=>{ this.resizeCanvasPrompt(true); });
      this.$('btnCancelResize')?.addEventListener('click', ()=>this.closeModal('resizeModal'));
      this.$('btnExportConfirm')?.addEventListener('click', ()=>this.runExport());
      this.$('btnCancelExport')?.addEventListener('click', ()=>this.closeModal('exportModal'));
      this.$('btnInsertImage')?.addEventListener('click', ()=>this.$('imageInput')?.click());
      this.$('imageInput')?.addEventListener('change', (e)=>{ const f=e.target.files?.[0]; if(f) this.importImageToLayer(f); e.target.value=''; });
      this.$('btnFlipH')?.addEventListener('click', ()=>this.flipCanvas(true,false));
      this.$('btnFlipV')?.addEventListener('click', ()=>this.flipCanvas(false,true));
      this.$('btnClearLayerConfirm')?.addEventListener('click', ()=>{ if(confirm('Limpar camada ativa?')){ ASP.layers.clearActive(this.project); this.refreshCanvas(); this.syncUI(); }});
      this.$('btnFillLayerConfirm')?.addEventListener('click', ()=>{ ASP.layers.fillActive(this.project, this.color?.hex || '#ffffff'); this.refreshCanvas(); this.syncUI(); });
      // gallery actions
      this.$('galleryNewBtn')?.addEventListener('click', ()=>this.openNewProject());
      this.$('galleryNewBtn2')?.addEventListener('click', ()=>this.openNewProject());
      this.$('galleryImportBtn')?.addEventListener('click', ()=>this.$('projectImportInput')?.click());
      this.$('projectImportInput')?.addEventListener('change', async (e)=>{ const f=e.target.files?.[0]; if(f){ try{ const p=await ASP.Export.importProjectFile(f); await ASP.db.saveProject(p); await this.refreshGallery(); this.toast('Projeto importado.'); }catch(err){ alert('Falha ao importar: '+(err?.message||err)); } } e.target.value=''; });
      this.$('gallerySearch')?.addEventListener('input', ()=>this.renderProjects());
      this.$('gallerySort')?.addEventListener('change', ()=>this.renderProjects());
      document.querySelectorAll('[data-gallery-filter]').forEach(btn=>btn.addEventListener('click', ()=>{ this.galleryFilter=btn.dataset.galleryFilter; document.querySelectorAll('[data-gallery-filter]').forEach(b=>b.classList.toggle('active', b===btn)); this.renderProjects(); }));
      this.$('btnBackGallery')?.addEventListener('click', ()=>{ this.saveProjectNow?.(); this.showGallery(); });
      this.$('btnSaveProject')?.addEventListener('click', ()=>this.saveNow());
      this.$('btnUndo')?.addEventListener('click', ()=>this.undo());
      this.$('btnRedo')?.addEventListener('click', ()=>this.redo());
      this.$('btnExport')?.addEventListener('click', ()=>this.openExportModal());
      this.$('btnCanvasSettings')?.addEventListener('click', ()=>this.openCanvasSettings());
      // top menus quick
      this.$('menuNew')?.addEventListener('click', ()=>this.openNewProject());
      this.$('menuOpenGallery')?.addEventListener('click', ()=>this.showGallery());
      this.$('menuSave')?.addEventListener('click', ()=>this.saveNow());
      this.$('menuExportPng')?.addEventListener('click', ()=>this.exportPNG());
      this.$('menuExportJpg')?.addEventListener('click', ()=>this.exportJPG());
      this.$('menuExportWebp')?.addEventListener('click', ()=>this.exportWEBP());
      this.$('menuExportGif')?.addEventListener('click', ()=>this.exportGIF());
      this.$('menuExportMp4')?.addEventListener('click', ()=>this.exportMP4());
      this.$('menuUndo')?.addEventListener('click', ()=>this.undo());
      this.$('menuRedo')?.addEventListener('click', ()=>this.redo());
      this.$('menuImportImage')?.addEventListener('click', ()=>this.$('imageInput')?.click());
      this.$('menuClearLayer')?.addEventListener('click', ()=>{ if(confirm('Limpar camada ativa?')){ ASP.layers.clearActive(this.project); this.refreshCanvas(); }});
      this.$('menuFillLayer')?.addEventListener('click', ()=>{ ASP.layers.fillActive(this.project, this.color?.hex || '#ffffff'); this.refreshCanvas(); });
      this.$('menuFlipH')?.addEventListener('click', ()=>this.flipCanvas(true,false));
      this.$('menuFlipV')?.addEventListener('click', ()=>this.flipCanvas(false,true));
    }
    bindTools(){
      document.querySelectorAll('[data-tool]').forEach(btn=>{
        btn.addEventListener('click', ()=> this.setTool(btn.dataset.tool));
      });
      this.$('brushSize')?.addEventListener('input', (e)=>this.setBrushProp('size', +e.target.value));
      this.$('brushOpacity')?.addEventListener('input',(e)=>this.setBrushProp('opacity', +e.target.value/100));
      this.$('brushFlow')?.addEventListener('input',(e)=>this.setBrushProp('flow', +e.target.value/100));
      this.$('brushStabilizer')?.addEventListener('input',(e)=>this.setBrushProp('stabilization', +e.target.value/100));
      this.$('brushSpacing')?.addEventListener('input',(e)=>this.setBrushProp('spacing', +e.target.value/100));
      this.$('brushHardness')?.addEventListener('input',(e)=>this.setBrushProp('hardness', +e.target.value/100));
      this.$('brushSizeVal') && (this.$('brushSizeVal').textContent = this.brush?.size||8);
    }
    bindPanels(){
      // layer panel actions
      this.$('btnAddLayer')?.addEventListener('click', ()=>{ ASP.layers.addLayer(this.project); this.renderLayers(); this.refreshCanvas(); });
      this.$('btnDeleteLayer')?.addEventListener('click', ()=>{ ASP.layers.deleteLayer(this.project, this.project?.activeLayerId); this.renderLayers(); this.refreshCanvas(); });
      this.$('btnDuplicateLayer')?.addEventListener('click', ()=>{ ASP.layers.duplicateLayer(this.project, this.project?.activeLayerId); this.renderLayers(); this.refreshCanvas(); });
      this.$('btnMergeDown')?.addEventListener('click', ()=>{ ASP.layers.mergeDown(this.project, this.project?.activeLayerId); this.renderLayers(); this.refreshCanvas(); });
      this.$('btnClearLayer')?.addEventListener('click', ()=>{ ASP.layers.clearActive(this.project); this.refreshCanvas(); });
      this.$('layerOpacity')?.addEventListener('input',(e)=>{ const l=ASP.layers.getActive(this.project); if(l){ l.opacity=+e.target.value; this.refreshCanvas(); this.$('layerOpacityVal').textContent=l.opacity+'%'; }});
      this.$('layerBlend')?.addEventListener('change',(e)=>{ const l=ASP.layers.getActive(this.project); if(l){ l.blend=e.target.value; this.refreshCanvas(); }});
      // color inputs
      this.$('colorHex')?.addEventListener('change',(e)=>{ this.color?.setHex?.(e.target.value); this.syncColorUI(); });
      this.$('btnEyedropper')?.addEventListener('click', ()=> this.setTool('eyedropper'));
      // animation controls
      this.$('btnAddFrame')?.addEventListener('click', ()=>{ this.animation?.addFrame?.(this.project); this.refreshAnimationUI(); });
      this.$('btnDupFrame')?.addEventListener('click', ()=>{ this.animation?.duplicateFrame?.(this.project); this.refreshAnimationUI(); });
      this.$('btnDeleteFrame')?.addEventListener('click', ()=>{ this.animation?.deleteFrame?.(this.project); this.refreshAnimationUI(); });
      this.$('btnPlayAnim')?.addEventListener('click', ()=>{ this.animation?.togglePlay?.(this.project, ()=>this.refreshCanvas()); this.refreshAnimationUI(); });
      this.$('btnOnionSkin')?.addEventListener('click', ()=>{ this.animation.onion=!this.animation.onion; this.$('btnOnionSkin')?.classList.toggle('active', this.animation.onion); this.refreshCanvas(); });
      this.$('fpsInput')?.addEventListener('change',(e)=>{ if(this.animation) this.animation.fps=Math.max(1,Math.min(60,+e.target.value||12)); });
    }
    openModal(id){ const m=this.$(id); if(!m) return; m.classList.remove('hidden'); m.classList.add('open'); m.style.display='flex'; document.body.classList.add('modal-open'); }
    closeModal(id){ const m=this.$(id); if(!m) return; m.classList.remove('open'); m.classList.add('hidden'); m.style.display='none'; if(!document.querySelector('.modal.open')) document.body.classList.remove('modal-open'); }
    openNewProject(){ this.openModal('newProjectModal'); }
    openExportModal(){ this.openModal('exportModal'); }
    openCanvasSettings(){ const p=this.project; if(!p) return; this.$('resizeWidth') && (this.$('resizeWidth').value=p.width); this.$('resizeHeight') && (this.$('resizeHeight').value=p.height); this.openModal('resizeModal'); }
    createCanvasFromModal(){ return this.createProjectFromModal(); }
    async saveNow(){ await this.saveProjectNow?.(); this.toast('Projeto salvo.'); }
    async saveProject(){ return this.saveProjectNow?.(); }
    syncUI(){ this.renderLayers(); this.syncBrushUI(); this.syncToolUI(); this.syncColorUI(); this.updateHistoryButtons?.(); this.refreshAnimationUI?.(); }
    syncBrushUI(){
      const b=this.brush || (ASP.BrushEngine?.getActive?.()) || {};
      if(this.$('brushSize')) this.$('brushSize').value=b.size||8;
      if(this.$('brushSizeVal')) this.$('brushSizeVal').textContent=Math.round(b.size||8);
      if(this.$('brushOpacity')) this.$('brushOpacity').value=Math.round((b.opacity??1)*100);
      if(this.$('brushOpacityVal')) this.$('brushOpacityVal').textContent=Math.round((b.opacity??1)*100)+'%';
      if(this.$('brushFlow')) this.$('brushFlow').value=Math.round((b.flow??1)*100);
      if(this.$('brushFlowVal')) this.$('brushFlowVal').textContent=Math.round((b.flow??1)*100)+'%';
      if(this.$('brushStabilizer')) this.$('brushStabilizer').value=Math.round((b.stabilization??0.2)*100);
      if(this.$('brushStabilizerVal')) this.$('brushStabilizerVal').textContent=Math.round((b.stabilization??0.2)*100)+'%';
      this.renderBrushes?.();
    }
    syncToolUI(){
      document.querySelectorAll('[data-tool]').forEach(btn=>btn.classList.toggle('active', btn.dataset.tool===this.tool));
      const label=this.$('currentToolLabel'); if(label) label.textContent=this.tool;
    }
    syncColorUI(){
      const hex=this.color?.hex || '#c46a3a';
      const p=this.$('colorPreview'); if(p) p.style.background=hex;
      const hx=this.$('colorHex'); if(hx && hx.value!==hex) hx.value=hex;
    }
    filterTools(){}
    renderBrushes(){
      const list=this.$('brushList') || this.$('brushLibrary'); if(!list) return;
      const cats = ASP.BrushEngine?.categories?.() || [];
      const items = ASP.BrushEngine?.list?.() || [];
      list.innerHTML='';
      for(const b of items){
        const el=document.createElement('button');
        el.className='brush-item'+(b.id===(this.brush?.id)?' active':'');
        el.innerHTML=`<span class="brush-icon">🖌</span><span class="brush-name">${b.name}</span><span class="brush-cat">${b.category||''}</span>`;
        el.addEventListener('click', ()=>{ this.brush=ASP.BrushEngine.setActive(b.id); this.drawing?.setBrush?.(this.brush); this.syncBrushUI(); });
        list.appendChild(el);
      }
    }
    renderLayers(){
      const list=this.$('layersList'); if(!list||!this.project) return;
      list.innerHTML='';
      const layers=[...(this.project.layers||[])].slice().reverse();
      for(const layer of layers){
        const item=document.createElement('div');
        item.className='layer-item'+(layer.id===this.project.activeLayerId?' active':'');
        item.innerHTML=`<button class="layer-vis" data-vis>${layer.visible!==false?'👁':'🚫'}</button>
          <div class="layer-thumb"><canvas width="48" height="36"></canvas></div>
          <div class="layer-name">${layer.name||'Camada'}</div>
          <button class="layer-lock" data-lock>${layer.locked?'🔒':'🔓'}</button>`;
        const thumb=item.querySelector('canvas'); const tctx=thumb.getContext('2d');
        tctx.fillStyle='#fff'; tctx.fillRect(0,0,thumb.width,thumb.height);
        if(layer.canvas){ const r=Math.min(thumb.width/layer.canvas.width, thumb.height/layer.canvas.height); const w=layer.canvas.width*r,h=layer.canvas.height*r; tctx.drawImage(layer.canvas,(thumb.width-w)/2,(thumb.height-h)/2,w,h); }
        item.addEventListener('click',(e)=>{ if(e.target.closest('[data-vis]')||e.target.closest('[data-lock]')) return; this.project.activeLayerId=layer.id; this.renderLayers(); this.syncUI(); });
        item.querySelector('[data-vis]')?.addEventListener('click',(e)=>{ e.stopPropagation(); layer.visible = layer.visible===false; this.renderLayers(); this.refreshCanvas(); });
        item.querySelector('[data-lock]')?.addEventListener('click',(e)=>{ e.stopPropagation(); layer.locked=!layer.locked; this.renderLayers(); });
        list.appendChild(item);
      }
      const active=ASP.layers.getActive(this.project);
      if(active){
        if(this.$('layerOpacity')){ this.$('layerOpacity').value=active.opacity??100; }
        if(this.$('layerOpacityVal')){ this.$('layerOpacityVal').textContent=(active.opacity??100)+'%'; }
        if(this.$('layerBlend')) this.$('layerBlend').value=active.blend||'normal';
      }
    }
    refreshCanvas(){ this.drawing?.requestRender?.(); this.drawing?.render?.(); this.autoSaveThumbnail?.(); }
    refreshAnimationUI(){ this.animation?.renderUI?.(this.project, this.$('timelineFrames'), (idx)=>{ this.animation?.goToFrame?.(this.project, idx); this.refreshCanvas(); this.renderLayers(); }); if(this.$('fpsInput') && this.animation) this.$('fpsInput').value=this.animation.fps||12; }
    setTool(tool){ this.tool=tool; this.drawing?.setTool?.(tool); this.syncToolUI(); if(tool==='eyedropper') this.toast('Conta-gotas: clique no canvas.'); }
    setBrushProp(key, value){ if(!this.brush) this.brush = ASP.BrushEngine?.getActive?.(); if(!this.brush) return; this.brush[key]=value; if(key==='opacity'||key==='flow'||key==='stabilization'||key==='spacing'||key==='hardness'){ /* already normalized */ } this.drawing?.setBrush?.(this.brush); this.syncBrushUI(); }
    adjustBrushSize(delta){ if(!this.brush) this.brush = ASP.BrushEngine?.getActive?.(); this.brush.size=Math.max(1, Math.min(500,(this.brush.size||8)+delta)); this.drawing?.setBrush?.(this.brush); this.syncBrushUI(); }
    undo(){ this.history?.undo?.(this.project); this.refreshCanvas(); this.renderLayers(); this.updateHistoryButtons?.(); }
    redo(){ this.history?.redo?.(this.project); this.refreshCanvas(); this.renderLayers(); this.updateHistoryButtons?.(); }
    updateHistoryButtons(){ if(this.$('btnUndo')) this.$('btnUndo').disabled = !(this.history?.canUndo?.()); if(this.$('btnRedo')) this.$('btnRedo').disabled = !(this.history?.canRedo?.()); }
    updateUndoRedoLabels(){ this.updateHistoryButtons(); }
    flipCanvas(h,v){ const l=ASP.layers.getActive(this.project); if(!l||!l.canvas) return; const c=document.createElement('canvas'); c.width=l.canvas.width; c.height=l.canvas.height; const ctx=c.getContext('2d'); ctx.translate(h?c.width:0, v?c.height:0); ctx.scale(h?-1:1, v?-1:1); ctx.drawImage(l.canvas,0,0); l.ctx.clearRect(0,0,l.canvas.width,l.canvas.height); l.ctx.drawImage(c,0,0); this.refreshCanvas(); this.history?.push?.('Flip', this.project); }
    importImageToLayer(file){
      const reader=new FileReader();
      reader.onload=(ev)=>{
        const img=new Image();
        img.onload=()=>{
          const l=ASP.layers.addLayer(this.project, file.name.replace(/\.[^.]+$/,'')||'Imagem');
          const ctx=l.ctx; const p=this.project;
          const r=Math.min(p.width/img.width, p.height/img.height, 1);
          const w=img.width*r, h=img.height*r;
          ctx.drawImage(img,(p.width-w)/2,(p.height-h)/2,w,h);
          this.renderLayers(); this.refreshCanvas(); this.history?.push?.('Importar imagem', this.project);
        };
        img.src=ev.target.result;
      };
      reader.readAsDataURL(file);
    }
    resizeCanvasPrompt(apply=false){
      const p=this.project; if(!p) return;
      if(!apply){ this.openCanvasSettings(); return; }
      const w=Math.max(1, Math.min(8192, parseInt(this.$('resizeWidth')?.value||p.width,10)));
      const h=Math.max(1, Math.min(8192, parseInt(this.$('resizeHeight')?.value||p.height,10)));
      for(const l of (p.layers||[])){
        const c=document.createElement('canvas'); c.width=w; c.height=h; const ctx=c.getContext('2d'); ctx.drawImage(l.canvas,0,0);
        l.canvas=c; l.ctx=ctx;
      }
      p.width=w; p.height=h;
      this.drawing?.setProject?.(p);
      this.drawing?.resizeCanvas?.();
      this.closeModal('resizeModal'); this.refreshCanvas(); this.renderLayers(); this.toast('Canvas redimensionado.');
    }
    runExport(){
      const type=this.$('exportFormat')?.value||'png';
      if(type==='png') return this.exportPNG();
      if(type==='jpg') return this.exportJPG();
      if(type==='webp') return this.exportWEBP();
      if(type==='gif') return this.exportGIF();
      if(type==='mp4') return this.exportMP4();
      if(type==='artstudio') return this.exportProjectFile();
    }
  }

  ASP.UI = new UIController();


/* ===== ARTSTUDIO PRO PATCH: gallery + canvas creation + real button wiring ===== */
(() => {
  const ASP = window.ASP;
  const UI = ASP.UI;
  const U = ASP.Utils;
  if (!UI) return;
  const P = UI.prototype;

  P.cacheEls = function(){
    const byId = (id)=>document.getElementById(id);
    this.els = this.els || {};
    const map = {
      galleryView:'galleryView', editorView:'editorView', projectGrid:'projectGrid', galleryEmpty:'galleryEmpty',
      gallerySearch:'gallerySearch', gallerySort:'gallerySort', galleryViewMode:'galleryViewMode', galleryFilter:'galleryFilter',
      btnNewProject:'btnNewProject', btnNewFolder:'btnNewFolder', btnImportImage:'btnImportImage', btnImportImageHome:'btnImportImageHome',
      btnOpenProject:'btnOpenProject', openProjectInput:'openProjectInput', importImageInput:'importImageInput',
      btnBackGallery:'btnBackGallery', btnSave:'btnSave', btnUndo:'btnUndo', btnRedo:'btnRedo', btnClear:'btnClear',
      btnExport:'btnExport', btnImportToLayer:'btnImportToLayer', importToLayerInput:'importToLayerInput',
      btnZoomIn:'btnZoomIn', btnZoomOut:'btnZoomOut', zoomLabel:'zoomLabel', btnFit:'btnFit', btnCenter:'btnCenter',
      btnResetRotation:'btnResetRotation', btnFlipH:'btnFlipH', btnFlipV:'btnFlipV', btnSymmetry:'btnSymmetry',
      btnGrid:'btnGrid', btnRulers:'btnRulers', btnFullscreen:'btnFullscreen',
      projectNameLabel:'projectNameLabel', projectMetaLabel:'projectMetaLabel', cursorPosLabel:'cursorPosLabel', saveStatusLabel:'saveStatusLabel', activeToolLabel:'activeToolLabel',
      viewport:'viewport', stageWrap:'stageWrap', checkerboard:'checkerboard', drawCanvas:'drawCanvas', overlayCanvas:'overlayCanvas',
      brushSize:'brushSize', brushSizeVal:'brushSizeVal', brushOpacity:'brushOpacity', brushOpacityVal:'brushOpacityVal',
      brushHardness:'brushHardness', brushHardnessVal:'brushHardnessVal', brushSpacing:'brushSpacing', brushSpacingVal:'brushSpacingVal',
      brushFlow:'brushFlow', brushFlowVal:'brushFlowVal', brushStabilizer:'brushStabilizer', brushStabilizerVal:'brushStabilizerVal', brushTexture:'brushTexture',
      brushCategory:'brushCategory', brushLibrary:'brushLibrary', currentBrushName:'currentBrushName',
      btnSaveCustomBrush:'btnSaveCustomBrush', btnResetBrush:'btnResetBrush',
      btnAddLayer:'btnAddLayer', btnDeleteLayer:'btnDeleteLayer', btnDuplicateLayer:'btnDuplicateLayer', btnMergeDown:'btnMergeDown', btnClearLayer:'btnClearLayer',
      layerBlendMode:'layerBlendMode', layerOpacity:'layerOpacity', layerOpacityVal:'layerOpacityVal', layersList:'layersList',
      btnPlayAnim:'btnPlayAnim', btnAddFrame:'btnAddFrame', btnDuplicateFrame:'btnDuplicateFrame', btnDeleteFrame:'btnDeleteFrame',
      btnOnionSkin:'btnOnionSkin', fpsInput:'fpsInput', timelineFrames:'timelineFrames', btnExportGIF:'btnExportGIF', btnExportSequence:'btnExportSequence',
      recentColors:'recentColors', paletteRow:'paletteRow', btnAddPaletteColor:'btnAddPaletteColor', btnEyedropper:'btnEyedropper',
      statusTool:'statusTool', statusSize:'statusSize', statusZoom:'statusZoom', statusSaved:'statusSaved',
      newProjectModal:'newProjectModal', exportModal:'exportModal', resizeModal:'resizeModal',
      btnCreateProject:'btnCreateProject', btnCancelCreate:'btnCancelCreate',
      presetGrid:'presetGrid', presetCanvasTitle:'presetCanvasTitle', presetCanvasMeta:'presetCanvasMeta',
      newProjectName:'newProjectName', newWidth:'newWidth', newHeight:'newHeight', newDPI:'newDPI', newBg:'newBg', newBgCustom:'newBgCustom', newBgCustomWrap:'newBgCustomWrap',
      cpPreviewFrame:'cpPreviewFrame', cpPreview:'cpPreview', cpPreviewDim:'cpPreviewDim', cpPreviewDpi:'cpPreviewDpi',
      exportFormat:'exportFormat', exportScale:'exportScale', exportBg:'exportBg', exportTransparentWrap:'exportTransparentWrap', btnDoExport:'btnDoExport',
      resizeWidth:'resizeWidth', resizeHeight:'resizeHeight', btnApplyResize:'btnApplyResize', btnCancelResize:'btnCancelResize',
      btnToolMenu:'btnToolMenu', btnFileMenu:'btnFileMenu', toolMenu:'toolMenu', fileMenu:'fileMenu',
      canvasContextMenu:'canvasContextMenu', layerContextMenu:'layerContextMenu'
    };
    for(const [k,id] of Object.entries(map)) this.els[k]=byId(id);
    // keep legacy names used elsewhere
    this.els.canvas = this.els.drawCanvas;
    this.els.canvasWrap = this.els.stageWrap;
    this.els.canvasArea = this.els.viewport;
  };

  P.showGallery = function(){
    this.view='gallery';
    this.els.galleryView?.classList.remove('hidden');
    this.els.editorView?.classList.add('hidden');
    document.body.classList.remove('editor-mode');
  };
  P.showEditor = function(){
    this.view='editor';
    this.els.galleryView?.classList.add('hidden');
    this.els.editorView?.classList.remove('hidden');
    document.body.classList.add('editor-mode');
    setTimeout(()=>this.drawing?.resizeToViewport(), 30);
  };

  P.toast = function(msg){
    let t=document.getElementById('aspToast');
    if(!t){ t=document.createElement('div'); t.id='aspToast'; t.style.cssText='position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:#1d232b;color:#eef2f8;padding:10px 14px;border:1px solid #3a4452;border-radius:10px;z-index:9999;opacity:0;transition:opacity .2s,transform .2s;pointer-events:none;font:13px/1.3 sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)'; document.body.appendChild(t); }
    t.textContent=msg; t.style.opacity='1'; t.style.transform='translateX(-50%) translateY(-4px)';
    clearTimeout(this._toastT); this._toastT=setTimeout(()=>{t.style.opacity='0'; t.style.transform='translateX(-50%) translateY(0)';},1700);
  };

  P.bindTopbar = function(){
    this.els.btnBackGallery?.addEventListener('click', async ()=>{ await this.saveNow(true); this.showGallery(); this.refreshGallery(); });
    this.els.btnSave?.addEventListener('click', ()=> this.saveNow(true));
    this.els.btnUndo?.addEventListener('click', ()=> { this.undo(); });
    this.els.btnRedo?.addEventListener('click', ()=> { this.redo(); });
    this.els.btnClear?.addEventListener('click', ()=> { if(confirm('Limpar a camada ativa?')) this.clearActiveLayer(); });
    this.els.btnExport?.addEventListener('click', ()=> this.openExportModal());
    this.els.btnZoomOut?.addEventListener('click', ()=> this.drawing?.zoomBy(0.9));
    this.els.btnZoomIn?.addEventListener('click', ()=> this.drawing?.zoomBy(1.1));
    this.els.btnFit?.addEventListener('click', ()=> this.drawing?.fitToScreen());
    this.els.btnCenter?.addEventListener('click', ()=> this.drawing?.resetView());
    this.els.btnResetRotation?.addEventListener('click', ()=> { this.drawing.rotation=0; this.drawing.applyView?.(); this.drawing.render(); });
    this.els.btnFlipH?.addEventListener('click', ()=> this.flip('h'));
    this.els.btnFlipV?.addEventListener('click', ()=> this.flip('v'));
    this.els.btnSymmetry?.addEventListener('click', (e)=>{ this.drawing.symmetry=!this.drawing.symmetry; e.currentTarget.classList.toggle('active', this.drawing.symmetry); this.drawing.render(); this.toast(this.drawing.symmetry?'Simetria ativada':'Simetria desativada'); });
    this.els.btnGrid?.addEventListener('click', (e)=>{ this.drawing.showGrid=!this.drawing.showGrid; e.currentTarget.classList.toggle('active', this.drawing.showGrid); this.drawing.render(); });
    this.els.btnRulers?.addEventListener('click', (e)=>{ this.drawing.showRulers=!this.drawing.showRulers; e.currentTarget.classList.toggle('active', this.drawing.showRulers); this.drawing.render(); });
    this.els.btnFullscreen?.addEventListener('click', ()=>{ if(!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); });
  };

  P.bindEvents = function(){
    // Gallery actions
    this.els.btnNewProject?.addEventListener('click', ()=>this.openNewProject());
    this.els.btnNewFolder?.addEventListener('click', ()=>this.createFolder());
    this.els.btnImportImage?.addEventListener('click', ()=> this.els.importImageInput?.click());
    this.els.btnImportImageHome?.addEventListener('click', ()=> this.els.importImageInput?.click());
    this.els.btnOpenProject?.addEventListener('click', ()=> this.els.openProjectInput?.click());
    this.els.importImageInput?.addEventListener('change', (e)=>{ const f=e.target.files?.[0]; if(f) this.importImageAsNewProject(f); e.target.value=''; });
    this.els.openProjectInput?.addEventListener('change', (e)=>{ const f=e.target.files?.[0]; if(f) this.openProjectFile(f); e.target.value=''; });
    this.els.gallerySearch?.addEventListener('input', ()=> this.renderProjects());
    this.els.gallerySort?.addEventListener('change', ()=> this.renderProjects());
    this.els.galleryViewMode?.addEventListener('change', ()=> this.renderProjects());
    // Folder filter
    this.els.galleryFilter?.addEventListener('click', (e)=>{
      const item=e.target.closest('.gf-item'); if(!item) return;
      this.els.galleryFilter.querySelectorAll('.gf-item').forEach(x=>x.classList.remove('active'));
      item.classList.add('active');
      this.currentFolder = item.dataset.folder || 'all';
      this.renderProjects();
    });
    // Search toggle (mobile)
    this.els.btnSearchToggle?.addEventListener('click', ()=>{
      const s=this.els.gallerySearch; if(!s) return; s.classList.toggle('mobile-open'); if(s.classList.contains('mobile-open')) s.focus();
    });

    // Editor import-to-layer
    this.els.btnImportToLayer?.addEventListener('click', ()=> this.els.importToLayerInput?.click());
    this.els.importToLayerInput?.addEventListener('change', (e)=>{ const f=e.target.files?.[0]; if(f) this.importImageToActiveLayer(f); e.target.value=''; });

    // Layers
    this.els.btnAddLayer?.addEventListener('click', ()=> this.addLayer());
    this.els.btnDeleteLayer?.addEventListener('click', ()=> this.deleteLayer());
    this.els.btnDuplicateLayer?.addEventListener('click', ()=> this.duplicateLayer());
    this.els.btnMergeDown?.addEventListener('click', ()=> this.mergeDown());
    this.els.btnClearLayer?.addEventListener('click', ()=> { if(confirm('Limpar camada ativa?')) this.clearActiveLayer(); });
    this.els.layerBlendMode?.addEventListener('change', (e)=> this.setLayerBlendMode(e.target.value));
    this.els.layerOpacity?.addEventListener('input', (e)=>{ const v=Number(e.target.value)/100; if(this.els.layerOpacityVal) this.els.layerOpacityVal.textContent=Math.round(v*100)+'%'; this.setLayerOpacity(v); });

    // Export
    this.els.btnDoExport?.addEventListener('click', ()=> this.doExport());
    this.els.exportFormat?.addEventListener('change', ()=> this.syncExportUI());
    this.els.exportBg?.addEventListener('change', ()=> this.syncExportUI());

    // Menus
    this.els.btnToolMenu?.addEventListener('click', (e)=>{ e.stopPropagation(); this.toggleMenu('toolMenu'); });
    this.els.btnFileMenu?.addEventListener('click', (e)=>{ e.stopPropagation(); this.toggleMenu('fileMenu'); });
    document.addEventListener('click', ()=> this.closeMenus());
    this.els.toolMenu?.addEventListener('click', (e)=>{ const b=e.target.closest('[data-action]'); if(!b) return; this.handleMenuAction(b.dataset.action); this.closeMenus(); });
    this.els.fileMenu?.addEventListener('click', (e)=>{ const b=e.target.closest('[data-action]'); if(!b) return; this.handleMenuAction(b.dataset.action); this.closeMenus(); });

    // Keyboard
    window.addEventListener('keydown', (e)=> this.onKeyDown(e));
    window.addEventListener('resize', ()=> this.drawing?.resizeToViewport?.());
  };

  P.toggleMenu = function(id){
    const m=this.els[id]; if(!m) return;
    const open=m.classList.contains('open');
    this.closeMenus();
    if(!open) m.classList.add('open');
  };
  P.closeMenus = function(){ this.els.toolMenu?.classList.remove('open'); this.els.fileMenu?.classList.remove('open'); };
  P.handleMenuAction = function(action){
    const map = {
      'new-project': ()=>this.openNewProject(),
      'save': ()=>this.saveNow(true),
      'export': ()=>this.openExportModal(),
      'import-image': ()=>this.els.importToLayerInput?.click(),
      'back-gallery': async ()=>{ await this.saveNow(true); this.showGallery(); this.refreshGallery(); },
      'resize-canvas': ()=>this.openCanvasSettings(),
      'clear-layer': ()=>{ if(confirm('Limpar camada ativa?')) this.clearActiveLayer(); },
      'undo': ()=>this.undo(),
      'redo': ()=>this.redo(),
      'flip-h': ()=>this.flip('h'),
      'flip-v': ()=>this.flip('v'),
    };
    if(map[action]) map[action]();
  };

  P.onKeyDown = function(e){
    if (e.target && (e.target.tagName==='INPUT' || e.target.tagName==='TEXTAREA' || e.target.tagName==='SELECT' || e.target.isContentEditable)) return;
    const k=e.key.toLowerCase();
    const ctrl=e.ctrlKey||e.metaKey;
    if(ctrl && k==='z'){ e.preventDefault(); this.undo(); return; }
    if(ctrl && (k==='y' || (e.shiftKey && k==='z'))){ e.preventDefault(); this.redo(); return; }
    if(ctrl && k==='s'){ e.preventDefault(); this.saveNow(true); return; }
    if(ctrl && k==='e'){ e.preventDefault(); this.openExportModal(); return; }
    if(k==='b') this.setTool('brush');
    if(k==='e' && !ctrl) this.setTool('eraser');
    if(k==='v') this.setTool('move');
    if(k==='g') this.setTool('bucket');
    if(k==='i') this.setTool('eyedropper');
    if(k==='l') this.setTool('line');
    if(k==='r') this.setTool('rect');
    if(k==='o') this.setTool('ellipse');
    if(k==='['){ this.brush.size=Math.max(1,this.brush.size-2); this.syncBrushUI(); }
    if(k===']'){ this.brush.size=Math.min(500,this.brush.size+2); this.syncBrushUI(); }
  };

  P.bindModals = function(){
    // Close buttons
    document.querySelectorAll('[data-close-modal]').forEach(btn=>btn.addEventListener('click', ()=> this.closeModal(btn.dataset.closeModal)));
    // Click outside
    document.querySelectorAll('.modal').forEach(m=>m.addEventListener('click',(e)=>{ if(e.target===m) this.closeModal(m.id); }));
    // New project modal actions
    this.els.btnCreateProject?.addEventListener('click', ()=> this.createProjectFromModal());
    this.els.btnCancelNew?.addEventListener('click', ()=> this.closeModal('newProjectModal'));
    // presets click
    this.els.presetGrid?.addEventListener('click', (e)=>{
      const btn=e.target.closest('.preset'); if(!btn) return;
      this.els.presetGrid.querySelectorAll('.preset').forEach(p=>p.classList.remove('active'));
      btn.classList.add('active');
      this.applyPreset(btn);
    });
    // category tabs
    document.querySelectorAll('.canvas-cat').forEach(btn=>btn.addEventListener('click', ()=>{
      document.querySelectorAll('.canvas-cat').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      this.renderPresetCategory(btn.dataset.cat || 'illustration');
    }));
    // custom inputs
    ['newW','newH','newDpi','newBg','newBgColor','newProjectName'].forEach(id=>{
      const el=byId(id); if(!el) return;
      el.addEventListener('input', ()=> this.syncCanvasPreview());
      el.addEventListener('change', ()=> this.syncCanvasPreview());
    });
    // orientation
    document.querySelectorAll('.orient-btn').forEach(btn=>btn.addEventListener('click', ()=>{
      document.querySelectorAll('.orient-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      this.applyOrientation(btn.dataset.orient);
    }));

    // Resize modal
    this.els.btnApplyResize?.addEventListener('click', ()=> this.applyResize());
    this.els.btnCancelResize?.addEventListener('click', ()=> this.closeModal('resizeModal'));

    // Brush editor (basic)
    this.els.btnEditBrush?.addEventListener('click', ()=> this.openModal('brushEditorModal'));
    this.els.btnNewBrush?.addEventListener('click', ()=> this.createCustomBrush());
  };

  P.applyResize = function(){
    if(!this.project) return;
    const w = Math.max(16, Math.min(8192, parseInt(this.els.resizeWidth?.value||this.project.width,10)||this.project.width));
    const h = Math.max(16, Math.min(8192, parseInt(this.els.resizeHeight?.value||this.project.height,10)||this.project.height));
    if(w===this.project.width && h===this.project.height){ this.closeModal('resizeModal'); return; }
    const oldW=this.project.width, oldH=this.project.height;
    this.project.width=w; this.project.height=h;
    const layers = this.layers?.list?.() || [];
    layers.forEach(l=>{
      const old = l.canvas;
      const c = document.createElement('canvas'); c.width=w; c.height=h;
      const ctx=c.getContext('2d');
      ctx.drawImage(old,0,0);
      l.canvas=c; l.ctx=ctx;
    });
    // resize animation frames too
    this.project.frames = (this.project.frames||[]).map(f=>{
      return { ...f, layers: (f.layers||[]).map(fl=>{
        if(!fl.imageData) return { ...fl, width:w, height:h };
        // keep raster as-is; drawing engine uses layer canvases
        return { ...fl, width:w, height:h };
      }) };
    });
    this.canvas.width=w; this.canvas.height=h; this.overlay.width=w; this.overlay.height=h;
    this.drawing.setSize(w,h);
    this.fitToScreen();
    this.markDirty(); this.renderLayers(); this.drawing.render();
    this.closeModal('resizeModal');
    this.setStatus(`Canvas redimensionado: ${w}?${h}`);
    this.pushHistory?.('Resize');
  };

  P.createCustomBrush = function(){
    const name = prompt('Nome do pincel personalizado:', 'Meu pincel');
    if(!name) return;
    const b = {
      id: 'custom_'+Date.now(),
      name,
      category:'custom',
      size: +(this.els.brushSize?.value||12),
      opacity: +(this.els.brushOpacity?.value||100)/100,
      hardness: +(this.els.brushHardness?.value||80)/100,
      spacing: +(this.els.brushSpacing?.value||10)/100,
      flow: +(this.els.brushFlow?.value||100)/100,
      texture: this.els.brushTexture?.value||'none',
      stabilizer: +(this.els.brushStabilizer?.value||10),
      shape: this.els.brushShape?.value||'round'
    };
    this.customBrushes = this.customBrushes || [];
    this.customBrushes.push(b);
    this.currentBrush = { ...this.currentBrush, ...b };
    this.renderBrushList?.();
    this.syncBrushUI();
    this.setStatus('Pincel personalizado criado.');
  };

  P.importImageToLayer = async function(file){
    if(!file || !this.project) return;
    const url = await U.readAsDataURL(file);
    await this.addImageAsLayer(url, file.name.replace(/\.[^.]+$/,'') || 'Imagem');
    this.setStatus('Imagem importada como camada.');
  };

  P.addImageAsLayer = function(url, name='Imagem'){
    return new Promise((resolve,reject)=>{
      const img = new Image();
      img.onload = ()=>{
        const l = this.layers.addLayer(name || 'Imagem');
        const c=l.ctx;
        // fit image into canvas proportionally
        const cw=this.project.width, ch=this.project.height;
        const scale = Math.min(cw/img.width, ch/img.height, 1);
        const w=img.width*scale, h=img.height*scale;
        const x=(cw-w)/2, y=(ch-h)/2;
        c.drawImage(img,x,y,w,h);
        this.renderLayers(); this.drawing.render(); this.markDirty();
        resolve(l);
      };
      img.onerror=reject;
      img.src=url;
    });
  };




  // === NEW CANVAS MODAL (ArtStudio Pro) ===
  P._canvasPresets = [
    {id:'custom', cat:'Ilustra??o', name:'Personalizado', w:2048, h:2048, icon:'?', dpi:72},
    {id:'sq1', cat:'Ilustra??o', name:'Quadrado 1:1', w:2048, h:2048, icon:'?', dpi:72},
    {id:'p34', cat:'Ilustra??o', name:'Retrato 3:4', w:1536, h:2048, icon:'?', dpi:72},
    {id:'l43', cat:'Ilustra??o', name:'Paisagem 4:3', w:2048, h:1536, icon:'?', dpi:72},
    {id:'v916', cat:'Ilustra??o', name:'Vertical 9:16', w:1080, h:1920, icon:'??', dpi:72},
    {id:'h169', cat:'Ilustra??o', name:'Horizontal 16:9', w:1920, h:1080, icon:'??', dpi:72},
    {id:'hd', cat:'Ilustra??o', name:'Tela HD', w:1280, h:720, icon:'HD', dpi:72},
    {id:'2k', cat:'Ilustra??o', name:'Tela 2K', w:2560, h:1440, icon:'2K', dpi:72},
    {id:'4k', cat:'Ilustra??o', name:'Tela 4K', w:3840, h:2160, icon:'4K', dpi:72},
    {id:'a4', cat:'Impress?o', name:'A4', w:2480, h:3508, icon:'A4', dpi:300},
    {id:'a5', cat:'Impress?o', name:'A5', w:1748, h:2480, icon:'A5', dpi:300},
    {id:'a3', cat:'Impress?o', name:'A3', w:3508, h:4961, icon:'A3', dpi:300},
    {id:'letter', cat:'Impress?o', name:'Carta', w:2550, h:3300, icon:'LT', dpi:300},
    {id:'printc', cat:'Impress?o', name:'Personalizado (impress?o)', w:3000, h:3000, icon:'?', dpi:300},
    {id:'igpost', cat:'Redes sociais', name:'Instagram Post', w:1080, h:1080, icon:'IG', dpi:72},
    {id:'igstory', cat:'Redes sociais', name:'Instagram Story', w:1080, h:1920, icon:'IG', dpi:72},
    {id:'yt', cat:'Redes sociais', name:'YouTube Thumbnail', w:1280, h:720, icon:'YT', dpi:72},
    {id:'tiktok', cat:'Redes sociais', name:'TikTok', w:1080, h:1920, icon:'TT', dpi:72},
    {id:'fb', cat:'Redes sociais', name:'Facebook Post', w:1200, h:630, icon:'FB', dpi:72},
    {id:'animc', cat:'Anima??o', name:'Canvas personalizado (anima??o)', w:1920, h:1080, icon:'??', dpi:72},
    {id:'animsq', cat:'Anima??o', name:'Anima??o quadrada', w:1080, h:1080, icon:'?', dpi:72},
    {id:'animh', cat:'Anima??o', name:'Anima??o horizontal', w:1920, h:1080, icon:'?', dpi:72},
  ];
  P._canvasCat = 'Ilustra??o';
  P._canvasSelected = 'sq1';
  P._canvasBG = '#ffffff';

  P.openNewProject = function(){
    const m = this.$('newProjectModal'); if(!m) return;
    m.classList.remove('hidden'); m.classList.add('open');
    // defaults
    this._canvasCat = 'Ilustra??o';
    this._canvasSelected = 'sq1';
    this._canvasBG = '#ffffff';
    this.$('newProjectName') && (this.$('newProjectName').value = 'Sem t?tulo');
    this.$('newW') && (this.$('newW').value = 2048);
    this.$('newH') && (this.$('newH').value = 2048);
    this.$('newDpi') && (this.$('newDpi').value = 72);
    this.$('newBg') && (this.$('newBg').value = '#ffffff');
    this.$('newBgColor') && (this.$('newBgColor').value = '#ffffff');
    this._renderCanvasCategories();
    this._renderCanvasPresets();
    this._syncCanvasPreview();
  };

  P._renderCanvasCategories = function(){
    const wrap = this.$('canvasCatList'); if(!wrap) return;
    const cats = [...new Set(this._canvasPresets.map(p=>p.cat))];
    wrap.innerHTML = cats.map(c=>`<button class="canvas-cat ${c===this._canvasCat?'active':''}" data-cat="${c}">${c}</button>`).join('');
    wrap.querySelectorAll('[data-cat]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        this._canvasCat = btn.dataset.cat;
        this._renderCanvasCategories();
        this._renderCanvasPresets();
      });
    });
  };

  P._renderCanvasPresets = function(){
    const wrap = this.$('canvasPresetList'); if(!wrap) return;
    const items = this._canvasPresets.filter(p=>p.cat===this._canvasCat);
    wrap.innerHTML = items.map(p=>`
      <button class="canvas-preset ${p.id===this._canvasSelected?'active':''}" data-preset="${p.id}">
        <span class="preset-icon">${p.icon}</span>
        <span class="preset-main">
          <span class="preset-name">${p.name}</span>
          <span class="preset-dim">${p.w} ? ${p.h} px ? ${p.dpi} DPI</span>
        </span>
      </button>`).join('');
    wrap.querySelectorAll('[data-preset]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const id = btn.dataset.preset;
        const p = this._canvasPresets.find(x=>x.id===id); if(!p) return;
        this._canvasSelected = id;
        if(this.$('newW')) this.$('newW').value = p.w;
        if(this.$('newH')) this.$('newH').value = p.h;
        if(this.$('newDpi')) this.$('newDpi').value = p.dpi;
        this._renderCanvasPresets();
        this._syncCanvasPreview();
      });
    });
  };

  P._syncCanvasPreview = function(){
    const w = Math.max(1, Math.min(8000, Number(this.$('newW')?.value||2048)));
    const h = Math.max(1, Math.min(8000, Number(this.$('newH')?.value||2048)));
    const bgSel = this.$('newBg')?.value || '#ffffff';
    let bg = bgSel;
    if(bgSel === 'custom') bg = this.$('newBgColor')?.value || '#ffffff';
    this._canvasBG = bg;
    const box = this.$('canvasPreviewBox');
    const info = this.$('canvasPreviewInfo');
    if(info) info.textContent = `${w} ? ${h} px`;
    if(box){
      const maxW = 260, maxH = 220;
      const ratio = w/h;
      let pw = maxW, ph = maxW/ratio;
      if(ph>maxH){ ph=maxH; pw=maxH*ratio; }
      box.style.width = Math.max(60,pw)+'px';
      box.style.height = Math.max(60,ph)+'px';
      if(bg === 'transparent'){
        box.style.background = 'repeating-conic-gradient(#444 0% 25%, #2a2a2a 0% 50%) 50% / 20px 20px';
      } else {
        box.style.background = bg;
      }
    }
  };

  P._swapOrientation = function(){
    const wEl = this.$('newW'); const hEl = this.$('newH');
    if(!wEl||!hEl) return;
    const w = wEl.value; wEl.value = hEl.value; hEl.value = w;
    this._syncCanvasPreview();
  };

  P.bindCanvasModal = function(){
    this.$('btnSwapOrientation')?.addEventListener('click', ()=> this._swapOrientation());
    ['newW','newH','newDpi'].forEach(id=>{
      this.$(id)?.addEventListener('input', ()=> {
        // mark as custom selection
        if(this._canvasSelected !== 'custom'){
          // keep selection but values are now custom; don't force
        }
        this._syncCanvasPreview();
      });
    });
    this.$('newBg')?.addEventListener('change', ()=>{
      const v = this.$('newBg').value;
      const pick = this.$('newBgColor');
      if(pick) pick.style.display = v==='custom' ? 'inline-block' : 'none';
      this._syncCanvasPreview();
    });
    this.$('newBgColor')?.addEventListener('input', ()=> this._syncCanvasPreview());
  };

  P.createCanvasFromModal = async function(){
    const name = (this.$('newProjectName')?.value || 'Sem t?tulo').trim() || 'Sem t?tulo';
    let w = Math.floor(Number(this.$('newW')?.value||2048));
    let h = Math.floor(Number(this.$('newH')?.value||2048));
    const dpi = Math.max(36, Math.min(600, Math.floor(Number(this.$('newDpi')?.value||72))));
    if(!Number.isFinite(w)||!Number.isFinite(h)||w<16||h<16||w>8000||h>8000){
      this.toast('Dimens?es inv?lidas (16 a 8000 px).'); return;
    }
    const bgSel = this.$('newBg')?.value || '#ffffff';
    let bg = bgSel;
    if(bgSel === 'custom') bg = this.$('newBgColor')?.value || '#ffffff';
    const preset = this._canvasPresets.find(p=>p.id===this._canvasSelected)?.name || 'Personalizado';
    const p = ASP.createProject({
      name, width:w, height:h, dpi, bgColor:bg, bgTransparent: bg==='transparent', presetName:preset
    });
    p.folderId = this._activeFolder || null;
    await ASP.Storage.saveProject(p);
    this.closeModal('newProjectModal');
    await this.openProject(p.id);
    await this.refreshGallery();
    this.toast('Canvas criado.');
    if(this._importAfterCreate){ this._importAfterCreate=false; setTimeout(()=>this.els.importImageInput?.click(), 350); }
  };

  P.createProjectFromModal = async function(){
    const name = this.$('newProjectName')?.value?.trim() || 'Sem t?tulo';
    const w = parseInt(this.$('newW')?.value||2048,10);
    const h = parseInt(this.$('newH')?.value||2048,10);
    const bg = this.$('newBg')?.value || '#ffffff';
    const preset = this.$('newPreset')?.value || 'Ilustra??o';
    const folderId = this.$('newProjectFolder')?.value || this.activeFolder || null;
    const p = ASP.makeProject({ name, width:U.clamp(w,16,8192), height:U.clamp(h,16,8192), bgColor:bg, preset, folderId });
    await ASP.Storage.saveProject(p);
    this.closeModal('newProjectModal');
    await this.openProject(p.id);
    this.toast('Canvas criado.');
    if(this._pendingImportAfterCreate){
      this._pendingImportAfterCreate = false;
      setTimeout(()=> this.els.importImageInput?.click(), 150);
    }
  };
  P.createCanvasFromModal = P.createProjectFromModal;
  P.newProjectAction = function(){ this.openNewProject(); };
  P.openProjectAction = function(){ this.els.openProjectInput?.click(); };
  P.importImageAction = function(){
    if(!this.project){
      this._pendingImportAfterCreate = true;
      this.openNewProject();
      this.toast('Crie um canvas para receber a imagem.');
      return;
    }
    this.els.importImageInput?.click();
  };

})();
