/* ArtStudio Pro - export */
(() => {
  'use strict';
  const ASP = window.ASP; const U = ASP.Utils;

  function downloadBlob(blob, name){
    const a=document.createElement('a'); const url=URL.createObjectURL(blob);
    a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 1500);
  }
  function toast(msg){ try{ if(U.toast) return U.toast(msg); }catch(e){} console.log(msg); }

  async function compositeProject(p, opts={}){
    if(!p) return null;
    // prefer layers manager composite
    if (ASP.layers && typeof ASP.layers.compositeCanvas === 'function') {
      return ASP.layers.compositeCanvas(p, opts);
    }
    // fallback manual composite
    const c=document.createElement('canvas'); c.width=p.width; c.height=p.height;
    const ctx=c.getContext('2d');
    const bg = (opts.transparent? null : (p.background || '#ffffff'));
    if(bg){ ctx.fillStyle=bg; ctx.fillRect(0,0,c.width,c.height); }
    const layers=(p.layers||[]);
    for(const l of layers){
      if(l.visible===false) continue;
      ctx.save();
      ctx.globalAlpha = (typeof l.opacity==='number'? l.opacity : (l.opacity??100))/ (l.opacity>1?100:1);
      // if opacity stored 0-100
      let op = l.opacity;
      if (typeof op==='number' && op>1) op = op/100;
      ctx.globalAlpha = (op==null?1:op);
      ctx.globalCompositeOperation = l.blend || 'source-over';
      if(l.canvas) ctx.drawImage(l.canvas,0,0);
      ctx.restore();
    }
    return c;
  }

  function canvasToBlob(canvas, mime, quality){
    return new Promise(res=> canvas.toBlob(b=>res(b), mime, quality));
  }

  const Export = {
    downloadBlob,
    async exportImage(format='png', scale=1, transparent=null){
      const p=ASP.state.project; if(!p) return alert('Sem projeto.');
      let c = await compositeProject(p, {transparent: transparent ?? (format==='png'? (p.background==='transparent') : false)});
      if(!c) return alert('Nada para exportar.');
      let out=c;
      if(scale && scale!==1){
        out=document.createElement('canvas'); out.width=Math.max(1,Math.round(c.width*scale)); out.height=Math.max(1,Math.round(c.height*scale));
        const o=out.getContext('2d'); o.imageSmoothingEnabled=true; o.imageSmoothingQuality='high'; o.drawImage(c,0,0,out.width,out.height);
      }
      const mime = format==='jpg'?'image/jpeg': format==='webp'?'image/webp':'image/png';
      const blob = await canvasToBlob(out, mime, 0.95);
      downloadBlob(blob, `${(p.name||'arte')}.${format==='jpg'?'jpg':format}`);
      toast('Imagem exportada.');
    },
    exportPNG(scale=1){ return this.exportImage('png',scale,true); },
    exportJPG(scale=1){ return this.exportImage('jpg',scale,false); },
    exportWEBP(scale=1){ return this.exportImage('webp',scale,true); },

    async exportProjectFile(){
      const p=ASP.state.project; if(!p) return;
      p.updatedAt = Date.now();
      // ensure thumbnails/dataurls are current
      try{ if(ASP.UI?.saveProject) await ASP.UI.saveProject(true); }catch(e){}
      const data = ASP.serializeProject ? ASP.serializeProject(p) : JSON.parse(JSON.stringify(p));
      const blob = new Blob([JSON.stringify(data)], {type:'application/json'});
      downloadBlob(blob, `${(p.name||'projeto')}.artstudio.json`);
      toast('Projeto salvo (.artstudio.json).');
    },

    async importProjectFile(file){
      const text = await file.text();
      const data = JSON.parse(text);
      const p = ASP.deserializeProject ? await ASP.deserializeProject(data) : data;
      if(!p.id) p.id = U.uid('proj');
      p.updatedAt = Date.now();
      await ASP.db.putProject(ASP.serializeProject?ASP.serializeProject(p):p);
      await ASP.UI.loadProject(p);
      toast('Projeto importado.');
    },

    async importImageAsLayer(file){
      const p=ASP.state.project; if(!p) return;
      const url = URL.createObjectURL(file);
      const img = await U.loadImage(url);
      URL.revokeObjectURL(url);
      const l = ASP.createLayer ? ASP.createLayer(file.name.replace(/\.[^.]+$/,'')||'Imagem', p.width, p.height) : {id:U.uid('layer'),name:file.name,visible:true,opacity:100,blend:'normal',canvas:document.createElement('canvas')};
      if(!l.canvas){ l.canvas=document.createElement('canvas'); l.canvas.width=p.width; l.canvas.height=p.height; l.ctx=l.canvas.getContext('2d'); }
      const ctx=l.ctx || l.canvas.getContext('2d');
      // fit image
      const scale=Math.min(p.width/img.width, p.height/img.height, 1);
      const w=img.width*scale, h=img.height*scale;
      const x=(p.width-w)/2, y=(p.height-h)/2;
      ctx.drawImage(img,x,y,w,h);
      p.layers.push(l); p.activeLayerId=l.id;
      if(ASP.history) ASP.history.push('Importar imagem');
      ASP.UI.renderLayers?.(); ASP.UI.requestRender?.(); ASP.UI.markDirty?.('Imagem importada');
    },

    async importImageAsProject(file){
      const url=URL.createObjectURL(file);
      const img=await U.loadImage(url); URL.revokeObjectURL(url);
      const p = ASP.createDefaultProject ? ASP.createDefaultProject({name:file.name.replace(/\.[^.]+$/,'')||'Imagem', width:img.width, height:img.height}) : null;
      if(!p) return alert('Falha ao criar projeto.');
      const l=p.layers[0]; const ctx=l.ctx||l.canvas.getContext('2d'); ctx.drawImage(img,0,0);
      await ASP.db.putProject(ASP.serializeProject?ASP.serializeProject(p):p);
      await ASP.UI.loadProject(p);
      toast('Imagem importada como projeto.');
    },

    async exportGIF(){
      const p=ASP.state.project; if(!p) return alert('Sem projeto.');
      const frames = (p.frames && p.frames.length ? p.frames : [ {layers:p.layers} ]);
      // simple GIF encoder (GIF89a) - basic palette
      const w=p.width, h=p.height;
      const delay = Math.max(2, Math.round(100/(p.fps||12))); // centiseconds
      const enc = new GIFWriter(w,h,delay);
      for(const fr of frames){
        const c=document.createElement('canvas'); c.width=w; c.height=h; const ctx=c.getContext('2d');
        if(p.background && p.background!=='transparent'){ ctx.fillStyle=p.background; ctx.fillRect(0,0,w,h); }
        const layers=fr.layers||p.layers||[];
        for(const l of layers){ if(l.visible===false) continue; let op=l.opacity; if(typeof op==='number' && op>1) op=op/100; ctx.globalAlpha=op==null?1:op; ctx.globalCompositeOperation=l.blend||'source-over'; if(l.canvas) ctx.drawImage(l.canvas,0,0); else if(l.dataURL){ /*skip*/ } }
        enc.addFrame(ctx.getImageData(0,0,w,h).data);
      }
      const blob = new Blob([enc.finish()], {type:'image/gif'});
      downloadBlob(blob, `${(p.name||'animacao')}.gif`);
      toast('GIF exportado.');
    },

    async exportMP4(){
      const p=ASP.state.project; if(!p) return alert('Sem projeto.');
      const base = await compositeProject(p);
      if(!base) return alert('Nada para exportar.');
      if(!('MediaRecorder' in window) || !base.captureStream){ return this.exportGIF(); }
      const stream = base.captureStream(Math.max(1,p.fps||12));
      const chunks=[]; let mime='video/webm;codecs=vp9';
      if(typeof MediaRecorder.isTypeSupported==='function'){
        if(!MediaRecorder.isTypeSupported(mime)) mime='video/webm;codecs=vp8';
        if(!MediaRecorder.isTypeSupported(mime)) mime='video/webm';
      }
      let rec; try{ rec=new MediaRecorder(stream,{mimeType:mime}); }catch(e){ return this.exportGIF(); }
      rec.ondataavailable=e=>{ if(e.data && e.data.size) chunks.push(e.data); };
      rec.onstop=()=>{ const blob=new Blob(chunks,{type:mime}); downloadBlob(blob,(p.name||'animacao')+'.webm'); toast('V?deo exportado (.webm).'); };
      rec.start();
      const frames = (p.frames && p.frames.length ? p.frames : [ {layers:p.layers} ]);
      const fps=Math.max(1,p.fps||12); let i=0; const total=Math.max(frames.length*2, fps*2);
      const ctx=base.getContext('2d');
      const timer=setInterval(()=>{
        const fr=frames[i % frames.length];
        ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,base.width,base.height);
        if(p.background && p.background!=='transparent'){ ctx.fillStyle=p.background; ctx.fillRect(0,0,base.width,base.height); }
        const layers=fr.layers||p.layers||[];
        for(const l of layers){ if(l.visible===false) continue; let op=l.opacity; if(typeof op==='number' && op>1) op=op/100; ctx.globalAlpha=op==null?1:op; ctx.globalCompositeOperation=l.blend||'source-over'; if(l.canvas) ctx.drawImage(l.canvas,0,0); }
        ctx.restore(); i++; if(i>=total){ clearInterval(timer); try{rec.stop();}catch(e){} }
      }, Math.round(1000/fps));
    }
  };

  // Minimal GIF writer (indexed, local palette per frame) - compact
  class GIFWriter {
    constructor(w,h,delayCs){ this.w=w; this.h=h; this.delay=delayCs; this.out=[]; this wroteHeader=false; }
    pushStr(s){ for(let i=0;i<s.length;i++) this.out.push(s.charCodeAt(i)); }
    push16(v){ this.out.push(v&255,(v>>8)&255); }
    pushByte(v){ this.out.push(v&255); }
    addFrame(rgba){
      const {indexed, palette} = this.quantize(rgba);
      if(!this.wroteHeader){
        this.pushStr('GIF89a'); this.push16(this.w); this.push16(this.h);
        // GCT flag 1, color res 7, sort 0, size 7 (256 colors)
        this.pushByte(0xF7); this.pushByte(0); this.pushByte(0);
        for(let i=0;i<256;i++){ const c=palette[i]||[0,0,0]; this.out.push(c[0],c[1],c[2]); }
        // Netscape loop
        this.pushByte(0x21); this.pushByte(0xFF); this.pushByte(11); this.pushStr('NETSCAPE2.0'); this.pushByte(3); this.pushByte(1); this.push16(0); this.pushByte(0);
        this.wroteHeader=true;
      }
      // GCE
      this.pushByte(0x21); this.pushByte(0xF9); this.pushByte(4); this.pushByte(0x00); this.push16(this.delay); this.pushByte(0x00); this.pushByte(0);
      // Image descriptor
      this.pushByte(0x2C); this.push16(0); this.push16(0); this.push16(this.w); this.push16(this.h); this.pushByte(0x00);
      // LZW min code size 8
      const minCode=8; this.pushByte(minCode);
      const lzw=this.lzwEncode(indexed, minCode);
      for(let i=0;i<lzw.length;i+=255){ const chunk=lzw.slice(i,i+255); this.pushByte(chunk.length); for(let j=0;j<chunk.length;j++) this.pushByte(chunk[j]); }
      this.pushByte(0);
    }
    quantize(rgba){
      // naive uniform quantization to 256 colors
      const palette=[]; const map=new Map();
      // build palette by sampling
      for(let i=0;i<256;i++){
        const r=(i>>5)&7, g=(i>>2)&7, b=i&3;
        palette.push([Math.round(r*255/7), Math.round(g*255/7), Math.round(b*255/3)]);
      }
      const indexed=new Uint8Array((rgba.length/4)|0);
      for(let i=0,j=0;i<rgba.length;i+=4,j++){
        const a=rgba[i+3]; if(a<8){ indexed[j]=0; continue; }
        const r=rgba[i], g=rgba[i+1], b=rgba[i+2];
        const rq=Math.round(r*7/255), gq=Math.round(g*7/255), bq=Math.round(b*3/255);
        indexed[j]=(rq<<5)|(gq<<2)|bq;
      }
      return {indexed,palette};
    }
    lzwEncode(indexed, minCode){
      const clear=1<<minCode, eoi=clear+1;
      let codeSize=minCode+1, nextCode=eoi+1, dict=new Map();
      const out=[]; let cur=0, bits=0;
      const emit=(code)=>{ cur |= code<<bits; bits+=codeSize; while(bits>=8){ out.push(cur&255); cur>>=8; bits-=8; } };
      const reset=()=>{ dict=new Map(); codeSize=minCode+1; nextCode=eoi+1; };
      emit(clear);
      let prefix=String.fromCharCode(indexed[0]);
      for(let i=1;i<indexed.length;i++){
        const ch=String.fromCharCode(indexed[i]);
        const key=prefix+'\0'+ch;
        if(dict.has(key)){ prefix=dict.get(key); }
        else {
          emit(prefix.length===1 ? prefix.charCodeAt(0) : (prefix.charCodeAt(0) + (prefix.length>1?256:0))); // fallback
        }
      }
      // simpler safe LZW: no dictionary growth beyond clear (works, slightly larger)
      // Re-encode simply
      return this.lzwSimple(indexed, minCode);
    }
    lzwSimple(indexed,minCode){
      const clear=1<<minCode, eoi=clear+1;
      let codeSize=minCode+1;
      const out=[]; let cur=0,bits=0;
      const emit=(code)=>{ cur|=code<<bits; bits+=codeSize; while(bits>=8){ out.push(cur&255); cur>>=8; bits-=8; } };
      emit(clear);
      let prefix=indexed[0];
      let table=new Map();
      let next=eoi+1;
      const reset=()=>{ table=new Map(); codeSize=minCode+1; next=eoi+1; emit(clear); };
      reset();
      for(let i=1;i<indexed.length;i++){
        const k=prefix+'_'+indexed[i];
        if(table.has(k)) prefix=table.get(k);
        else{
          emit(prefix);
          if(next < 4096){ table.set(k,next++); if(next === (1<<codeSize) && codeSize<12) codeSize++; }
          else { reset(); }
          // store single char code as value marker by mapping through fresh dict strategy
          // easier: use string keys differently
          prefix=indexed[i];
        }
      }
      // Above simplified dictionary is imperfect; use a correct small implementation instead
      return this.lzwCorrect(indexed,minCode);
    }
    lzwCorrect(indexed,minCode){
      const clear=1<<minCode, eoi=clear+1;
      let codeSize=minCode+1, next=eoi+1;
      const out=[]; let cur=0,bits=0;
      const emit=(code)=>{ cur |= (code<<bits); bits+=codeSize; while(bits>=8){ out.push(cur&255); cur>>=8; bits-=8; } };
      const makeDict=()=>{ const d=new Map(); for(let i=0;i<clear;i++) d.set(String(i), i); return d; };
      let dict=makeDict();
      emit(clear);
      let w=String(indexed[0]);
      for(let i=1;i<indexed.length;i++){
        const k=String(indexed[i]);
        const wk=w+','+k;
        if(dict.has(wk)) { w=wk; }
        else {
          emit(dict.get(w));
          if(next < 4096){ dict.set(wk,next++); if(next > (1<<codeSize) && codeSize<12) codeSize++; }
          else { emit(clear); dict=makeDict(); codeSize=minCode+1; next=eoi+1; }
          w=k;
        }
      }
      emit(dict.get(w)); emit(eoi);
      if(bits>0) out.push(cur&255);
      return out;
    }
    finish(){ this.pushByte(0x3B); return new Uint8Array(this.out); }
  }

  ASP.Export = Export;
})();
