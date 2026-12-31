/* CTR local PDF review entry point. No modification to draft or workflow. */
(() => {
  'use strict';
  const setup = () => {
    const host = document.querySelector('.station-hero .hero-actions');
    if (!host || document.getElementById('ctrImportDrawing')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'ctrImportDrawing';
    button.className = 'hero-action-btn';
    button.textContent = 'Import CTR Drawing';
    button.title = 'Open local PDF scan review (no database changes)';
    button.hidden = true;
    const allowed = () => {
      try { return typeof canEditCurrentStationDraft === 'function' &&
        typeof isAlterationMode !== 'undefined' && !isAlterationMode &&
        canEditCurrentStationDraft() === true; } catch (_) { return false; }
    };
    const sync = () => { button.hidden = !allowed(); };
    button.addEventListener('click', () => {
      if (!allowed()) return;
      window.open('http://127.0.0.1:8765/', '_blank', 'noopener,noreferrer');
    });
    host.append(button);
    new MutationObserver(sync).observe(document.body, {attributes:true,attributeFilter:['data-station-edit-mode','data-ctr-mode']});
    window.addEventListener('ctr-access-ready', sync);
    window.addEventListener('pageshow', sync);
    sync();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, {once:true});
  else setup();
})();
