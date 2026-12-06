/* ArtStudio Pro - bootstrap */
(() => {
  'use strict';
  const ASP = window.ASP;
  window.addEventListener('DOMContentLoaded', async () => {
    try {
      await ASP.db.init();
      ASP.UI.init();
      await ASP.UI.showGallery();
      console.log('ArtStudio Pro ready');
    } catch (err) {
      console.error(err);
      alert('Erro ao iniciar ArtStudio Pro: ' + (err && (err.message || err)));
    }
  });
})();
