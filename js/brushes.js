/* ArtStudio Pro - brush engine */
(() => {
  'use strict';
  const ASP = window.ASP;
  const U = ASP.Utils;

  const DEFAULT_BRUSHES = [
    {id:'hb', name:'Lapis HB', category:'Desenho', kind:'pencil', size:4, opacity:0.9, flow:0.85, hardness:0.25, spacing:0.08, stabilization:8, texture:0.15, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'2b', name:'Lapis 2B', category:'Desenho', kind:'pencil', size:6, opacity:0.92, flow:0.9, hardness:0.2, spacing:0.08, stabilization:8, texture:0.2, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'4b', name:'Lapis 4B', category:'Desenho', kind:'pencil', size:10, opacity:0.95, flow:0.95, hardness:0.15, spacing:0.07, stabilization:8, texture:0.28, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'6b', name:'Lapis 6B', category:'Desenho', kind:'pencil', size:16, opacity:1, flow:1, hardness:0.1, spacing:0.06, stabilization:10, texture:0.35, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'pen-tech', name:'Caneta Tecnica', category:'Tinta', kind:'pen', size:3, opacity:1, flow:1, hardness:0.98, spacing:0.04, stabilization:4, texture:0, pressureSize:false, pressureOpacity:false, favorite:false},
    {id:'ink', name:'Nanquin', category:'Tinta', kind:'ink', size:8, opacity:1, flow:1, hardness:0.85, spacing:0.05, stabilization:10, texture:0.02, pressureSize:true, pressureOpacity:false, favorite:false},
    {id:'marker', name:'Marcador', category:'Pintura', kind:'marker', size:28, opacity:0.35, flow:0.55, hardness:0.9, spacing:0.06, stabilization:6, texture:0.02, pressureSize:false, pressureOpacity:false, favorite:false},
    {id:'airbrush', name:'Aerografo', category:'Pintura', kind:'airbrush', size:80, opacity:0.18, flow:0.2, hardness:0.02, spacing:0.04, stabilization:12, texture:0, pressureSize:true, pressureOpacity:true, favorite:true},
    {id:'water', name:'Aquarela', category:'Pintura', kind:'watercolor', size:48, opacity:0.35, flow:0.25, hardness:0.08, spacing:0.05, stabilization:14, texture:0.18, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'oil', name:'Oleo', category:'Pintura', kind:'oil', size:30, opacity:0.9, flow:0.85, hardness:0.7, spacing:0.08, stabilization:6, texture:0.22, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'chalk', name:'Giz', category:'Textura', kind:'chalk', size:26, opacity:0.75, flow:0.7, hardness:0.45, spacing:0.1, stabilization:6, texture:0.6, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'charcoal', name:'Carvao', category:'Textura', kind:'charcoal', size:24, opacity:0.85, flow:0.8, hardness:0.2, spacing:0.08, stabilization:6, texture:0.55, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'texture', name:'Textura', category:'Textura', kind:'texture', size:42, opacity:0.8, flow:0.75, hardness:0.55, spacing:0.12, stabilization:6, texture:0.9, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'hair', name:'Cabelo', category:'Personagem', kind:'hair', size:10, opacity:0.85, flow:0.85, hardness:0.35, spacing:0.06, stabilization:18, texture:0.15, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'smudge', name:'Misturador', category:'Ferramentas', kind:'smudge', size:28, opacity:0.6, flow:0.6, hardness:0.2, spacing:0.06, stabilization:10, texture:0.05, pressureSize:true, pressureOpacity:false, favorite:false},
    {id:'eraser-soft', name:'Borracha Macia', category:'Ferramentas', kind:'eraser', size:30, opacity:1, flow:1, hardness:0.08, spacing:0.05, stabilization:4, texture:0, pressureSize:true, pressureOpacity:true, favorite:false},
    {id:'eraser-hard', name:'Borracha Dura', category:'Ferramentas', kind:'eraser', size:20, opacity:1, flow:1, hardness:0.98, spacing:0.04, stabilization:2, texture:0, pressureSize:false, pressureOpacity:false, favorite:false}
  ];

  function makeTexture(kind){
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(64,64);
    const d = img.data;
    for (let i=0;i<d.length;i+=4){
      const n = Math.random()*255;
      let a = 0;
      if (kind==='watercolor') a = n > 210 ? (n-210)*4 : (n<40? 40:0);
      else if (kind==='oil') a = n > 170 ? (n-120) : 20;
      else if (kind==='chalk' || kind==='charcoal') a = n > 140 ? (n-100) : (Math.random()*40);
      else if (kind==='hair') a = (i/4 % 64) % 3 === 0 ? 180 : 20;
      else a = n > 160 ? n-80 : 25;
      d[i]=255; d[i+1]=255; d[i+2]=255; d[i+3]=Math.max(0,Math.min(255,a));
    }
    ctx.putImageData(img,0,0);
    return c;
  }

  class BrushEngine {
    constructor(state){
      this.state = state;
      this.brushes = DEFAULT_BRUSHES.map(b=>({ ...b }));
      this.activeId = this.brushes[0].id;
      this.textures = {};
      this._strokeCarry = 0;
    }
    list(){ return this.brushes; }
    get(id){ return this.brushes.find(b=>b.id===id) || null; }
    getActive(){ return this.get(this.activeId) || this.brushes[0]; }
    setActive(id){ if(this.get(id)) this.activeId = id; return this.getActive(); }
    categories(){
      const cats = ['Favoritos'];
      for(const b of this.brushes){ if(!cats.includes(b.category)) cats.push(b.category); }
      return cats;
    }
    createCustom(base){
      const src = base || this.getActive();
      const b = { ...src, id: U.uid('brush'), name: (src.name||'Pincel') + ' copia', favorite:false };
      this.brushes.push(b);
      this.activeId = b.id;
      return b;
    }
    updateActive(patch){
      const b = this.getActive();
      if(!b) return null;
      Object.assign(b, patch);
      return b;
    }
    getTexture(brush){
      const k = brush.kind || 'generic';
      if(!this.textures[k]) this.textures[k] = makeTexture(k);
      return this.textures[k];
    }
    getBrush(brushId){ return this.get(brushId) || this.getActive(); }

    dab(ctx, x, y, brush, color, pressure=1, erase=false){
      const p = U.clamp(pressure ?? 1, 0.01, 1);
      const size = Math.max(0.5, brush.size * (brush.pressureSize ? (0.25 + p*0.95) : 1));
      const flow = U.clamp(brush.flow ?? 1, 0.01, 1);
      const baseAlpha = U.clamp((brush.opacity ?? 1) * flow * (brush.pressureOpacity ? (0.15 + p*0.95) : 1), 0.01, 1);
      ctx.save();
      ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
      const alpha = erase ? baseAlpha : baseAlpha;
      const rgba = U.hexToRgba(color, alpha);
      if (brush.kind === 'airbrush' || (brush.hardness ?? 0.5) < 0.2){
        const g = ctx.createRadialGradient(x,y,0,x,y,size/2);
        g.addColorStop(0, rgba);
        g.addColorStop(Math.max(0.05, brush.hardness ?? 0.05), U.hexToRgba(color, alpha*0.65));
        g.addColorStop(1, U.hexToRgba(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x,y,size/2,0,Math.PI*2); ctx.fill();
      } else {
        const r = size/2;
        const hardness = U.clamp(brush.hardness ?? 0.8, 0.01, 1);
        const inner = r * hardness;
        const g = ctx.createRadialGradient(x,y, inner, x,y, r);
        g.addColorStop(0, rgba);
        g.addColorStop(1, U.hexToRgba(color, (brush.kind==='marker' ? alpha*0.2 : 0)));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
        if ((brush.texture||0) > 0.01 && brush.kind !== 'marker'){
          ctx.save();
          ctx.globalAlpha = alpha * (brush.texture) * 0.35;
          const tex = this.getTexture(brush);
          ctx.drawImage(tex, x-r, y-r, size, size);
          ctx.restore();
        }
        if (brush.kind==='pencil' || brush.kind==='charcoal' || brush.kind==='chalk'){
          ctx.globalAlpha = alpha * 0.25;
          const grains = Math.max(2, Math.floor(size*0.6));
          for(let i=0;i<grains;i++){
            const a = Math.random()*Math.PI*2;
            const rr = Math.random()*r;
            ctx.fillStyle = U.hexToRgba(color, alpha*(0.2+Math.random()*0.4));
            ctx.fillRect(x+Math.cos(a)*rr, y+Math.sin(a)*rr, 1, 1);
          }
        }
        if (brush.kind==='hair'){
          ctx.strokeStyle = U.hexToRgba(color, alpha*0.7);
          ctx.lineWidth = Math.max(0.5, size*0.08);
          for(let i=0;i<4;i++){
            const ang = (Math.random()-0.5)*0.8;
            const len = r*(0.6+Math.random()*0.8);
            ctx.beginPath();
            ctx.moveTo(x - Math.cos(ang)*len*0.3, y - Math.sin(ang)*len*0.3);
            ctx.lineTo(x + Math.cos(ang)*len, y + Math.sin(ang)*len);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    stroke(ctx, points, brush, color, pressure=1, erase=false){
      if (!points || !points.length) return;
      const b = brush || this.getActive();
      const spacing = Math.max(0.5, (b.size || 4) * U.clamp(b.spacing ?? 0.08, 0.01, 1));
      if (points.length === 1){
        this.dab(ctx, points[0].x, points[0].y, b, color, points[0].p ?? pressure, erase);
        return;
      }
      let carry = 0;
      for (let i=1;i<points.length;i++){
        const a = points[i-1], pt = points[i];
        const dx=pt.x-a.x, dy=pt.y-a.y;
        const dist = Math.hypot(dx,dy);
        if (dist === 0) continue;
        let t = carry;
        while (t <= dist){
          const u = t / dist;
          const x = a.x + dx*u;
          const y = a.y + dy*u;
          const p = (a.p ?? pressure) + ((pt.p ?? pressure)-(a.p ?? pressure))*u;
          this.dab(ctx, x,y, b, color, p, erase);
          t += spacing;
        }
        carry = t - dist;
      }
    }
  }

  const _brushEngine = new BrushEngine();
  ASP.BrushEngine = _brushEngine;
  ASP.BrushEngineClass = BrushEngine;
  ASP.BrushEngine.createDefaultBrushes = ()=>DEFAULT_BRUSHES.map(b=>Object.assign({},b));
  ASP.DEFAULT_BRUSHES = DEFAULT_BRUSHES;
})();
