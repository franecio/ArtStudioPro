
/* ArtStudio Pro - layer manager */
(() => {
  'use strict';
  const ASP = window.ASP;
  const U = ASP.util;

  ASP.layers = {
    getActive(project){ return project?.layers.find(l=>l.id===project.activeLayerId) || project?.layers[project.layers.length-1] || null; },
    setActive(project, id){ if (project.layers.some(l=>l.id===id)) project.activeLayerId = id; },
    addLayer(project, opts={}){ return this.add(project, (opts&&opts.name)||opts); },
  add(project, name){
      const layer = ASP.createEmptyLayer(name || `Camada ${project.layers.length+1}`, project.width, project.height);
      const idx = project.layers.findIndex(l=>l.id===project.activeLayerId);
      project.layers.splice(idx+1, 0, layer);
      project.activeLayerId = layer.id;
      return layer;
    },
    duplicate(project, id){
      const i = project.layers.findIndex(l=>l.id===id);
      if (i < 0) return null;
      const src = project.layers[i];
      const copy = ASP.createEmptyLayer(src.name + ' cópia', project.width, project.height);
      copy.visible = src.visible; copy.locked = src.locked; copy.opacity = src.opacity; copy.blend = src.blend;
      copy.ctx.drawImage(src.canvas,0,0);
      project.layers.splice(i+1,0,copy);
      project.activeLayerId = copy.id;
      return copy;
    },
    delete(project, id){
      if (project.layers.length <= 1) return false;
      const i = project.layers.findIndex(l=>l.id===id);
      if (i < 0) return false;
      project.layers.splice(i,1);
      if (project.activeLayerId === id) project.activeLayerId = project.layers[Math.max(0,i-1)].id;
      return true;
    },
    reorder(project, fromIdx, toIdx){ if(fromIdx<0||toIdx<0||fromIdx>=project.layers.length||toIdx>=project.layers.length) return false; const [it]=project.layers.splice(fromIdx,1); project.layers.splice(toIdx,0,it); return true; },
  move(project, id, dir){
      const i = project.layers.findIndex(l=>l.id===id);
      const j = i + dir;
      if (i<0 || j<0 || j>=project.layers.length) return false;
      const [it] = project.layers.splice(i,1);
      project.layers.splice(j,0,it);
      return true;
    },
    mergeDown(project, id){
      const i = project.layers.findIndex(l=>l.id===id);
      if (i <= 0) return false;
      const top = project.layers[i];
      const bottom = project.layers[i-1];
      if (bottom.locked) return false;
      const tmp = document.createElement('canvas'); tmp.width=project.width; tmp.height=project.height;
      const tctx = tmp.getContext('2d');
      // draw bottom then top with top blend/opacity simplified to normal composite into bottom
      tctx.clearRect(0,0,tmp.width,tmp.height);
      tctx.globalAlpha = (bottom.opacity ?? 100)/100;
      tctx.drawImage(bottom.canvas,0,0);
      tctx.globalAlpha = (top.opacity ?? 100)/100;
      tctx.globalCompositeOperation = ASP.blendToComposite(top.blend);
      tctx.drawImage(top.canvas,0,0);
      tctx.globalCompositeOperation = 'source-over';
      tctx.globalAlpha = 1;
      bottom.ctx.setTransform(1,0,0,1,0,0);
      bottom.ctx.clearRect(0,0,project.width,project.height);
      bottom.ctx.drawImage(tmp,0,0);
      bottom.opacity = 100;
      bottom.blend = 'normal';
      project.layers.splice(i,1);
      project.activeLayerId = bottom.id;
      return true;
    },
    flatten(project){
      const out = ASP.createEmptyLayer('Imagem achatada', project.width, project.height);
      const ctx = out.ctx;
      for (const l of project.layers){
        if (!l.visible) continue;
        ctx.save();
        ctx.globalAlpha = (l.opacity ?? 100)/100;
        ctx.globalCompositeOperation = ASP.blendToComposite(l.blend);
        ctx.drawImage(l.canvas,0,0);
        ctx.restore();
      }
      project.layers = [out];
      project.activeLayerId = out.id;
      return out;
    },
    rename(project, id, name){
      const l = project.layers.find(x=>x.id===id); if(!l) return false; l.name = name || l.name; return true;
    },
    toggleVisible(project,id){ const l=project.layers.find(x=>x.id===id); if(!l) return; l.visible=!l.visible; },
  toggleVisibility(project,id){ return this.toggleVisible(project,id); },
    toggleLock(project,id){ const l=project.layers.find(x=>x.id===id); if(!l) return; l.locked=!l.locked; },
    setOpacity(project,id,val){ const l=project.layers.find(x=>x.id===id); if(!l) return; l.opacity=U.clamp(+val||0,0,100); },
    setBlend(project,id,blend){ const l=project.layers.find(x=>x.id===id); if(!l) return; l.blend=blend||'normal'; },
    clearActive(project){
      const l = this.getActive(project); if(!l || l.locked) return false;
      l.ctx.setTransform(1,0,0,1,0,0);
      l.ctx.clearRect(0,0,project.width, project.height);
      return true;
    },
    fillActive(project, color){
      const l = this.getActive(project); if(!l || l.locked) return false;
      l.ctx.setTransform(1,0,0,1,0,0);
      l.ctx.globalCompositeOperation = 'source-over';
      l.ctx.fillStyle = color;
      l.ctx.fillRect(0,0,project.width,project.height);
      return true;
    }
  };
})();


// Compat API for UI
(function(){
  const L = ASP.layers;
  L._p = ()=>ASP.state.project;
  L.list = function(){ const p=this._p(); return p? [...p.layers].reverse() : []; };
  L.activeId = function(){ return this._p()?.activeLayerId; };
  L.get = function(id){ const p=this._p(); return p?.layers.find(x=>x.id===id)||null; };
  L.addLayer = function(name){ const p=this._p(); const l=this.add(p,name||('Camada '+(p.layers.length+1))); p.activeLayerId=l.id; ASP.history?.push?.('Camada adicionada'); ASP.UI?.renderLayers?.(); ASP.UI?.syncLayerControls?.(); ASP.drawing?.render(); return l; };
  L.deleteActive = function(){ const p=this._p(); this.remove(p,p.activeLayerId); ASP.history?.push?.('Camada removida'); ASP.UI?.renderLayers?.(); ASP.drawing?.render(); };
  L.duplicateActive = function(){ const p=this._p(); this.duplicate(p,p.activeLayerId); ASP.history?.push?.('Camada duplicada'); ASP.UI?.renderLayers?.(); ASP.drawing?.render(); };
  L.mergeDown = function(){ const p=this._p(); this.mergeDown(p,p.activeLayerId); ASP.history?.push?.('Camadas mescladas'); ASP.UI?.renderLayers?.(); ASP.drawing?.render(); };
  L.toggleVisible = function(id){ const p=this._p(); const l=p.layers.find(x=>x.id===id); if(l){l.visible=!l.visible;} ASP.UI?.renderLayers?.(); ASP.drawing?.render(); };
  L.toggleLock = function(id){ const p=this._p(); const l=p.layers.find(x=>x.id===id); if(l){l.locked=!l.locked;} ASP.UI?.renderLayers?.(); };
  L.setOpacity = function(id,v){ const p=this._p(); const l=p.layers.find(x=>x.id===id); if(l){l.opacity=Math.max(0,Math.min(1,v));} ASP.drawing?.render(); };
  L.setBlend = function(id,v){ const p=this._p(); const l=p.layers.find(x=>x.id===id); if(l){l.blend=v;} ASP.drawing?.render(); };
  L.move = function(id,dir){ const p=this._p(); this.move(p,id,dir); ASP.UI?.renderLayers?.(); ASP.drawing?.render(); };
  L.rename = function(id,name){ const p=this._p(); const l=p.layers.find(x=>x.id===id); if(l) l.name=name; ASP.UI?.renderLayers?.(); };
  L.clearActive = function(){ const p=this._p(); this.clear(p,p.activeLayerId); ASP.history?.push?.('Camada limpa'); ASP.drawing?.render(); };
  L.fillActive = function(color){ const p=this._p(); this.fill(p,p.activeLayerId,color||ASP.state.color||'#ffffff'); ASP.history?.push?.('Preenchimento'); ASP.drawing?.render(); };
})();
