/* ArtStudio Pro - storage (IndexedDB) */
(() => {
  'use strict';
  const ASP = window.ASP;
  const DB_NAME = 'artstudio-pro-db';
  const DB_VER = 2;
  const STORE = 'projects';
  const FSTORE = 'folders';
  let _db = null;

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const os = db.createObjectStore(STORE, { keyPath: 'id' });
          os.createIndex('updatedAt', 'updatedAt', { unique: false });
          os.createIndex('name', 'name', { unique: false });
          os.createIndex('folderId', 'folderId', { unique: false });
        } else {
          // upgrade existing
          const tx = req.transaction;
          const os = tx.objectStore(STORE);
          if (!os.indexNames.contains('folderId')) os.createIndex('folderId','folderId',{unique:false});
        }
        if (!db.objectStoreNames.contains(FSTORE)) {
          const fs = db.createObjectStore(FSTORE, { keyPath: 'id' });
          fs.createIndex('updatedAt','updatedAt',{unique:false});
          fs.createIndex('name','name',{unique:false});
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function init() {
    if (!_db) _db = await openDB();
    return _db;
  }
  async function db() { return _db || init(); }

  async function putProject(project) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(project);
      tx.oncomplete = () => resolve(project);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function getProject(id) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }
  async function deleteProject(id) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function listProjects() {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result || []).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function putFolder(folder){
    const d = await db();
    return new Promise((resolve,reject)=>{
      const tx=d.transaction(FSTORE,'readwrite');
      tx.objectStore(FSTORE).put(folder);
      tx.oncomplete=()=>resolve(folder);
      tx.onerror=()=>reject(tx.error);
    });
  }
  async function listFolders(){
    const d = await db();
    return new Promise((resolve,reject)=>{
      const tx=d.transaction(FSTORE,'readonly');
      const req=tx.objectStore(FSTORE).getAll();
      req.onsuccess=()=>resolve((req.result||[]).sort((a,b)=>(a.name||'').localeCompare(b.name||'')));
      req.onerror=()=>reject(req.error);
    });
  }
  async function deleteFolder(id){
    const d = await db();
    return new Promise((resolve,reject)=>{
      const tx=d.transaction(FSTORE,'readwrite');
      tx.objectStore(FSTORE).delete(id);
      tx.oncomplete=()=>resolve(true);
      tx.onerror=()=>reject(tx.error);
    });
  }

  ASP.Storage = {
    init,
    listProjects,
    getAllProjects: listProjects,
    getProject,
    putProject,
    saveProject: putProject,
    deleteProject,
    listFolders,
    getAllFolders: listFolders,
    saveFolder: putFolder,
    putFolder,
    deleteFolder,
    serializeProject(p){ return ASP.serializeProject ? ASP.serializeProject(p) : p; }
  };
  // compatibility alias used by some code
  ASP.db = ASP.Storage;
})();
