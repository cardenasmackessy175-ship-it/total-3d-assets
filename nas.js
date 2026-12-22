(() => {
  const storageKey = 'total-3d-assets.mounts';
  const fields = ['nas', 'sirbd'];
  const labels = {nas: 'NAS', sirbd: 'SIRBD'};
  const roots = {nas: '', sirbd: ''};
  function clean(value) {
    const r = String(value || '').trim().replace(/\/+$/, '');
    return /^\/[^\x00-\x1f]*$/.test(r) && !r.split('/').includes('..') ? r : '';
  }
  function remember() {
    try { localStorage.setItem(storageKey, JSON.stringify(roots)); } catch {}
  }
  function init() {
    const args = new URLSearchParams(location.hash.slice(1));
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
    for (const key of fields) roots[key] = clean(args.get(key)) || clean(saved[key]);
    remember();
  }
  init();
  const grid = document.querySelector('#g');
  if (!grid) return;
  const index = window.assetLocations;
  const header = document.querySelector('main header');
  const meta = header.querySelector('.meta');
  const dialog = document.createElement('dialog');
  dialog.className = 'path-dialog';
  dialog.setAttribute('aria-labelledby', 'path-name');
  dialog.innerHTML = `
    <form method="dialog">
      <div class="path-head"><strong id="path-name">NAS 根目录</strong><button class="path-close" type="button" aria-label="关闭">×</button></div>
      <section class="path-section">
        <div class="path-label"></div>
        <code class="path-value" tabindex="0"></code>
        <button class="path-copy" type="button">复制路径</button>
      </section>
      <details><summary>设置根目录</summary>
        <label>NAS 上包含 blender_assets 的目录<input name="nas" autocomplete="off" placeholder="留空时使用相对路径"></label>
        <label>SIRBD 共享盘的 Data 目录<input name="sirbd" autocomplete="off" placeholder="留空时使用相对路径"></label>
        <p>设置只保存在当前浏览器。访问文件需要相应的挂载和权限。</p>
        <button value="save" type="submit">保存设置</button>
      </details>
    </form>`;
  document.body.appendChild(dialog);
  const form = dialog.querySelector('form');
  const code = dialog.querySelector('code');
  const section = dialog.querySelector('section');
  const settings = dialog.querySelector('details');
  const copy = dialog.querySelector('.path-copy');
  const toast = document.createElement('div');
  toast.className = 'path-toast';
  toast.setAttribute('role', 'status');
  document.body.appendChild(toast);
  let active, timer;
  function notify(message) {
    clearTimeout(timer);
    toast.textContent = message;
    toast.classList.add('visible');
    timer = setTimeout(() => toast.classList.remove('visible'), 1800);
  }
  function info(key) {
    if (!index) return null;
    if (index.sirbd[key]) return {root: 'sirbd', rel: index.sirbd[key]};
    if (index.files[key]) return {root: 'nas', rel: index.files[key]};
    if (/^texverse\/[^/]+\/[0-9a-f]{32}$/.test(key)) return null;
    return {root: 'nas', rel: 'blender_assets/' + key.replace('/_/', '/')};
  }
  function path(item) {
    const base = roots[item.root];
    return (base ? base + '/' : '') + item.rel;
  }
  function describe(item) {
    const status = item.root === 'sirbd' ? 'SIRBD · 历史记录，未确认当前可用性' :
      item.rel.includes('/.retired/') ? 'NAS · 历史归档' : 'NAS';
    return status + (roots[item.root] ? ' · 完整路径' : ' · 相对路径');
  }
  function open(item) {
    active = item;
    section.hidden = !item;
    dialog.querySelector('strong').textContent = item ? item.name : 'NAS 根目录';
    settings.open = !item;
    settings.querySelector('summary').hidden = !item;
    if (item) {
      dialog.querySelector('.path-label').textContent = describe(item);
      code.textContent = path(item);
      copy.textContent = roots[item.root] ? '复制完整路径' : '复制相对路径';
    }
    for (const key of fields) form.elements[key].value = roots[key];
    if (!dialog.open) dialog.showModal();
  }
  async function copyPath(item) {
    try {
      await navigator.clipboard.writeText(path(item));
      if (dialog.open) copy.textContent = '已复制';
      else notify(roots[item.root] ? '已复制完整路径' : '已复制相对路径');
    } catch {
      open(item);
      const selection = getSelection();
      selection.selectAllChildren(code);
      copy.textContent = '请手动复制已选路径';
    }
  }
  copy.onclick = () => copyPath(active);
  dialog.querySelector('.path-close').onclick = () => dialog.close();
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  function refresh() {
    for (const row of grid.querySelectorAll('[data-location]')) {
      const item = info(row.dataset.location);
      if (item) update(row, item);
    }
  }
  form.onsubmit = e => {
    e.preventDefault();
    for (const key of fields) {
      const field = form.elements[key];
      if (field.value.trim() && !clean(field.value)) {
        field.setCustomValidity('请填写以 / 开头的绝对路径');
        field.oninput = () => field.setCustomValidity('');
        field.reportValidity();
        return;
      }
    }
    for (const key of fields) roots[key] = clean(form.elements[key].value);
    roots.nas = roots.nas.replace(/\/blender_assets$/, '');
    remember();
    const hash = new URLSearchParams(location.hash.slice(1));
    for (const key of fields) hash.delete(key);
    history.replaceState(null, '', location.pathname + location.search + (hash.size ? '#' + hash : ''));
    refresh();
    if (active) open(active);
    else { dialog.close(); notify('已保存根目录'); }
  };
  window.addEventListener('hashchange', () => { init(); refresh(); });
  const config = document.createElement('button');
  config.className = 'path-config';
  config.textContent = 'NAS 根目录';
  config.onclick = () => open(null);
  meta.appendChild(config);
  function update(row, item) {
    const value = path(item);
    row.closest('.tile').dataset.nasPath = value;
    row.title = describe(item) + '\n' + value;
    row.lastElementChild.title = '复制' + (roots[item.root] ? '完整路径' : '相对路径') + '\n' + value;
  }
  function attach(tile, card) {
    const item = info(card.p);
    const name = card.n || card.p.split('/').pop();
    const row = document.createElement('div');
    row.className = 'asset-loc';
    tile.appendChild(row);
    if (!item) {
      const id = document.createElement('span');
      id.textContent = name;
      id.title = name;
      const note = document.createElement('span');
      note.textContent = index ? '仅预览' : '路径未载入';
      note.title = index ? '未找到对应的 NAS 模型文件' : '请刷新页面重试';
      row.append(id, note);
      return;
    }
    item.name = name;
    row.dataset.location = card.p;
    const show = document.createElement('button');
    show.className = 'asset-name';
    show.textContent = name;
    show.setAttribute('aria-label', '查看 ' + name + ' 的路径');
    show.onclick = () => open(item);
    const btn = document.createElement('button');
    btn.className = 'asset-copy';
    btn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.5" y="5.5" width="8.5" height="9" rx="1.6"/><path d="M10.5 3.5V3A1.5 1.5 0 0 0 9 1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h.5"/></svg>';
    btn.append(item.root === 'sirbd' ? '历史' : labels[item.root]);
    btn.setAttribute('aria-label', '复制 ' + name + ' 的' + labels[item.root] + '路径');
    btn.onclick = () => copyPath(item);
    row.append(show, btn);
    update(row, item);
  }
  window.assetPaths = {attach};
})();
