/* ArtStudio Pro - drawing/canvas engine */
(() => {
  'use strict';
  const ASP = window.ASP;
  const U = ASP.util;

  class DrawingEngine {
    constructor(canvas, overlay){
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.overlay = overlay;
      this.octx = overlay ? overlay.getContext('2d') : null;
      this.project = null;
      this.tool = 'brush';
      this.color = '#f2f2f2';
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.rotation = 0;
      this.drawing = false;
      this.panning = false;
      this.spaceDown = false;
      this.points = [];
      this.lastPt = null;
      this.selection = null;
      this.movingSelection = null;
      this.moveSel = null;
      this.shapeStart = null;
      this.stabilizer = { amount: 18 };
      this.symmetry = { enabled:false, axis:'vertical' };
      this.brushEngine = new ASP.BrushEngine();
      this.onChange = null;
      this.onViewChange = null;
      this._raf = null;
      this._needsRender = true;
      this.cursor = {x:0,y:0, inside:false, pressure:0};
      this.pixelGrid = false;
      this.viewport = { dpr: window.devicePixelRatio||1, w:0, h:0 };
    }
    init(){ this.bindEvents(); this.resizeCanvasToDisplay(); this.render(); this.renderOverlay(); this.loop(); }
    bindEvents(){
      const target = this.overlay || this.canvas;
      if(!target) return;
      target.addEventListener('pointerdown', (e)=>this.beginPointer(e));
      window.addEventListener('pointermove', (e)=>this.movePointer(e));
      window.addEventListener('pointerup', (e)=>this.endPointer(e));
      target.addEventListener('pointerleave', ()=>{ this.cursor.inside=false; this.renderOverlay(); });
      target.addEventListener('wheel', (e)=>{ e.preventDefault(); const factor = Math.sign(e.deltaY)>0?0.9:1.1; this.zoomAt({x:e.clientX,y:e.clientY}, factor); }, {passive:false});
      window.addEventListener('keydown', (e)=>{ if(e.code==='Space') this.spaceDown=true; });
      window.addEventListener('keyup', (e)=>{ if(e.code==='Space') this.spaceDown=false; });
      window.addEventListener('resize', ()=>{ this.resizeCanvasToDisplay(); this.render(); this.renderOverlay(); });
      this.loop();
    }
    loop(){ if(this._looping) return; this._looping=true; const tick=()=>{ if(this._needsRender){ this._needsRender=false; /* render called directly */ } requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
    updateCursor(){ this.renderOverlay(); }
    commitStrokeState(){}
    setTool(t){ this.tool=t; this.updateCursor(); }
    setColor(c){ this.color=c; }
    setBrush(id){ this.brushEngine.setActive(id); }
    getBrush(){ return this.brushEngine.getActive(); }
    setStabilizer(n){ this.stabilizer.amount = U.clamp(Number(n)||0,0,100); this.brushEngine.state.stabilization = this.stabilizer.amount; }
    setSymmetry(enabled, axis){ this.symmetry.enabled=!!enabled; if(axis) this.symmetry.axis=axis; this.renderOverlay(); }
    zoomAt(clientPt, factor){
      const rect = (this.overlay||this.canvas).getBoundingClientRect();
      const sx = clientPt.x - rect.left - rect.width/2;
      const sy = clientPt.y - rect.top - rect.height/2;
      const old = this.zoom;
      this.zoom = U.clamp(this.zoom * factor, 0.05, 32);
      const k = this.zoom/old - 1;
      this.panX -= sx * k;
      this.panY -= sy * k;
      this.render(); this.renderOverlay();
      this.onViewChange && this.onViewChange();
    }
    clearActiveLayer(){ const l = this.project?.layers.find(x=>x.id===this.project.activeLayerId); if(!l||l.locked) return false; l.ctx.setTransform(1,0,0,1,0,0); l.ctx.clearRect(0,0,this.project.width,this.project.height); this.render(); this._afterStroke(); return true; }
    fillActiveLayer(color){ const l=this.project?.layers.find(x=>x.id===this.project.activeLayerId); if(!l||l.locked) return false; l.ctx.save(); l.ctx.globalCompositeOperation='source-over'; l.ctx.fillStyle=color||this.color; l.ctx.fillRect(0,0,this.project.width,this.project.height); l.ctx.restore(); this.render(); this._afterStroke(); return true; }
    setProject(project){
      this.project = project;
      ASP.state = ASP.state || {};
      ASP.state.project = project;
      ASP.drawing = this;
      this.zoom = 1; this.panX=0; this.panY=0; this.rotation=0;
      this.fitToView();
      this.render();
      this.renderOverlay();
    }

    fitToView(){
      if (!this.project) return;
      const wrap = this.canvas.parentElement;
      const rect = wrap.getBoundingClientRect();
      const pad = 40;
      const vw = Math.max(100, rect.width - pad);
      const vh = Math.max(100, rect.height - pad);
      this.zoom = Math.min(vw/this.project.width, vh/this.project.height, 2);
      this.panX = 0; this.panY = 0;
    }

    resizeCanvasToDisplay(){
      const wrap = this.canvas.parentElement;
      const dpr = window.devicePixelRatio || 1;
      const rect = wrap.getBoundingClientRect();
      const w = Math.max(100, Math.floor(rect.width * dpr));
      const h = Math.max(100, Math.floor(rect.height * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h){
        this.canvas.width = w; this.canvas.height = h;
        this.overlay.width = w; this.overlay.height = h;
      }
      this.ctx.setTransform(dpr,0,0,dpr,0,0);
      this.octx.setTransform(dpr,0,0,dpr,0,0);
      this._displayW = rect.width; this._displayH = rect.height;
    }

    screenToWorld(clientX, clientY){
      const rect = this.canvas.getBoundingClientRect();
      const cx = (clientX - rect.left) - rect.width/2 - this.panX;
      const cy = (clientY - rect.top) - rect.height/2 - this.panY;
      const rad = -this.rotation * Math.PI/180;
      const rx = cx * Math.cos(rad) - cy * Math.sin(rad);
      const ry = cx * Math.sin(rad) + cy * Math.cos(rad);
      const x = rx / this.zoom + (this.project?.width||0)/2;
      const y = ry / this.zoom + (this.project?.height||0)/2;
      return {x,y};
    }

    worldToScreen(x,y){
      const rect = this.canvas.getBoundingClientRect();
      let rx = (x - (this.project?.width||0)/2) * this.zoom;
      let ry = (y - (this.project?.height||0)/2) * this.zoom;
      const rad = this.rotation * Math.PI/180;
      const cx = rx * Math.cos(rad) - ry * Math.sin(rad);
      const cy = rx * Math.sin(rad) + ry * Math.cos(rad);
      return { x: rect.width/2 + this.panX + cx, y: rect.height/2 + this.panY + cy };
    }

    beginPointer(ev){
      if (!this.project) return;
      ev.preventDefault();
      this.canvas.setPointerCapture?.(ev.pointerId);
      const pt = this._eventPoint(ev);
      if (this.spaceDown || ev.button === 1 || this.tool === 'hand'){
        this.panning = true; this.lastPointer = {x:ev.clientX,y:ev.clientY}; return;
      }
      if (this.tool === 'eyedropper'){ this.pickColor(pt.x, pt.y); return; }
      if (this.tool === 'fill'){ this.fillAt(pt.x, pt.y); return; }
      if (['rectsel','ellipsesel','lasso'].includes(this.tool)){
        this._startSelection(pt); return;
      }
      if (this.tool === 'move'){
        this.moveSel = {start:pt, origin: this._selectionOrigin()}; this.drawing=true; return;
      }
      if (['rect','ellipse','line'].includes(this.tool)){
        this.shapeStart = pt; this.drawing = true; this.points=[pt]; this.renderOverlay(); return;
      }
      const layer = ASP.layers.getActive(this.project);
      if (!layer || layer.locked) return;
      this.drawing = true;
      this.points = [pt];
      this._smoothed = {x:pt.x,y:pt.y,p:pt.p};
    }

    movePointer(ev){
      if (!this.project) return;
      const pt = this._eventPoint(ev);
      this._hover = pt;
      if (this.panning && this.lastPointer){
        this.panX += ev.clientX - this.lastPointer.x;
        this.panY += ev.clientY - this.lastPointer.y;
        this.lastPointer = {x:ev.clientX,y:ev.clientY};
        this.render(); this.renderOverlay(); return;
      }
      if (!this.drawing) { this.renderOverlay(); return; }
      if (['rect','ellipse','line'].includes(this.tool)){
        this.points[1]=pt; this.renderOverlay(); return;
      }
      if (this.tool === 'move' && this.moveSel){
        this._applyMove(pt); return;
      }
      if (['rectsel','ellipsesel','lasso'].includes(this.tool)){
        this._updateSelection(pt); return;
      }
      // smoothing / stabilization
      const amount = U.clamp(this.stabilizer.amount / 30, 0, 1);
      const s = this._smoothed || pt;
      const nx = s.x + (pt.x - s.x) * (1 - amount*0.85);
      const ny = s.y + (pt.y - s.y) * (1 - amount*0.85);
      const np = s.p + (pt.p - s.p) * (1 - amount*0.5);
      const sm = {x:nx,y:ny,p:np};
      this._smoothed = sm;
      this.points.push(sm);
      this._drawLiveSegment();
      this.renderOverlay();
    }

    endPointer(ev){
      if (this.panning){ this.panning=false; this.lastPointer=null; return; }
      if (!this.drawing || !this.project) return;
      const pt = this._eventPoint(ev);
      if (['rect','ellipse','line'].includes(this.tool)){
        this.points[1]=pt; this._commitShape(); this.drawing=false; this.shapeStart=null; this.points=[]; this.render(); this.renderOverlay(); (this._afterStroke && this._afterStroke()); return;
      }
      if (this.tool === 'move'){ this.drawing=false; this.moveSel=null; this._afterStroke(false); return; }
      if (['rectsel','ellipsesel','lasso'].includes(this.tool)){
        this._finishSelection(pt); this.drawing=false; this.renderOverlay(); return;
      }
      // final draw
      this._drawLiveSegment(true);
      this.drawing=false; this.points=[]; this._smoothed=null;
      this.render(); this.renderOverlay(); (this._afterStroke && this._afterStroke());
    }

    _eventPoint(ev){
      const rect = this.overlay.getBoundingClientRect();
      const sx = this.canvas.width / rect.width;
      const sy = this.canvas.height / rect.height;
      const x = (ev.clientX - rect.left) * sx;
      const y = (ev.clientY - rect.top) * sy;
      const p = (ev.pressure !== undefined ? ev.pressure : 0.5);
      return this.screenToWorld(x,y,p);
    }

    _drawLiveSegment(final=false){
      const layer = ASP.layers.getActive(this.project);
      if (!layer || layer.locked) return;
      const brush = this.brushEngine.getActive();
      const isEraser = this.tool === 'eraser' || brush.kind === 'eraser';
      const pts = this.points.slice(-4);
      if (pts.length < 1) return;
      this._applySymmetryDraw(layer, pts, brush, this.color, isEraser);
      this.render();
    }

    _applySymmetryDraw(layer, pts, brush, color, erase){
      const drawPts = (arr)=> this.brushEngine.stroke(layer.ctx, arr, brush, color, 1, erase);
      drawPts(pts);
      if (!this.symmetry.enabled) return;
      if (this.symmetry.axis === 'vertical' || this.symmetry.axis === 'both'){
        const mx = this.project.width;
        drawPts(pts.map(p=>({x:mx-p.x, y:p.y, p:p.p})));
      }
      if (this.symmetry.axis === 'horizontal' || this.symmetry.axis === 'both'){
        const my = this.project.height;
        drawPts(pts.map(p=>({x:p.x, y:my-p.y, p:p.p})));
      }
      if (this.symmetry.axis === 'both'){
        drawPts(pts.map(p=>({x:this.project.width-p.x, y:this.project.height-p.y, p:p.p})));
      }
    }

        _afterStroke(shouldPush=true){
      if (shouldPush && this.project){
        this.project.updatedAt = Date.now();
        if (ASP.history && ASP.history.push) ASP.history.push('stroke');
        if (ASP.UI && ASP.UI.markDirty) ASP.UI.markDirty();
        if (ASP.UI && ASP.UI.updateStatus) ASP.UI.updateStatus();
      }
    }

    pickColor(x,y){
      // composite sample
      const tmp = document.createElement('canvas'); tmp.width=this.project.width; tmp.height=this.project.height;
      const t = tmp.getContext('2d');
      this._compositeTo(t);
      const ix = Math.floor(U.clamp(x,0,this.project.width-1));
      const iy = Math.floor(U.clamp(y,0,this.project.height-1));
      const d = t.getImageData(ix,iy,1,1).data;
      const hex = '#' + [d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('');
      this.color = hex;
      if (this.onChange) this.onChange({picked:hex});
      return hex;
    }

    fillAt(x,y){
      const layer = ASP.layers.getActive(this.project);
      if (!layer || layer.locked) return;
      const ix = Math.floor(x), iy=Math.floor(y);
      if (ix<0||iy<0||ix>=this.project.width||iy>=this.project.height) return;
      const img = layer.ctx.getImageData(0,0,this.project.width,this.project.height);
      const d = img.data;
      const w = this.project.width, h = this.project.height;
      const targetOff = (iy*w+ix)*4;
      const tr=d[targetOff], tg=d[targetOff+1], tb=d[targetOff+2], ta=d[targetOff+3];
      const fill = U.hexToRgbaObj(this.color, 1);
      if (tr===fill.r && tg===fill.g && tb===fill.b && ta===Math.round(fill.a*255)) return;
      const tol = 18;
      const match = (off)=> Math.abs(d[off]-tr)<=tol && Math.abs(d[off+1]-tg)<=tol && Math.abs(d[off+2]-tb)<=tol && Math.abs(d[off+3]-ta)<=tol;
      const stack=[ix,iy];
      const seen = new Uint8Array(w*h);
      while(stack.length){
        const y0 = stack.pop(); const x0 = stack.pop();
        if (x0<0||y0<0||x0>=w||y0>=h) continue;
        const idx = y0*w+x0;
        if (seen[idx]) continue;
        const off = idx*4;
        if (!match(off)) continue;
        seen[idx]=1;
        d[off]=fill.r; d[off+1]=fill.g; d[off+2]=fill.b; d[off+3]=Math.round((fill.a)*255);
        stack.push(x0+1,y0, x0-1,y0, x0,y0+1, x0,y0-1);
      }
      layer.ctx.putImageData(img,0,0);
      this.render(); (this._afterStroke && this._afterStroke());
    }

    _startSelection(pt){
      this.drawing=true;
      if (this.tool === 'lasso') { this.selection = {type:'lasso', points:[pt]}; }
      else { this.selection = {type:this.tool==='ellipsesel'?'ellipse':'rect', x:pt.x,y:pt.y,w:0,h:0}; }
      this.renderOverlay();
    }
    _updateSelection(pt){
      if (!this.selection) return;
      if (this.selection.type==='lasso'){ this.selection.points.push(pt); }
      else { this.selection.w = pt.x - this.selection.x; this.selection.h = pt.y - this.selection.y; }
      this.renderOverlay();
    }
    _finishSelection(pt){ this._updateSelection(pt); }
    _selectionOrigin(){
      if (!this.selection || this.selection.type==='lasso') return null;
      return {x:this.selection.x,y:this.selection.y,w:this.selection.w,h:this.selection.h};
    }
    _applyMove(pt){
      // simple layer move by translating pixels (destructive but functional)
      const layer = ASP.layers.getActive(this.project); if(!layer||layer.locked) return;
      const dx = pt.x - this.moveSel.start.x;
      const dy = pt.y - this.moveSel.start.y;
      if (!this.moveSel.snapshot){ this.moveSel.snapshot = layer.ctx.getImageData(0,0,this.project.width,this.project.height); }
      layer.ctx.setTransform(1,0,0,1,0,0);
      layer.ctx.clearRect(0,0,this.project.width,this.project.height);
      layer.ctx.putImageData(this.moveSel.snapshot, Math.round(dx), Math.round(dy));
      this.render();
    }

    _commitShape(){
      const layer = ASP.layers.getActive(this.project); if(!layer||layer.locked) return;
      const a=this.points[0], b=this.points[1]||a;
      const ctx = layer.ctx;
      ctx.save();
      const _c = (ASP.color && ASP.color.value) || this.color; ctx.strokeStyle = _c; ctx.fillStyle = _c;
      ctx.lineWidth = Math.max(1, this.brushEngine.getActive().size * 0.35);
      ctx.lineCap='round'; ctx.lineJoin='round';
      if (this.tool==='line'){
        ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
      } else if (this.tool==='rect'){
        ctx.strokeRect(Math.min(a.x,b.x), Math.min(a.y,b.y), Math.abs(b.x-a.x), Math.abs(b.y-a.y));
      } else if (this.tool==='ellipse'){
        const cx=(a.x+b.x)/2, cy=(a.y+b.y)/2, rx=Math.abs(b.x-a.x)/2, ry=Math.abs(b.y-a.y)/2;
        ctx.beginPath(); ctx.ellipse(cx,cy,Math.max(0.1,rx),Math.max(0.1,ry),0,0,Math.PI*2); ctx.stroke();
      }
      ctx.restore();
    }

    _compositeTo(ctx){
      const p = this.project; if(!p) return;
      ctx.save();
      ctx.clearRect(0,0,p.width,p.height);
      // background checker for transparency not baked, but keep white base for export preview consistency? no.
      for (const layer of p.layers){
        if (!layer.visible) continue;
        ctx.globalAlpha = (layer.opacity ?? 100)/100;
        ctx.globalCompositeOperation = ASP.blendToComposite(layer.blend);
        ctx.drawImage(layer.canvas, 0,0);
      }
      ctx.restore();
    }

    render(){
      if (!this.project) return;
      this.resizeCanvasToDisplay();
      const ctx = this.ctx;
      const w = this._displayW, h = this._displayH;
      ctx.save();
      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
      ctx.restore();

      ctx.save();
      ctx.translate(w/2 + this.panX, h/2 + this.panY);
      ctx.rotate(this.rotation * Math.PI/180);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.project.width/2, -this.project.height/2);

      // shadow/border
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0,0,this.project.width,this.project.height);
      ctx.restore();

      // checkerboard transparency
      this._drawChecker(ctx, this.project.width, this.project.height);

      // layers
      for (const layer of this.project.layers){
        if (!layer.visible) continue;
        ctx.save();
        ctx.globalAlpha = (layer.opacity ?? 100)/100;
        ctx.globalCompositeOperation = ASP.blendToComposite(layer.blend);
        ctx.drawImage(layer.canvas,0,0);
        ctx.restore();
      }

      // border
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.15)';
      ctx.lineWidth = 1 / this.zoom;
      ctx.strokeRect(0,0,this.project.width,this.project.height);
      ctx.restore();

      if (this.showGrid) this._drawGrid(ctx);
      if (this.symmetry.enabled) this._drawSymmetry(ctx);
      ctx.restore();
    }

    renderOverlay(){
      this.resizeCanvasToDisplay();
      const octx = this.octx;
      const w = this._displayW, h = this._displayH;
      octx.save();
      octx.setTransform(1,0,0,1,0,0);
      octx.clearRect(0,0,this.overlay.width,this.overlay.height);
      octx.restore();
      if (!this.project) return;
      octx.save();
      octx.translate(w/2 + this.panX, h/2 + this.panY);
      octx.rotate(this.rotation * Math.PI/180);
      octx.scale(this.zoom, this.zoom);
      octx.translate(-this.project.width/2, -this.project.height/2);

      // selection
      if (this.selection){
        octx.save();
        octx.strokeStyle = '#4f8cff'; octx.lineWidth = 1/this.zoom; octx.setLineDash([6/this.zoom,4/this.zoom]);
        if (this.selection.type==='rect'){
          octx.strokeRect(this.selection.x,this.selection.y,this.selection.w,this.selection.h);
        } else if (this.selection.type==='ellipse'){
          const s=this.selection; const cx=s.x+s.w/2, cy=s.y+s.h/2;
          octx.beginPath(); octx.ellipse(cx,cy,Math.abs(s.w/2),Math.abs(s.h/2),0,0,Math.PI*2); octx.stroke();
        } else if (this.selection.type==='lasso'){
          const pts=this.selection.points||[]; if(pts.length>1){ octx.beginPath(); octx.moveTo(pts[0].x,pts[0].y); for(const p of pts.slice(1)) octx.lineTo(p.x,p.y); octx.stroke(); }
        }
        octx.restore();
      }
      // shape preview
      if (this.drawing && ['rect','ellipse','line'].includes(this.tool) && this.points[0] && this.points[1]){
        const a=this.points[0], b=this.points[1];
        octx.save(); octx.strokeStyle=(ASP.color&&ASP.color.value)||this.color; octx.lineWidth=Math.max(1,this.brushEngine.getActive().size*0.35)/1; octx.globalAlpha=.9;
        if (this.tool==='line'){ octx.beginPath(); octx.moveTo(a.x,a.y); octx.lineTo(b.x,b.y); octx.stroke(); }
        else if (this.tool==='rect'){ octx.strokeRect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(b.x-a.x),Math.abs(b.y-a.y)); }
        else if (this.tool==='ellipse'){ const cx=(a.x+b.x)/2, cy=(a.y+b.y)/2; octx.beginPath(); octx.ellipse(cx,cy,Math.abs(b.x-a.x)/2,Math.abs(b.y-a.y)/2,0,0,Math.PI*2); octx.stroke(); }
        octx.restore();
      }
      // cursor
      if (this._hover && ['brush','eraser','smudge','blur'].includes(this.tool)){
        const b=this.brushEngine.getActive();
        octx.save(); octx.strokeStyle='rgba(255,255,255,.8)'; octx.lineWidth=1/this.zoom;
        octx.beginPath(); octx.arc(this._hover.x,this._hover.y,Math.max(0.5,b.size/2),0,Math.PI*2); octx.stroke();
        octx.restore();
      }
      octx.restore();
    }

    _drawChecker(ctx,w,h){
      const s = 16;
      for(let y=0;y<h;y+=s){
        for(let x=0;x<w;x+=s){
          const odd = ((x/s + y/s) % 2) === 0;
          ctx.fillStyle = odd ? '#f0f0f0' : '#cccccc';
          ctx.fillRect(x,y,s,s);
        }
      }
    }
    _drawGrid(ctx){
      const p=this.project; const step = Math.max(16, Math.round(Math.min(p.width,p.height)/16));
      ctx.save();
      ctx.strokeStyle='rgba(79,140,255,0.25)'; ctx.lineWidth=1/this.zoom;
      for(let x=0;x<=p.width;x+=step){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,p.height); ctx.stroke(); }
      for(let y=0;y<=p.height;y+=step){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(p.width,y); ctx.stroke(); }
      ctx.restore();
    }
    _drawSymmetry(ctx){
      const p=this.project; ctx.save(); ctx.strokeStyle='rgba(111,215,168,.6)'; ctx.lineWidth=1/this.zoom; ctx.setLineDash([8/this.zoom,6/this.zoom]);
      if (this.symmetry.axis==='vertical'||this.symmetry.axis==='both'){ ctx.beginPath(); ctx.moveTo(p.width/2,0); ctx.lineTo(p.width/2,p.height); ctx.stroke(); }
      if (this.symmetry.axis==='horizontal'||this.symmetry.axis==='both'){ ctx.beginPath(); ctx.moveTo(0,p.height/2); ctx.lineTo(p.width,p.height/2); ctx.stroke(); }
      ctx.restore();
    }

    setZoom(z){ this.zoom = U.clamp(z, 0.05, 20); this.render(); this.renderOverlay(); }
    zoomIn(){ this.setZoom(this.zoom * 1.15); }
    zoomOut(){ this.setZoom(this.zoom / 1.15); }
    rotate(delta){ this.rotation = (this.rotation + delta) % 360; this.render(); this.renderOverlay(); }
    resetView(){ this.rotation=0; this.fitToView(); this.render(); this.renderOverlay(); }

    setTool(tool){ this.tool = tool; this.overlay.style.cursor = (tool==='hand'?'grab':(tool==='eyedropper'?'crosshair':'crosshair')); this.renderOverlay(); }
    clearActiveLayer(){ const l=this.project?.layers?.find(x=>x.id===this.project.activeLayerId); if(!l||l.locked) return; l.ctx.clearRect(0,0,this.project.width,this.project.height); this.render(); (this._afterStroke && this._afterStroke()); }
    floodFill(x,y,color){ this.fillAt(Math.floor(x),Math.floor(y),color); }


    exportMergedCanvas(scale=1){
      const p=this.project; const c=document.createElement('canvas'); c.width=Math.floor(p.width*scale); c.height=Math.floor(p.height*scale);
      const ctx=c.getContext('2d');
      ctx.save(); ctx.scale(scale,scale); this._compositeTo(ctx); ctx.restore();
      return c;
    }
  }


  const P = DrawingEngine.prototype;
  P.zoomToFit = function(){
    const p=this.project; if(!p||!this.viewport) return;
    const r=this.viewport.getBoundingClientRect(); const pad=80;
    const scale=Math.min((r.width-pad)/p.width,(r.height-pad)/p.height,1);
    this.setZoom(scale); this.panX=(r.width-p.width*this.zoom)/2; this.panY=(r.height-p.height*this.zoom)/2; this.render();
  };
  P.flip = function(axis='h'){
    const l=this.project?.layers?.find(x=>x.id===this.project.activeLayerId); if(!l||l.locked) return;
    const c=ASP.util.makeCanvas(l.canvas.width,l.canvas.height); const ctx=c.getContext('2d');
    ctx.save();
    if(axis==='h'){ ctx.translate(c.width,0); ctx.scale(-1,1); } else { ctx.translate(0,c.height); ctx.scale(1,-1); }
    ctx.drawImage(l.canvas,0,0); ctx.restore();
    l.ctx.clearRect(0,0,l.canvas.width,l.canvas.height); l.ctx.drawImage(c,0,0);
    this.render(); ASP.history?.push?.('Espelhar');
  };
  P.clearLayer = function(){ const l=this.project?.layers?.find(x=>x.id===this.project.activeLayerId); if(!l||l.locked) return; l.ctx.clearRect(0,0,l.canvas.width,l.canvas.height); this.render(); ASP.history?.push?.('Limpar camada'); };
  P.clear = function(){ this.clearLayer(); };
  P.compositeToCanvas = function(bg=true){ return ASP.layers?.compositeCanvas?.(this.project,{background:bg}) || this.compositeCanvas?.(true); };
  P.toDataURL = function(){ return this.compositeToCanvas(true).toDataURL('image/png'); };
  P.loadProject = function(project){ this.setProject(project); this.zoomToFit(); };

  ASP.DrawingEngine = DrawingEngine;
})();
