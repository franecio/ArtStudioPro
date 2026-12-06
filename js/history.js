
/* ArtStudio Pro - history manager */
(() => {
  'use strict';
  const ASP = window.ASP;

  class HistoryManager {
    constructor(project, limit=30){
      this.project = project;
      this.limit = limit;
      this.undoStack = [];
      this.redoStack = [];
      this.pending = null;
      this.maxBytes = 120 * 1024 * 1024; // soft guard
    }
    setProject(project){ this.project = project; this.undoStack=[]; this.redoStack=[]; this.pending=null; }
    snapshot(label='Ação'){
      if (!this.project) return null;
      const snap = {
        label,
        time: ASP.now(),
        activeLayerId: this.project.activeLayerId,
        width: this.project.width,
        height: this.project.height,
        layers: this.project.layers.map(l => ({
          id:l.id, name:l.name, visible:l.visible, locked:l.locked, opacity:l.opacity, blend:l.blend,
          data:l.canvas.toDataURL('image/png')
        }))
      };
      return snap;
    }
    begin(label){
      this.pending = this.snapshot(label);
    }
    commit(){
      if (!this.pending) return;
      this.undoStack.push(this.pending);
      if (this.undoStack.length > this.limit) this.undoStack.shift();
      this.trimBySize();
      this.pending = null;
      this.redoStack = [];
    }
    cancel(){ this.pending = null; }
    trimBySize(){
      let bytes = 0;
      for (let i=this.undoStack.length-1; i>=0; i--){
        bytes += this.undoStack[i].layers.reduce((a,l)=>a + (l.data.length||0), 0);
        if (bytes > this.maxBytes){
          this.undoStack.splice(0, i+1);
          break;
        }
      }
    }
    async restore(snap){
      if (!snap || !this.project) return;
      const byId = new Map(this.project.layers.map(l=>[l.id,l]));
      const newLayers = [];
      for (const sl of snap.layers){
        let layer = byId.get(sl.id);
        const img = await ASP.loadImage(sl.data);
        if (!layer){
          layer = ASP.createEmptyLayer(sl.name, snap.width, snap.height);
          layer.id = sl.id;
        }
        if (layer.canvas.width !== snap.width || layer.canvas.height !== snap.height){
          layer.canvas.width = snap.width; layer.canvas.height = snap.height;
        }
        layer.name = sl.name; layer.visible = sl.visible; layer.locked = sl.locked;
        layer.opacity = sl.opacity; layer.blend = sl.blend;
        const ctx = layer.canvas.getContext('2d');
        ctx.setTransform(1,0,0,1,0,0);
        ctx.clearRect(0,0,layer.canvas.width, layer.canvas.height);
        ctx.drawImage(img,0,0);
        layer.thumb = null;
        newLayers.push(layer);
      }
      this.project.layers = newLayers;
      this.project.activeLayerId = snap.activeLayerId && newLayers.find(l=>l.id===snap.activeLayerId) ? snap.activeLayerId : (newLayers[newLayers.length-1]?.id || null);
      this.project.width = snap.width; this.project.height = snap.height;
    }
    async undo(){
      if (!this.undoStack.length) return false;
      const current = this.snapshot('redo');
      const snap = this.undoStack.pop();
      this.redoStack.push(current);
      await this.restore(snap);
      return true;
    }
    async redo(){
      if (!this.redoStack.length) return false;
      const current = this.snapshot('undo');
      const snap = this.redoStack.pop();
      this.undoStack.push(current);
      await this.restore(snap);
      return true;
    }
  }

  ASP.HistoryManager = HistoryManager;
})();


// Compat global
(function(){
  let inst = null;
  ASP.history = {
    bind(project){ inst = new ASP.HistoryManager(project, 40); ASP._history = inst; },
    push(label){ return inst?.push(label); },
    undo(){ return inst?.undo().then(ok=>{ if(ok){ ASP.drawing?.render(); ASP.UI?.renderLayers?.(); ASP.UI?.syncLayerControls?.(); ASP.UI?.updateUndoRedo?.(); }}); },
    redo(){ return inst?.redo().then(ok=>{ if(ok){ ASP.drawing?.render(); ASP.UI?.renderLayers?.(); ASP.UI?.syncLayerControls?.(); ASP.UI?.updateUndoRedo?.(); }}); },
    canUndo(){ return !!inst && inst.undoStack.length>0; },
    canRedo(){ return !!inst && inst.redoStack.length>0; },
    clear(){ inst?.clear(); }
  };
})();
