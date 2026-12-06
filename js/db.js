/* ArtStudio Pro - IndexedDB storage */
(() => {
  'use strict';
  const ASP = window.ASP;
  const DB_NAME = 'artstudio_pro_db';
  const DB_VER = 1;
  const STORE = 'projects';
  let _db = null;

  function openDB(){
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const os = db.createObjectStore(STORE, { keyPath: 'id' });
          os.createIndex('updatedAt', 'updatedAt', { unique:false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function init(){ if(!_db) _db = await openDB(); return _db; }
  async function db(){ return _db || init(); }

  async function putProject(project){
    const d = await db();
    const data = ASP.serializeProject ? ASP.serializeProject(project) : project;
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE,'readwrite');
      tx.objectStore(STORE).put(data);
      tx.oncomplete = () => resolve(data);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function getProject(id){
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE,'readonly');
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = async () => {
        try { resolve(req.result ? await ASP.hydrateProject(req.result) : null); }
        catch(e){ reject(e); }
      };
      req.onerror = () => reject(req.error);
    });
  }
  async function deleteProject(id){
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE,'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function listProjects(){
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE,'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = async () => {
        const arr = (req.result||[]).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
        // return hydrated projects
        const out = [];
        for (const p of arr) { try { out.push(await ASP.hydrateProject(p)); } catch(e){ console.warn('hydrate fail', e); } }
        resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  }

  // Compatibility APIs
  ASP.DB = { init, putProject, getProject, deleteProject, listProjects };
  ASP.Storage = class {
    async init(){ return init(); }
    async listProjects(){ return listProjects(); }
    async getProject(id){ return getProject(id); }
    async putProject(p){ return putProject(p); }
    async deleteProject(id){ return deleteProject(id); }
    static serializeProject(p){ return ASP.serializeProject(p); }
  };
  ASP.db = { init, put:putProject, get:getProject, delete:deleteProject, list:listProjects };
})();
