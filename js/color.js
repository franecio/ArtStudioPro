
/* ArtStudio Pro - color UI */
(() => {
  'use strict';
  const ASP = window.ASP;
  const U = ASP.util;
  class ColorManager {
    constructor(state){
      this.state = state;
      this.hsv = U.hexToHsv(state.primaryColor);
      this.recent = JSON.parse(localStorage.getItem('asp_recent_colors')||'[]');
      this.palettes = JSON.parse(localStorage.getItem('asp_palettes')||'null') || [
        {name:'Básica', colors:['#000000','#ffffff','#e05252','#f4a261','#f0d060','#67d68a','#5da9ff','#9e7dff']},
        {name:'Pele', colors:['#f6d7c3','#e8b89a','#d89b7a','#b97a5a','#8d5a42','#5a382b']},
        {name:'Sprunki', colors:['#7ee081','#5da9ff','#f0d060','#ff7ab6','#9e7dff','#ff8a5b','#ffffff','#1a1a1a']}
      ];
      this.drag=false;
    }
    init(){
      this.wheel = document.getElementById('colorWheel');
      this.wctx = this.wheel.getContext('2d');
      this.hueRange = document.getElementById('hueRange');
      this.hexInput = document.getElementById('hexInput');
      this.svCursor = document.getElementById('svCursor');
      this.bind();
      this.renderWheel();
      this.syncUI();
      this.renderRecent();
      this.renderPalettes();
    }
    bind(){
      const pos = (e)=>{ const r=this.wheel.getBoundingClientRect(); return {x:(e.clientX-r.left)*(this.wheel.width/r.width), y:(e.clientY-r.top)*(this.wheel.height/r.height)}; };
      const pick = (e)=>{
        const p = pos(e); const w=this.wheel.width,h=this.wheel.height, pad=10;
        const svX=pad, svY=pad, svW=w-pad*2, svH=h-70;
        if (p.x>=svX && p.x<=svX+svW && p.y>=svY && p.y<=svY+svH){
          this.hsv.s = U.clamp((p.x-svX)/svW,0,1);
          this.hsv.v = U.clamp(1 - (p.y-svY)/svH,0,1);
          this.applyHSV();
        }
        const hueY = h-40, hueH=18;
        if (p.y>=hueY && p.y<=hueY+hueH && p.x>=svX && p.x<=svX+svW){
          this.hsv.h = U.clamp((p.x-svX)/svW,0,1)*360;
          this.hueRange.value = String(Math.round(this.hsv.h));
          this.renderWheel(); this.applyHSV();
        }
      };
      this.wheel.addEventListener('pointerdown',(e)=>{ this.drag=true; this.wheel.setPointerCapture(e.pointerId); pick(e); });
      this.wheel.addEventListener('pointermove',(e)=>{ if(this.drag) pick(e); });
      window.addEventListener('pointerup',()=> this.drag=false);
      this.hueRange.addEventListener('input', ()=>{ this.hsv.h = Number(this.hueRange.value)||0; this.renderWheel(); this.applyHSV(); });
      this.hexInput.addEventListener('change', ()=>{ this.setColor(this.hexInput.value); });
      document.getElementById('btnEyedropper').addEventListener('click', ()=>{ this.state.tool='eyedropper'; document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('active', b.dataset.tool==='eyedropper')); });
      document.getElementById('btnAddSwatch').addEventListener('click', ()=>{ this.palettes[0].colors.unshift(this.state.primaryColor); this.palettes[0].colors=this.palettes[0].colors.slice(0,24); this.savePalettes(); this.renderPalettes(); });
      document.getElementById('btnAddPalette').addEventListener('click', ()=>{ const name=prompt('Nome da paleta:','Minha paleta'); if(!name) return; this.palettes.push({name, colors:[this.state.primaryColor]}); this.savePalettes(); this.renderPalettes(); });
      document.getElementById('primaryColorSwatch').addEventListener('click', ()=> this.hexInput.focus());
    }
    renderWheel(){
      const w=this.wheel.width, h=this.wheel.height, ctx=this.wctx, pad=10;
      ctx.clearRect(0,0,w,h);
      const svX=pad, svY=pad, svW=w-pad*2, svH=h-70;
      // SV square
      ctx.fillStyle = `hsl(${this.hsv.h} 100% 50%)`;
      ctx.fillRect(svX,svY,svW,svH);
      const white = ctx.createLinearGradient(svX,0,svX+svW,0);
      white.addColorStop(0,'rgba(255,255,255,1)'); white.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle = white; ctx.fillRect(svX,svY,svW,svH);
      const black = ctx.createLinearGradient(0,svY,0,svY+svH);
      black.addColorStop(0,'rgba(0,0,0,0)'); black.addColorStop(1,'rgba(0,0,0,1)');
      ctx.fillStyle = black; ctx.fillRect(svX,svY,svW,svH);
      // hue bar
      const hueY=h-40, hueH=18;
      const hg = ctx.createLinearGradient(svX,0,svX+svW,0);
      for(let i=0;i<=6;i++) hg.addColorStop(i/6, `hsl(${i*60} 100% 50%)`);
      ctx.fillStyle = hg; U.roundRect(ctx, svX,hueY,svW,hueH,9); ctx.fill();
      // hue marker
      const hx = svX + (this.hsv.h/360)*svW;
      ctx.strokeStyle='#fff'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(hx,hueY+hueH/2,9,0,Math.PI*2); ctx.stroke();
      // sv cursor position
      this.svCursor.style.left = (10 + this.hsv.s*(100-8)) + '%';
      this.svCursor.style.top = (10 + (1-this.hsv.v)*((svH/(h))*100 - 8)) + '%';
      // better cursor placement in px
      const rect = this.wheel.getBoundingClientRect();
      this.svCursor.style.left = (svX + this.hsv.s*svW) * rect.width / w + 'px';
      this.svCursor.style.top = (svY + (1-this.hsv.v)*svH) * rect.height / h + 'px';
    }
    applyHSV(){
      const hex = U.hsvToHex(this.hsv.h,this.hsv.s,this.hsv.v);
      this.state.primaryColor = hex;
      this.syncUI();
      this.renderWheel();
    }
    setColor(hex, addRecent=true){
      const clean = /^#?[0-9a-f]{6}$/i.test(hex) ? (hex.startsWith('#')?hex:'#'+hex) : null;
      if(!clean) return;
      this.state.primaryColor = clean.toLowerCase();
      this.hsv = U.hexToHsv(this.state.primaryColor);
      this.hueRange.value = String(Math.round(this.hsv.h));
      this.syncUI(); this.renderWheel();
      if(addRecent){
        this.recent = [this.state.primaryColor, ...this.recent.filter(c=>c!==this.state.primaryColor)].slice(0,18);
        localStorage.setItem('asp_recent_colors', JSON.stringify(this.recent));
        this.renderRecent();
      }
    }
    syncUI(){
      const hex = this.state.primaryColor;
      document.getElementById('primaryColorSwatch').style.background = hex;
      if (document.activeElement !== this.hexInput) this.hexInput.value = hex;
      const rgb = U.hexToRgb(hex);
      document.getElementById('rgbLabel').textContent = `RGB ${rgb.r}, ${rgb.g}, ${rgb.b}`;
      document.getElementById('hsvLabel').textContent = `HSV ${Math.round(this.hsv.h)}°, ${Math.round(this.hsv.s*100)}%, ${Math.round(this.hsv.v*100)}%`;
      const dot = document.getElementById('brushColorDot');
      if (dot) dot.style.background = hex;
    }
    renderRecent(){
      const wrap = document.getElementById('recentColors');
      wrap.innerHTML='';
      this.recent.forEach(c=>{
        const b=document.createElement('button'); b.className='swatch'; b.style.background=c; b.title=c;
        b.addEventListener('click', ()=>this.setColor(c,false));
        wrap.appendChild(b);
      });
    }
    savePalettes(){ localStorage.setItem('asp_palettes', JSON.stringify(this.palettes)); }
    renderPalettes(){
      const wrap = document.getElementById('paletteList'); wrap.innerHTML='';
      this.palettes.forEach((p,pi)=>{
        const row=document.createElement('div'); row.className='palette';
        const head=document.createElement('div'); head.className='palette-head';
        head.innerHTML = `<span>${U.esc(p.name)}</span>`;
        const del=document.createElement('button'); del.className='mini danger'; del.textContent='×';
        del.addEventListener('click', ()=>{ if(this.palettes.length<=1) return; this.palettes.splice(pi,1); this.savePalettes(); this.renderPalettes(); });
        head.appendChild(del);
        const colors=document.createElement('div'); colors.className='palette-colors';
        p.colors.forEach((c,ci)=>{
          const b=document.createElement('button'); b.className='swatch'; b.style.background=c; b.title=c;
          b.addEventListener('click', ()=>this.setColor(c));
          b.addEventListener('contextmenu',(e)=>{ e.preventDefault(); p.colors.splice(ci,1); this.savePalettes(); this.renderPalettes(); });
          colors.appendChild(b);
        });
        row.appendChild(head); row.appendChild(colors); wrap.appendChild(row);
      });
    }
  }
  ASP.ColorManager = ColorManager;
})();
