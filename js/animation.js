/* ArtStudio Pro - animation (frame-by-frame) */
(() => {
  'use strict';
  const ASP = window.ASP;
  const U = ASP.Utils;

  class AnimationEditor {
    constructor() {
      this.project = null;
      this.frames = [];
      this.current = 0;
      this.fps = 12;
      this.onion = true;
      this.playing = false;
      this.timer = null;
      this.onChange = null;
    }
    attach(project, onChange) {
      this.project = project;
      this.onChange = onChange;
      if (!project.animation) project.animation = { fps: 12, onion: true, frames: [] };
      this.fps = U.clamp(Number(project.animation.fps || 12), 1, 60);
      this.onion = !!project.animation.onion;
      // frames store layer snapshots (dataURLs per layer) to keep simple and real
      this.frames = Array.isArray(project.animation.frames) ? project.animation.frames : [];
      if (!this.frames.length) this.captureFrame(true);
      this.current = U.clamp(project.animation.current || 0, 0, this.frames.length - 1);
      this.applyFrame(this.current, false);
      this.renderUI();
    }
    snapshotProjectLayers() {
      // capture active drawing layers as dataURLs and metadata
      return this.project.layers.map(l => ({
        id: l.id, name: l.name, visible: l.visible, locked: l.locked,
        opacity: l.opacity, blend: l.blend, type: l.type,
        data: l.canvas.toDataURL('image/png')
      }));
    }
    async restoreLayersSnapshot(frame) {
      const p = this.project;
      // keep same layer structure length/order by mapping by id; if mismatch, rebuild
      const byId = new Map(frame.layers.map(x => [x.id, x]));
      const tasks = [];
      for (const l of p.layers) {
        const snap = byId.get(l.id);
        if (!snap) { const ctx = l.canvas.getContext('2d'); ctx.clearRect(0,0,l.canvas.width,l.canvas.height); continue; }
        l.name = snap.name; l.visible = snap.visible; l.locked = !!snap.locked;
        l.opacity = snap.opacity ?? 1; l.blend = snap.blend || 'source-over';
        tasks.push(new Promise(resolve => {
          const img = new Image();
          img.onload = () => { const ctx = l.canvas.getContext('2d'); ctx.clearRect(0,0,l.canvas.width,l.canvas.height); ctx.drawImage(img,0,0); resolve(); };
          img.onerror = () => resolve();
          img.src = snap.data;
        }));
      }
      // if frame has extra layers not in project, add them
      for (const snap of frame.layers) {
        if (p.layers.find(l => l.id === snap.id)) continue;
        const l = ASP.LayerManager.createLayer(snap.name || 'Camada', p.width, p.height, false);
        l.id = snap.id; l.visible = snap.visible; l.locked = !!snap.locked; l.opacity = snap.opacity ?? 1; l.blend = snap.blend || 'source-over';
        p.layers.push(l);
        tasks.push(new Promise(resolve => { const img=new Image(); img.onload=()=>{l.canvas.getContext('2d').drawImage(img,0,0); resolve();}; img.onerror=()=>resolve(); img.src=snap.data; }));
      }
      // remove project layers not in frame (except keep at least one)
      p.layers = p.layers.filter(l => frame.layers.find(s => s.id === l.id));
      if (!p.layers.length) p.layers.push(ASP.LayerManager.createLayer('Camada 1', p.width, p.height, true));
      await Promise.all(tasks);
      if (!p.layers.find(l=>l.id===p.activeLayerId)) p.activeLayerId = p.layers[p.layers.length-1].id;
      ASP.LayerManager.markAllDirty(p);
    }
    captureFrame(push=false) {
      const frame = { id: U.uid('frame'), layers: this.snapshotProjectLayers(), thumb: null };
      frame.thumb = this.makeThumb();
      if (push) this.frames.push(frame);
      else this.frames[this.current] = frame;
      this.syncProject();
      this.renderUI();
      return frame;
    }
    makeThumb() {
      const p = this.project; if (!p) return '';
      const t = document.createElement('canvas'); t.width = 96; t.height = Math.max(54, Math.round(96 * (p.height/p.width)));
      const ctx = t.getContext('2d'); ctx.fillStyle = '#111'; ctx.fillRect(0,0,t.width,t.height);
      // composite
      const tmp = document.createElement('canvas'); tmp.width=p.width; tmp.height=p.height;
      const c = tmp.getContext('2d');
      for (const l of p.layers) { if(!l.visible) continue; c.save(); c.globalAlpha = l.opacity ?? 1; c.globalCompositeOperation = l.blend || 'source-over'; c.drawImage(l.canvas,0,0); c.restore(); }
      ctx.drawImage(tmp,0,0,t.width,t.height);
      return t.toDataURL('image/png');
    }
    syncProject() {
      if (!this.project) return;
      this.project.animation = { fps: this.fps, onion: this.onion, current: this.current, frames: this.frames };
      this.project.updatedAt = U.now();
      if (this.onChange) this.onChange();
    }
    async applyFrame(index, persistCurrent=true) {
      if (!this.project || !this.frames.length) return;
      if (persistCurrent) this.captureFrame(false);
      this.current = U.clamp(index, 0, this.frames.length - 1);
      await this.restoreLayersSnapshot(this.frames[this.current]);
      this.syncProject();
      this.renderUI();
      ASP.App?.drawing?.requestRender();
      ASP.App?.ui?.refreshLayers();
    }
    async addFrame(duplicate=true) {
      this.captureFrame(false); // save current
      let frame;
      if (duplicate) {
        frame = { id: U.uid('frame'), layers: this.snapshotProjectLayers(), thumb: null };
      } else {
        // blank frame with same layer structure
        frame = { id: U.uid('frame'), layers: this.project.layers.map(l => {
          const c = document.createElement('canvas'); c.width=this.project.width; c.height=this.project.height;
          return { id:l.id,name:l.name,visible:l.visible,locked:l.locked,opacity:l.opacity,blend:l.blend,type:l.type,data:c.toDataURL('image/png') };
        }), thumb:null };
      }
      frame.thumb = this.makeThumb();
      this.frames.splice(this.current + 1, 0, frame);
      this.current++;
      await this.restoreLayersSnapshot(this.frames[this.current]);
      this.syncProject(); this.renderUI(); ASP.App?.drawing?.requestRender(); ASP.App?.ui?.refreshLayers();
    }
    async deleteFrame() {
      if (this.frames.length <= 1) return;
      this.frames.splice(this.current, 1);
      this.current = U.clamp(this.current, 0, this.frames.length - 1);
      await this.restoreLayersSnapshot(this.frames[this.current]);
      this.syncProject(); this.renderUI(); ASP.App?.drawing?.requestRender(); ASP.App?.ui?.refreshLayers();
    }
    play() {
      if (this.playing || this.frames.length < 2) return;
      this.playing = true;
      const tick = async () => {
        if (!this.playing) return;
        this.current = (this.current + 1) % this.frames.length;
        await this.restoreLayersSnapshot(this.frames[this.current]);
        ASP.App?.drawing?.requestRender(); this.renderUI();
        this.timer = setTimeout(tick, 1000 / this.fps);
      };
      this.timer = setTimeout(tick, 1000 / this.fps);
      this.renderUI();
    }
    pause() { this.playing = false; clearTimeout(this.timer); this.timer=null; this.renderUI(); }
    togglePlay() { this.playing ? this.pause() : this.play(); }
    setFps(v) { this.fps = U.clamp(Number(v)||12,1,60); this.syncProject(); const el=document.getElementById('animFps'); if(el) el.value=String(this.fps); const l=document.getElementById('animFpsLabel'); if(l) l.textContent=String(this.fps); }
    setOnion(v) { this.onion = !!v; this.syncProject(); this.renderUI(); ASP.App?.drawing?.requestRender(); }

    getOnionFrames() {
      if (!this.onion || this.playing) return [];
      const out = [];
      for (let d=1; d<=2; d++) {
        const prev = this.current - d; const next = this.current + d;
        if (prev >= 0) out.push({ idx: prev, alpha: d===1?0.22:0.1, tint:'#4cc9ff' });
        if (next < this.frames.length) out.push({ idx: next, alpha: d===1?0.18:0.08, tint:'#ff8a6a' });
      }
      return out;
    }
    async drawOnionSkin(ctx, w, h) {
      const items = this.getOnionFrames();
      for (const it of items) {
        const frame = this.frames[it.idx]; if (!frame) continue;
        // composite frame to offscreen
        const off = document.createElement('canvas'); off.width=w; off.height=h;
        const c = off.getContext('2d');
        for (const l of frame.layers) {
          if (!l.visible) continue;
          // draw image
          await new Promise(resolve => { const img=new Image(); img.onload=()=>{ c.save(); c.globalAlpha=l.opacity??1; c.globalCompositeOperation=l.blend||'source-over'; c.drawImage(img,0,0,w,h); c.restore(); resolve(); }; img.onerror=()=>resolve(); img.src=l.data; });
        }
        ctx.save(); ctx.globalAlpha = it.alpha; ctx.drawImage(off,0,0); ctx.restore();
      }
    }

    renderUI() {
      const list = document.getElementById('animFrames');
      const fps = document.getElementById('animFps');
      const fpsL = document.getElementById('animFpsLabel');
      const onion = document.getElementById('animOnion');
      const playBtn = document.getElementById('btnAnimPlay');
      if (fps) fps.value = String(this.fps);
      if (fpsL) fpsL.textContent = String(this.fps);
      if (onion) onion.checked = this.onion;
      if (playBtn) playBtn.textContent = this.playing ? 'Pausar' : 'Reproduzir';
      if (!list) return;
      list.innerHTML = '';
      this.frames.forEach((f, i) => {
        const el = document.createElement('button');
        el.className = 'frame-item' + (i === this.current ? ' active' : '');
        el.innerHTML = `<img src="${f.thumb || ''}" alt="frame ${i+1}"><span>${i+1}</span>`;
        el.addEventListener('click', () => { if (this.playing) return; this.applyFrame(i, true); });
        list.appendChild(el);
      });
    }

    async exportGif() {
      // Simple GIF export using GIFEncoder if present; fallback to PNG sequence zip-less download of first frame + message.
      // We'll implement a tiny GIF encoder inline (LZW) for basic export.
      if (!this.frames.length) return;
      this.captureFrame(false);
      const p = this.project;
      const w = Math.min(800, p.width), h = Math.round(w * (p.height/p.width));
      const framesData = [];
      for (const frame of this.frames) {
        const off = document.createElement('canvas'); off.width=w; off.height=h;
        const c = off.getContext('2d'); c.fillStyle='#ffffff'; c.fillRect(0,0,w,h);
        // white bg optional; better transparent-ish dark? keep white for gif
        for (const l of frame.layers) {
          if (!l.visible) continue;
          await new Promise(resolve => { const img=new Image(); img.onload=()=>{ c.save(); c.globalAlpha=l.opacity??1; c.globalCompositeOperation=l.blend||'source-over'; c.drawImage(img,0,0,w,h); c.restore(); resolve(); }; img.onerror=()=>resolve(); img.src=l.data; });
        }
        framesData.push(c.getImageData(0,0,w,h));
      }
      const blob = ASP.Gif.encode(framesData, this.fps);
      if (blob) U.downloadBlob(blob, `${(p.name||'animacao').replace(/[^\w\-]+/g,'_')}.gif`);
      else alert('Falha ao exportar GIF.');
    }

    async exportPngSequence() {
      this.captureFrame(false);
      const p = this.project;
      for (let i=0;i<this.frames.length;i++){
        const frame=this.frames[i];
        const off=document.createElement('canvas'); off.width=p.width; off.height=p.height;
        const c=off.getContext('2d');
        for(const l of frame.layers){ if(!l.visible) continue; await new Promise(res=>{const img=new Image(); img.onload=()=>{c.save(); c.globalAlpha=l.opacity??1; c.globalCompositeOperation=l.blend||'source-over'; c.drawImage(img,0,0); c.restore(); res();}; img.onerror=()=>res(); img.src=l.data;}); }
        const blob = await new Promise(r=>off.toBlob(r,'image/png'));
        if(blob) U.downloadBlob(blob, `${(p.name||'frame')}_${String(i+1).padStart(3,'0')}.png`);
      }
    }
  }

  // Minimal GIF encoder (indexed color, simple palette) for small/medium exports
  const Gif = {
    encode(frames, fps) {
      try {
        if (!frames.length) return null;
        const w = frames[0].width, h = frames[0].height;
        const delay = Math.max(2, Math.round(100 / Math.max(1,fps))); // centiseconds
        const bytes = [];
        const pushStr = (s)=>{ for(let i=0;i<s.length;i++) bytes.push(s.charCodeAt(i)); };
        const push16 = (v)=>{ bytes.push(v & 255, (v>>8)&255); };
        const pushByte = (v)=>bytes.push(v&255);
        pushStr('GIF89a');
        push16(w); push16(h);
        // Global color table: 256 colors (build simple palette by sampling)
        const palette = this.buildPalette(frames);
        const gctSize = 7; // 2^(7+1)=256
        pushByte(0xF0 | gctSize); // GCT flag + color resolution + sort + size
        pushByte(0); // bg
        pushByte(0); // pixel aspect
        for (let i=0;i<256;i++){ const c=palette[i]||[0,0,0]; pushByte(c[0]); pushByte(c[1]); pushByte(c[2]); }
        // Netscape loop
        pushByte(0x21); pushByte(0xFF); pushByte(11); pushStr('NETSCAPE2.0'); pushByte(3); pushByte(1); push16(0); pushByte(0);
        for (const frame of frames) {
          // GCE
          pushByte(0x21); pushByte(0xF9); pushByte(4); pushByte(0x00); push16(delay); pushByte(0x00); pushByte(0x00);
          // Image descriptor
          pushByte(0x2C); push16(0); push16(0); push16(w); push16(h); pushByte(0x00); // no local color table
          const indexed = this.indexFrame(frame, palette);
          const minCode = 8;
          pushByte(minCode);
          const lzw = this.lzwEncode(indexed, minCode);
          for (let i=0;i<lzw.length;i+=255){ const chunk=lzw.slice(i,i+255); pushByte(chunk.length); for(const b of chunk) pushByte(b); }
          pushByte(0); // block terminator
        }
        pushByte(0x3B);
        return new Blob([new Uint8Array(bytes)], {type:'image/gif'});
      } catch (e) { console.error('GIF export failed', e); return null; }
    },
    buildPalette(frames) {
      // sample pixels and quantize to 256 colors by uniform cubes
      const buckets = new Map();
      const step = 32; // quantization step
      const sampleEvery = Math.max(1, Math.floor((frames[0].data.length/4) / 5000));
      for (const fr of frames) {
        const d=fr.data;
        for (let i=0;i<d.length;i+=4*sampleEvery){
          const a=d[i+3]; if (a<8) continue;
          const r=d[i],g=d[i+1],b=d[i+2];
          const rq=Math.min(224, Math.floor(r/step)*step);
          const gq=Math.min(224, Math.floor(g/step)*step);
          const bq=Math.min(224, Math.floor(b/step)*step);
          const key=(rq<<16)|(gq<<8)|bq;
          const item=buckets.get(key)||{r:0,g:0,b:0,n:0};
          item.r+=r; item.g+=g; item.b+=b; item.n++; buckets.set(key,item);
        }
      }
      let colors = Array.from(buckets.values()).map(v=>[Math.round(v.r/v.n),Math.round(v.g/v.n),Math.round(v.b/v.n)]);
      // ensure black/white present
      colors.unshift([0,0,0],[255,255,255]);
      // if too many, downsample
      if (colors.length > 256) {
        const out=[]; const stride=colors.length/256; for(let i=0;i<256;i++) out.push(colors[Math.floor(i*stride)]);
        colors=out;
      }
      while (colors.length < 256) colors.push([0,0,0]);
      return colors.slice(0,256);
    },
    indexFrame(frame, palette) {
      // map pixels to nearest palette index (bruteforce small 256)
      const d=frame.data; const out=new Uint8Array(frame.width*frame.height);
      for (let p=0,i=0;p<d.length;p+=4,i++){
        const a=d[p+3]; if (a<8) { out[i]=0; continue; }
        const r=d[p],g=d[p+1],b=d[p+2];
        let best=0, bestDist=1e9;
        for (let j=0;j<palette.length;j++){
          const c=palette[j]; const dr=r-c[0], dg=g-c[1], db=b-c[2];
          const dist=dr*dr+dg*dg+db*db; if (dist<bestDist){ bestDist=dist; best=j; if(dist===0) break; }
        }
        out[i]=best;
      }
      return out;
    },
    lzwEncode(indices, minCodeSize) {
      const clear = 1 << minCodeSize;
      const eoi = clear + 1;
      let codeSize = minCodeSize + 1;
      let dict = new Map();
      const output = [];
      let cur = 0, bits = 0;
      const emit = (code) => {
        cur |= code << bits; bits += codeSize;
        while (bits >= 8) { output.push(cur & 255); cur >>= 8; bits -= 8; }
      };
      const reset = () => { dict = new Map(); codeSize = minCodeSize + 1; };
      emit(clear);
      let w = String.fromCharCode(indices[0]);
      let nextCode = eoi + 1;
      reset();
      nextCode = eoi + 1;
      for (let i=1;i<indices.length;i++){
        const k = String.fromCharCode(indices[i]);
        const wk = w + k;
        if (dict.has(wk)) { w = wk; }
        else {
          emit(w.length===1 ? w.charCodeAt(0) : dict.get(w));
          if (nextCode < 4096) { dict.set(wk, nextCode++); if (nextCode === (1<<codeSize) && codeSize < 12) codeSize++; }
          else { emit(clear); reset(); nextCode = eoi + 1; }
          w = k;
        }
      }
      emit(w.length===1 ? w.charCodeAt(0) : dict.get(w));
      emit(eoi);
      if (bits>0) output.push(cur & 255);
      return output;
    }
  };

  ASP.AnimationEditor = new AnimationEditor();
  ASP.Gif = Gif;
})();