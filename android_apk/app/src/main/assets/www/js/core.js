/* ArtStudio Pro - core utilities and state */
(() => {
  'use strict';
  const ASP = window.ASP = window.ASP || {};
  ASP.state = ASP.state || { project:null, tool:'brush', brushSize:8, brushOpacity:1, brushColor:'#e6e6e6', zoom:1, rotation:0, symmetry:false, onion:false, projects:[] };

  const U = {
    escapeHtml(str=''){ return String(str).replace(/[&<>"']/g, m=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m])); },
    dataURLToBlob(dataURL){ const [h,b]=dataURL.split(','); const mime=(h.match(/:(.*?);/)||[])[1]||'application/octet-stream'; const bin=atob(b); const u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i); return new Blob([u8],{type:mime}); },
    deepClone(v){ return JSON.parse(JSON.stringify(v)); },
    uid(prefix='id'){ return prefix + '_' + Math.random().toString(36).slice(2,10) + Date.now().toString(36).slice(-4); },
    now(){ return Date.now(); },
    clamp(v,min,max){ return Math.max(min, Math.min(max, v)); },
    lerp(a,b,t){ return a + (b-a)*t; },
    dist(a,b){ const dx=a.x-b.x, dy=a.y-b.y; return Math.hypot(dx,dy); },
    esc(s){ return String(s ?? '').replace(/[&<>"']/g, m=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m])); },
    fmtDate(ts){ try { return new Date(ts).toLocaleString('pt-BR'); } catch { return ''; } },
    debounce(fn, ms=250){ let t; return (...args)=>{ clearTimeout(t); t=setTimeout(()=>fn(...args), ms); }; },
    pick(obj, keys){ const o={}; keys.forEach(k=>{ if(obj[k]!==undefined) o[k]=obj[k]; }); return o; },
    dataURLBytes(dataURL){ if(!dataURL) return 0; const i=dataURL.indexOf(','); const b64=i>=0?dataURL.slice(i+1):dataURL; return Math.floor((b64.length*3)/4 - (b64.endsWith('==')?2:b64.endsWith('=')?1:0)); },
    loadImage(src){
      return new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=rej; i.src=src; });
    },
    downloadBlob(blob, filename){
      const a=document.createElement('a'); const url=URL.createObjectURL(blob);
      a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(url), 1500);
    },
    makeCanvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; },
    hexToRgbaObj(hex, a=1){
      const {r,g,b} = ASP.color.hexToRgb(hex);
      return {r,g,b,a};
    },
    rgba(hex,a=1){ const {r,g,b}=ASP.color.hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; },
  };

  ASP.util = U;
  ASP.Utils = U;
  ASP.uid = U.uid;
  ASP.now = U.now;
  ASP.clamp = U.clamp;

  ASP.color = {
    hexToRgb(hex){
      hex = String(hex||'#000000').replace('#','').trim();
      if (hex.length===3) hex = hex.split('').map(x=>x+x).join('');
      if (hex.length===8) hex = hex.slice(0,6);
      const n = parseInt(hex||'000000',16);
      return {r:(n>>16)&255, g:(n>>8)&255, b:n&255};
    },
    rgbToHex(r,g,b){
      const h = (n)=> U.clamp(Math.round(n),0,255).toString(16).padStart(2,'0');
      return '#' + h(r) + h(g) + h(b);
    },
    rgbToHsv(r,g,b){
      r/=255; g/=255; b/=255;
      const max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min;
      let h=0;
      if (d){
        switch(max){case r:h=(g-b)/d+(g<b?6:0);break;case g:h=(b-r)/d+2;break;case b:h=(r-g)/d+4;break;}
        h/=6;
      }
      const s=max?d/max:0, v=max;
      return {h:Math.round(h*360), s:Math.round(s*100), v:Math.round(v*100)};
    },
    hsvToRgb(h,s,v){
      h=((h%360)+360)%360; h/=360; s=U.clamp(s,0,100)/100; v=U.clamp(v,0,100)/100;
      let r,g,b;
      const i=Math.floor(h*6);
      const f=h*6-i;
      const p=v*(1-s);
      const q=v*(1-f*s);
      const t=v*(1-(1-f)*s);
      switch(i%6){case 0:r=v;g=t;b=p;break;case 1:r=q;g=v;b=p;break;case 2:r=p;g=v;b=t;break;case 3:r=p;g=q;b=v;break;case 4:r=t;g=p;b=v;break;case 5:r=v;g=p;b=q;break;default:r=v;g=t;b=p;}
      return {r:Math.round(r*255), g:Math.round(g*255), b:Math.round(b*255)};
    },
    hexToHsv(hex){ const {r,g,b}=this.hexToRgb(hex); return this.rgbToHsv(r,g,b); },
    hsvToHex(h,s,v){ const {r,g,b}=this.hsvToRgb(h,s,v); return this.rgbToHex(r,g,b); }
  };

  ASP.BLEND_MODES = [
    {id:'normal', label:'Normal', composite:'source-over'},
    {id:'multiply', label:'Multiply', composite:'multiply'},
    {id:'screen', label:'Screen', composite:'screen'},
    {id:'overlay', label:'Overlay', composite:'overlay'},
    {id:'soft-light', label:'Soft Light', composite:'soft-light'},
    {id:'color-dodge', label:'Color Dodge', composite:'color-dodge'},
    {id:'add', label:'Add', composite:'lighter'},
    {id:'darken', label:'Darken', composite:'darken'},
    {id:'lighten', label:'Lighten', composite:'lighten'},
  ];
  ASP.blendToComposite = (id) => {
    const m = ASP.BLEND_MODES.find(x=>x.id===id || x.composite===id || x.label===id);
    if (m) return m.composite;
    // accept direct composite names
    const allowed = ['source-over','multiply','screen','overlay','soft-light','color-dodge','lighter','darken','lighten','hard-light','difference','exclusion','hue','saturation','color','luminosity'];
    return allowed.includes(id) ? id : 'source-over';
  };

  ASP.createLayer = (name, width, height, opts={}) => {
    const c = U.makeCanvas(width, height);
    const ctx = c.getContext('2d');
    if (opts.fill) { ctx.fillStyle = opts.fill; ctx.fillRect(0,0,width,height); }
    if (opts.dataURL) {
      // async load handled later
      const img = new Image();
      img.onload = () => { ctx.clearRect(0,0,width,height); ctx.drawImage(img,0,0,width,height); };
      img.src = opts.dataURL;
    }
    return {
      id: opts.id || U.uid('layer'),
      name: name || 'Camada',
      visible: opts.visible !== false,
      locked: !!opts.locked,
      opacity: typeof opts.opacity === 'number' ? opts.opacity : 100, // 0-100
      blend: opts.blend || 'normal',
      clipping: !!opts.clipping,
      mask: opts.mask || null,
      canvas: c,
      ctx,
    };
  };

  ASP.createBlankProject = ({name='Sem título', width=2048, height=2048, background='#ffffff', dpi=300}={}) => {
    width = U.clamp(Math.round(Number(width)||2048), 16, 4096);
    height = U.clamp(Math.round(Number(height)||2048), 16, 4096);
    const bg = ASP.createLayer('Fundo', width, height, {fill: background});
    const base = ASP.createLayer('Camada 1', width, height);
    const project = {
      id: U.uid('prj'),
      name: name || 'Sem título',
      width, height, dpi: Number(dpi)||300,
      createdAt: U.now(),
      updatedAt: U.now(),
      layers: [bg, base],
      activeLayerId: base.id,
      frames: [],
      thumb: null,
      version: 1,
    };
    project.frames = [ASP.snapshotFrame(project, 'Quadro 1')];
    return project;
  };

  ASP.snapshotFrame = (project, name) => {
    return {
      id: U.uid('frame'),
      name: name || 'Quadro',
      layers: project.layers.map(l => ({
        id: l.id, name: l.name, visible: l.visible, locked: l.locked,
        opacity: l.opacity, blend: l.blend, clipping: !!l.clipping,
        dataURL: l.canvas.toDataURL('image/png')
      })),
      activeLayerId: project.activeLayerId
    };
  };

  ASP.applyFrameToProject = async (project, frame) => {
    // rebuild layer canvases from frame snapshot
    const layers = [];
    for (const sl of frame.layers) {
      const l = ASP.createLayer(sl.name, project.width, project.height, {
        id: sl.id, visible: sl.visible, locked: sl.locked, opacity: sl.opacity, blend: sl.blend, clipping: sl.clipping
      });
      if (sl.dataURL) {
        try {
          const img = await U.loadImage(sl.dataURL);
          l.ctx.clearRect(0,0,project.width,project.height);
          l.ctx.drawImage(img,0,0,project.width,project.height);
        } catch(e){ /* keep empty */ }
      }
      layers.push(l);
    }
    project.layers = layers.length ? layers : [ASP.createLayer('Camada 1', project.width, project.height)];
    project.activeLayerId = frame.activeLayerId && project.layers.find(x=>x.id===frame.activeLayerId) ? frame.activeLayerId : project.layers[project.layers.length-1].id;
  };

  ASP.serializeProject = (project) => {
    return {
      id: project.id,
      name: project.name,
      width: project.width,
      height: project.height,
      dpi: project.dpi,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      activeLayerId: project.activeLayerId,
      thumb: project.thumb || null,
      version: 1,
      layers: project.layers.map(l => ({
        id:l.id, name:l.name, visible:l.visible, locked:l.locked,
        opacity:l.opacity, blend:l.blend, clipping:!!l.clipping,
        dataURL: l.canvas.toDataURL('image/png')
      })),
      frames: (project.frames||[]).map(f => ({
        id:f.id, name:f.name, activeLayerId:f.activeLayerId,
        layers: f.layers.map(l => ({
          id:l.id, name:l.name, visible:l.visible, locked:l.locked,
          opacity:l.opacity, blend:l.blend, clipping:!!l.clipping,
          dataURL: l.dataURL
        }))
      }))
    };
  };

  ASP.hydrateProject = async (data) => {
    if (!data) return null;
    const p = {
      id: data.id || U.uid('prj'),
      name: data.name || 'Sem título',
      width: data.width || 2048,
      height: data.height || 2048,
      dpi: data.dpi || 300,
      createdAt: data.createdAt || U.now(),
      updatedAt: data.updatedAt || U.now(),
      activeLayerId: data.activeLayerId,
      thumb: data.thumb || null,
      version: 1,
      layers: [],
      frames: []
    };
    const loadLayers = async (arr) => {
      const out = [];
      for (const sl of (arr||[])) {
        const l = ASP.createLayer(sl.name, p.width, p.height, {
          id: sl.id, visible: sl.visible!==false, locked: !!sl.locked,
          opacity: typeof sl.opacity==='number'?sl.opacity:100, blend: sl.blend||'normal', clipping: !!sl.clipping
        });
        if (sl.dataURL) {
          try { const img = await U.loadImage(sl.dataURL); l.ctx.drawImage(img,0,0,p.width,p.height); } catch(e){}
        }
        out.push(l);
      }
      return out;
    };
    p.layers = await loadLayers(data.layers);
    if (!p.layers.length) p.layers = [ASP.createLayer('Camada 1', p.width, p.height)];
    p.activeLayerId = p.activeLayerId && p.layers.find(l=>l.id===p.activeLayerId) ? p.activeLayerId : p.layers[p.layers.length-1].id;
    // frames
    if (Array.isArray(data.frames) && data.frames.length) {
      p.frames = data.frames.map(f => ({
        id: f.id || U.uid('frame'),
        name: f.name || 'Quadro',
        activeLayerId: f.activeLayerId,
        layers: (f.layers||[]).map(sl => ({...sl}))
      }));
    } else {
      p.frames = [ASP.snapshotFrame(p, 'Quadro 1')];
    }
    return p;
  };

  ASP.cloneCanvas = (canvas) => {
    const c = U.makeCanvas(canvas.width, canvas.height);
    c.getContext('2d').drawImage(canvas,0,0);
    return c;
  };
  ASP.Utils = ASP.Utils || ASP.util || U;
})();
