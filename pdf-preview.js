'use strict';
window.pdfPreview = (() => {
  let engine, epoch = 0, active = 0, queue = [], observer;
  const thumbnailTasks = new Set();
  let view = null, renderTask = null, renderSerial = 0;
  const byId = id => document.getElementById(id);
  const getEngine = () => engine ||= import('/vendor/pdfjs/build/pdf.mjs').then(lib => { lib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/build/pdf.worker.mjs'; return lib; });
  const parameters = url => ({ url, cMapUrl: '/vendor/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/vendor/pdfjs/standard_fonts/', wasmUrl: '/vendor/pdfjs/wasm/', iccUrl: '/vendor/pdfjs/iccs/', isEvalSupported: false, enableXfa: false });
  const t = (key, fallback, vars) => (window.i18n ? window.i18n.t(key, vars) : fallback);
  const message = error => error?.name === 'PasswordException' ? t('pdfNeedPasswordFull', '需要密码，点击 PDF 解锁') : t('pdfBroken', '无法预览，PDF 可能已损坏或文件已变化');
  function reset() {
    // Cancelled PDF.js workers may settle after a new grid is already visible.
    epoch++; active = 0; queue = []; observer?.disconnect();
    for (const task of thumbnailTasks) task.destroy().catch(() => {});
    thumbnailTasks.clear();
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { observer.unobserve(entry.target); const run = entry.target._pdfRun; if (run) { queue.push(run); pump(); } }
    }, { rootMargin: '200px' });
  }
  function pump() {
    while (active < 2 && queue.length) {
      const current = epoch, run = queue.shift(); active++;
      run().catch(() => {}).finally(() => { if (current === epoch) { active--; pump(); } });
    }
  }
  function thumbnail(file, url, container, label, onMetadata) {
    const current = epoch;
    const placeholder = document.createElement('div'); placeholder.className = 'failure'; placeholder.textContent = t('pdfThumbLoading', 'PDF 首页加载中…'); container.append(placeholder);
    container._pdfRun = async () => {
      if (current !== epoch || !container.isConnected) return;
      let task;
      try {
        const lib = await getEngine(); if (current !== epoch || !container.isConnected) return;
        task = lib.getDocument(parameters(url)); thumbnailTasks.add(task);
        task.onPassword = () => { const error = new Error('Password'); error.name = 'PasswordException'; placeholder.textContent = message(error); label.textContent = t('pdfNeedPassword', '需要密码'); task.destroy().catch(() => {}); };
        const doc = await task.promise;
        if (current !== epoch || !container.isConnected) return;
        const page = await doc.getPage(1), base = page.getViewport({ scale: 1 });
        const scale = Math.min(2, (Math.max(container.clientHeight, 180) * Math.min(devicePixelRatio, 2)) / Math.max(base.width, base.height));
        const viewport = page.getViewport({ scale }); const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport, background: '#ffffff' }).promise;
        if (current !== epoch || !container.isConnected) return;
        const badge = document.createElement('span'); badge.className = 'pdf-badge'; badge.textContent = 'PDF';
        container.replaceChildren(canvas, badge); label.textContent = t('pdfPagesShort', doc.numPages + ' 页', { n: doc.numPages }); onMetadata?.(doc.numPages);
      } catch (error) {
        if (current === epoch && container.isConnected) { if (label.textContent !== t('pdfNeedPassword', '需要密码')) { placeholder.textContent = message(error); label.textContent = t('cannotDisplay', '无法显示'); } }
      } finally { if (task) { thumbnailTasks.delete(task); await task.destroy().catch(() => {}); } }
    };
    observer.observe(container);
  }
  function cleanup() {
    renderSerial++; renderTask?.cancel(); renderTask = null;
    if (view) { view.task?.destroy().catch(() => {}); view = null; }
    if (byId('pdfPassword').open) byId('pdfPassword').close();
  }
  async function draw() {
    if (!view?.doc) return;
    const current = view, serial = ++renderSerial;
    const old = renderTask; old?.cancel(); if (old) await old.promise.catch(() => {});
    try {
      const page = await current.doc.getPage(current.page);
      if (view !== current || serial !== renderSerial) return;
      const base = page.getViewport({ scale: 1 }), stage = byId('pdfStage');
      const zoom = byId('pdfZoom').value;
      const scale = zoom === 'fit' ? Math.min((stage.clientWidth - 44) / base.width, (stage.clientHeight - 36) / base.height) : zoom === 'width' ? (stage.clientWidth - 44) / base.width : Number(zoom);
      const cssScale = Math.max(.05, scale), pixelRatio = Math.min(devicePixelRatio, 2, Math.sqrt(16000000 / (base.width * base.height * cssScale * cssScale)));
      const viewport = page.getViewport({ scale: cssScale * pixelRatio }), canvas = byId('pdfCanvas');
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height); canvas.style.width = Math.ceil(base.width * cssScale) + 'px'; canvas.style.height = Math.ceil(base.height * cssScale) + 'px';
      byId('pdfStatus').textContent = t('pdfRendering', '正在渲染…');
      renderTask = page.render({ canvasContext: canvas.getContext('2d'), viewport, background: '#ffffff' }); await renderTask.promise;
      if (view !== current || serial !== renderSerial) return;
      renderTask = null; byId('pdfStatus').textContent = t('pdfPagesTotal', `共 ${current.doc.numPages} 页`, { n: current.doc.numPages });
      byId('pdfPage').value = current.page; byId('pdfPage').max = current.doc.numPages; byId('pdfPageTotal').textContent = '/ ' + current.doc.numPages;
      byId('pdfPrev').disabled = current.page <= 1; byId('pdfNext').disabled = current.page >= current.doc.numPages; stage.scrollTo(0, 0);
    } catch (error) { if (view === current && serial === renderSerial && error.name !== 'RenderingCancelledException') byId('pdfStatus').textContent = message(error); }
  }
  async function open(file, url, callbacks) {
    cleanup();
    const current = view = { file, task: null, doc: null, page: 1, callbacks };
    byId('pdfTitle').textContent = file.name; byId('pdfPath').textContent = callbacks.path;
    byId('pdfStatus').textContent = t('pdfReading', '正在读取 PDF…'); byId('pdfPage').value = 1; byId('pdfPageTotal').textContent = '/ —';
    byId('pdfPrev').disabled = byId('pdfNext').disabled = true; byId('pdfZoom').value = 'fit';
    const canvas = byId('pdfCanvas'); canvas.width = canvas.height = 1; canvas.style.width = canvas.style.height = '1px';
    byId('pdfDialog').showModal();
    try {
      const lib = await getEngine(); if (view !== current) return;
      const task = current.task = lib.getDocument(parameters(url));
      task.onPassword = (update, reason) => {
        if (view !== current) return;
        byId('pdfPasswordHint').textContent = reason === 2 ? t('pdfPasswordWrong', '密码不正确，请重新输入。') : t('pdfPasswordPrompt', '这个 PDF 需要密码才能预览。');
        byId('pdfPasswordValue').value = ''; current.unlock = update;
        if (!byId('pdfPassword').open) byId('pdfPassword').showModal(); byId('pdfPasswordValue').focus();
      };
      const doc = await task.promise; if (view !== current) return;
      current.doc = doc; callbacks.onMetadata?.(doc.numPages); await draw();
    } catch (error) { if (view === current) byId('pdfStatus').textContent = message(error); }
  }
  function init() {
    byId('pdfClose').onclick = () => byId('pdfDialog').close(); byId('pdfDialog').addEventListener('close', () => { if (!byId('pdfDialog').open) cleanup(); });
    byId('pdfPrev').onclick = () => { if (view?.doc && view.page > 1) { view.page--; draw(); } };
    byId('pdfNext').onclick = () => { if (view?.doc && view.page < view.doc.numPages) { view.page++; draw(); } };
    byId('pdfPage').onchange = () => { if (view?.doc) { view.page = Math.max(1, Math.min(view.doc.numPages, Math.round(Number(byId('pdfPage').value)) || 1)); draw(); } };
    byId('pdfZoom').onchange = draw;
    byId('pdfCopy').onclick = async () => { if (view) { try { await navigator.clipboard.writeText(view.callbacks.path); byId('pdfStatus').textContent = t('pdfPathCopied', '路径已复制'); } catch { byId('pdfStatus').textContent = t('pdfPathCopyFailed', '路径复制失败'); } } };
    byId('pdfReveal').onclick = () => view?.callbacks.reveal();
    byId('pdfPasswordForm').onsubmit = event => { event.preventDefault(); const unlock = view?.unlock; if (unlock) { byId('pdfPassword').close(); unlock(byId('pdfPasswordValue').value); } };
    byId('pdfPasswordCancel').onclick = () => { byId('pdfPassword').close(); byId('pdfDialog').close(); };
    byId('pdfPassword').addEventListener('cancel', () => byId('pdfDialog').close());
    document.addEventListener('keydown', event => {
      if (!byId('pdfDialog').open || byId('pdfPassword').open || ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); byId('pdfPrev').click(); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); byId('pdfNext').click(); }
      else if (event.key === 'Home' && view?.doc) { event.preventDefault(); view.page = 1; draw(); }
      else if (event.key === 'End' && view?.doc) { event.preventDefault(); view.page = view.doc.numPages; draw(); }
      else if ((event.key === '+' || event.key === '=') && view?.doc) {
        event.preventDefault();
        const order = ['fit', 'width', '1', '1.5', '2', '3'];
        const idx = order.indexOf(byId('pdfZoom').value);
        if (idx < order.length - 1) { byId('pdfZoom').value = order[Math.max(0, idx) + 1]; draw(); }
      } else if (event.key === '-' && view?.doc) {
        event.preventDefault();
        const order = ['fit', 'width', '1', '1.5', '2', '3'];
        const idx = order.indexOf(byId('pdfZoom').value);
        if (idx > 0) { byId('pdfZoom').value = order[idx - 1]; draw(); }
      } else if (event.key === '0' && view?.doc) {
        event.preventDefault();
        byId('pdfZoom').value = 'fit';
        draw();
      }
    });
    byId('pdfStage').addEventListener('wheel', event => {
      if (!event.ctrlKey || !view?.doc) return;
      event.preventDefault();
      const order = ['fit', 'width', '1', '1.5', '2', '3'];
      const idx = order.indexOf(byId('pdfZoom').value);
      const next = event.deltaY < 0 ? Math.min(order.length - 1, Math.max(0, idx) + 1) : Math.max(0, idx - 1);
      if (next !== idx) { byId('pdfZoom').value = order[next]; draw(); }
    }, { passive: false });
    let timer; window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => { if (view?.doc) draw(); }, 150); });
    reset();
  }
  return { init, reset, thumbnail, open };
})();
