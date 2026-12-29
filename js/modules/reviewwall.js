/* ReviewWall business module — local-first testimonial wall / social proof builder.
   You type or paste real customer testimonials, pick a layout, and get a static embed
   you host yourself plus shareable card images. ReviewWall never scrapes or fetches
   reviews from anywhere: every entry is typed or pasted by you. Testimonials are
   collected from real customers; compensated reviews must be disclosed. */
export const MODULE = {
  id: 'reviewwall',
  title: 'Wall Builder',
  order: 40,
  async init(ctx) {
    const api = makeReviewWall(ctx);
    ctx.wall = api;
    return api;
  },
  render(el) {
    renderBuilder(el);
  }
};

/* ------------------------------------------------------------------ */
/* Theme packs and layouts. All self-built; no third-party testimonial */
/* widget styles or markup are reused.                                 */
const THEME_PACKS = [
  { id: 'light', label: 'Light', bg: '#ffffff', card: '#f7f8fb', ink: '#1f2937', accent: '#0f766e', mute: '#6b7280', line: '#e5e7eb' },
  { id: 'dark', label: 'Dark', bg: '#111827', card: '#1f2937', ink: '#f9fafb', accent: '#2dd4bf', mute: '#9ca3af', line: '#374151' },
  { id: 'teal', label: 'Teal', bg: '#f0fdfa', card: '#ffffff', ink: '#134e4a', accent: '#0f766e', mute: '#64748b', line: '#ccfbf1' },
  { id: 'coral', label: 'Coral', bg: '#fff7f5', card: '#ffffff', ink: '#7c2d12', accent: '#ea580c', mute: '#78716c', line: '#fed7aa' },
  { id: 'slate', label: 'Slate', bg: '#f8fafc', card: '#ffffff', ink: '#0f172a', accent: '#475569', mute: '#94a3b8', line: '#e2e8f0' },
  { id: 'violet', label: 'Violet', bg: '#faf5ff', card: '#ffffff', ink: '#4c1d95', accent: '#7c3aed', mute: '#8b5cf6', line: '#ddd6fe' }
];

const LAYOUTS = [
  { id: 'masonry', label: 'Masonry' },
  { id: 'grid', label: 'Grid' },
  { id: 'carousel', label: 'Carousel' }
];

const SHARE_STYLES = [
  { id: 'card', label: 'Single card' },
  { id: 'collage', label: 'Collage 2x2' },
  { id: 'banner', label: 'Banner list' }
];

/* Free tier: up to this many testimonials in an embedded wall. */
const FREE_EMBED_LIMIT = 20;

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stars(rating) {
  const n = Math.max(0, Math.min(5, Number(rating) || 0));
  let out = '';
  for (let i = 1; i <= 5; i++) out += '<span style="color:' + (i <= n ? 'inherit' : '#d1d5db') + ';">' + (i <= n ? '&#9733;' : '&#9734;') + '</span>';
  return out;
}

function themeById(id, custom) {
  if (custom) return custom;
  return THEME_PACKS.find((t) => t.id === id) || THEME_PACKS[0];
}

/* ------------------------------------------------------------------ */
/* API. ctx.db is the generic IndexedDB CRUD factory.                  */
function makeReviewWall(ctx) {
  const cfg = (ctx.config && ctx.config.reviewwall) || {};
  const api = {
    freeEmbedLimit: cfg.freeEmbedLimit || FREE_EMBED_LIMIT,
    /* Pro is read lazily from ctx.pro (boot initialises business modules before pro). */
    isPro: () => Boolean(ctx.pro && ctx.pro.isPro && ctx.pro.isPro()),
    async listReviews() { return ctx.db.getAll('reviews'); },
    async saveReview(rec) {
      const now = Date.now();
      const clean = Object.assign({}, rec, { updatedAt: now });
      if (rec.id) return ctx.db.update('reviews', rec.id, clean);
      clean.createdAt = now;
      return ctx.db.add('reviews', clean);
    },
    async removeReview(id) { return ctx.db.remove('reviews', id); },
    async saveWall(w) { return ctx.db.add('walls', Object.assign({}, w, { createdAt: Date.now() })); },
    async listWalls() { return ctx.db.getAll('walls'); }
  };
  ctx.wall = api;
  return api;
}

/* ------------------------------------------------------------------ */
/* Embed generation. Two outputs: a static HTML fragment you host      */
/* yourself, and an iframe srcdoc variant for a local sandboxed        */
/* preview. All styles are inline so the embed works on any host.      */
function buildEmbedHtml(reviews, layout, theme, opts) {
  const t = theme;
  const showBadge = !(opts && opts.noBadge);
  const cards = (reviews || []).map((r) => {
    const a = (r.author || 'Customer').trim() || 'Customer';
    const src = r.source ? '<div style="font-size:12px;color:' + t.mute + ';margin-top:8px;">' + esc(r.source) + '</div>' : '';
    return '<div style="background:' + t.card + ';border:1px solid ' + t.line + ';border-radius:12px;padding:18px;margin-bottom:14px;break-inside:avoid;box-sizing:border-box;">' +
      '<div style="color:' + t.accent + ';font-size:18px;letter-spacing:1px;margin-bottom:8px;">' + stars(r.rating) + '</div>' +
      '<p style="margin:0 0 12px;color:' + t.ink + ';font-size:14px;line-height:1.55;">' + esc(r.text) + '</p>' +
      '<div style="font-weight:700;color:' + t.ink + ';font-size:13px;">' + esc(a) + '</div>' +
      src +
      '</div>';
  }).join('');

  const badge = showBadge
    ? '<div style="text-align:center;font-size:11px;color:' + t.mute + ';padding-top:10px;">Powered by ReviewWall</div>'
    : '';

  let wrapStyle = '';
  if (layout === 'grid') {
    wrapStyle = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;';
  } else if (layout === 'carousel') {
    wrapStyle = 'display:flex;overflow-x:auto;gap:14px;padding-bottom:8px;';
  } else {
    wrapStyle = 'columns:3 260px;column-gap:14px;';
  }

  return '<div style="background:' + t.bg + ';padding:18px;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;">' +
    '<div style="' + wrapStyle + '">' + cards + '</div>' + badge + '</div>';
}

function embedSnippet(reviews, layout, theme, opts) {
  const t = theme;
  const css = '<style>' +
    '.rw-card{background:' + t.card + ';border:1px solid ' + t.line + ';border-radius:12px;padding:18px;margin-bottom:14px;break-inside:avoid;}' +
    '.rw-wrap{background:' + t.bg + ';padding:18px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;}' +
    (layout === 'grid' ? '.rw-wrap{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;}' : '') +
    (layout === 'carousel' ? '.rw-wrap{display:flex;overflow-x:auto;gap:14px;}' : '') +
    (layout === 'masonry' ? '.rw-wrap{columns:3 260px;column-gap:14px;}' : '') +
    '</style>';
  const body = (reviews || []).map((r) => {
    const a = (r.author || 'Customer').trim() || 'Customer';
    const src = r.source ? '<div style="font-size:12px;color:' + t.mute + ';margin-top:8px;">' + esc(r.source) + '</div>' : '';
    return '<div class="rw-card"><div style="color:' + t.accent + ';font-size:18px;letter-spacing:1px;margin-bottom:8px;">' + stars(r.rating) + '</div>' +
      '<p style="margin:0 0 12px;color:' + t.ink + ';font-size:14px;line-height:1.55;">' + esc(r.text) + '</p>' +
      '<div style="font-weight:700;color:' + t.ink + ';font-size:13px;">' + esc(a) + '</div>' + src + '</div>';
  }).join('');
  const badge = opts && opts.noBadge ? '' : '<div style="text-align:center;font-size:11px;color:' + t.mute + ';padding-top:10px;">Powered by ReviewWall</div>';
  return '<div class="rw-wrap">' + body + badge + '</div>';
}

function iframeDoc(reviews, layout, theme, opts) {
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>ReviewWall embed</title>' + '</head><body style="margin:0;">' +
    embedSnippet(reviews, layout, theme, opts) + '</body></html>';
}

/* ------------------------------------------------------------------ */
/* Share image rendering. Pure Canvas, no libraries.                   */
function drawRounded(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function wrapText(g, text, x, y, maxW, lineH, maxLines) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y);
      line = words[i];
      y += lineH;
      lines += 1;
      if (lines >= maxLines) return y;
    } else {
      line = test;
    }
  }
  if (line && lines < maxLines) g.fillText(line, x, y);
  return y + lineH;
}

function renderShare(reviews, style, theme) {
  const t = theme;
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const W = 1200;
  const list = (reviews || []).slice(0, style === 'collage' ? 4 : style === 'banner' ? 3 : 1);
  if (style === 'collage') {
    canvas.width = W; canvas.height = 800;
    g.fillStyle = t.bg; g.fillRect(0, 0, W, 800);
    const pad = 40, gap = 24;
    const cw = (W - pad * 2 - gap) / 2;
    const ch = (800 - pad * 2 - gap) / 2;
    list.forEach((r, i) => {
      const cx = pad + (i % 2) * (cw + gap);
      const cy = pad + Math.floor(i / 2) * (ch + gap);
      drawRounded(g, cx, cy, cw, ch, 16);
      g.fillStyle = t.card; g.fill();
      g.strokeStyle = t.line; g.stroke();
      g.fillStyle = t.accent; g.font = '700 34px Arial'; g.textBaseline = 'top';
      g.fillText('★★★★★'.slice(0, Math.max(0, Math.min(5, Math.round(Number(r.rating) || 0)))), cx + 24, cy + 24);
      g.fillStyle = t.ink; g.font = '400 20px Arial';
      wrapText(g, r.text, cx + 24, cy + 78, cw - 48, 30, 8);
      g.fillStyle = t.ink; g.font = '700 22px Arial';
      g.fillText((r.author || 'Customer').slice(0, 40), cx + 24, cy + ch - 46);
    });
  } else if (style === 'banner') {
    canvas.width = W; canvas.height = 480;
    g.fillStyle = t.bg; g.fillRect(0, 0, W, 480);
    const pad = 48, gap = 20;
    const ch = 120;
    list.forEach((r, i) => {
      const cy = pad + i * (ch + gap);
      drawRounded(g, pad, cy, W - pad * 2, ch, 14);
      g.fillStyle = t.card; g.fill();
      g.strokeStyle = t.line; g.stroke();
      g.fillStyle = t.accent; g.font = '700 24px Arial'; g.textBaseline = 'top';
      g.fillText('★', pad + 24, cy + 20);
      g.fillStyle = t.ink; g.font = '400 20px Arial';
      wrapText(g, r.text, pad + 60, cy + 22, W - pad * 2 - 90, 28, 3);
      g.fillStyle = t.ink; g.font = '700 20px Arial';
      g.fillText((r.author || 'Customer').slice(0, 40), pad + 60, cy + ch - 38);
    });
  } else {
    const r = list[0] || {};
    canvas.width = W; canvas.height = 630;
    g.fillStyle = t.bg; g.fillRect(0, 0, W, 630);
    drawRounded(g, 60, 60, W - 120, 510, 20);
    g.fillStyle = t.card; g.fill();
    g.strokeStyle = t.line; g.stroke();
    g.fillStyle = t.accent; g.font = '700 44px Arial'; g.textBaseline = 'top';
    g.fillText('★★★★★', 100, 100);
    g.fillStyle = t.ink; g.font = '400 30px Arial';
    wrapText(g, r.text, 100, 190, W - 200, 46, 8);
    g.fillStyle = t.ink; g.font = '700 34px Arial';
    g.fillText((r.author || 'Customer').slice(0, 50), 100, 500);
    g.fillStyle = t.mute; g.font = '400 24px Arial';
    g.fillText((r.source || '').slice(0, 80), 100, 545);
  }
  return canvas.toDataURL('image/png');
}

/* ------------------------------------------------------------------ */
/* CSV helpers.                                                        */
function toCsv(reviews) {
  const head = ['author', 'rating', 'text', 'source', 'date'];
  const rows = [head.join(',')];
  (reviews || []).forEach((r) => {
    rows.push([r.author, r.rating, r.text, r.source, r.date].map((v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(','));
  });
  return rows.join('\n');
}

function parseCsv(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const out = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((p) => p.replace(/^"|"$/g, '').replace(/""/g, '"').trim());
    out.push({ author: parts[0] || '', rating: Number(parts[1]) || 5, text: parts[2] || '', source: parts[3] || '', date: parts[4] || '' });
  }
  return out.filter((r) => r.text || r.author);
}

function download(name, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ------------------------------------------------------------------ */
/* UI.                                                                */
function renderBuilder(el) {
  const app = el.__api;
  const cfg = el.__cfg || {};
  let reviews = [];
  let layout = 'masonry';
  let themeId = 'light';
  let customTheme = null;

  el.innerHTML =
    '<div class="panel">' +
      '<div class="grid2">' +
        '<div class="add-form">' +
          '<h2>Add a testimonial</h2>' +
          '<p class="muted small">Type or paste a real customer testimonial. ReviewWall never scrapes or fetches reviews.</p>' +
          '<div class="grid2">' +
            '<label><span>Name</span><input data-x="author" placeholder="Customer name" /></label>' +
            '<label><span>Rating</span><select data-x="rating"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select></label>' +
          '</div>' +
          '<label><span>Testimonial</span><textarea data-x="text" rows="4" placeholder="What did the customer say?"></textarea></label>' +
          '<div class="grid2">' +
            '<label><span>Source (optional)</span><input data-x="source" placeholder="e.g. Gmail, product review, interview" /></label>' +
            '<label><span>Date (optional)</span><input data-x="date" type="date" /></label>' +
          '</div>' +
          '<div class="row"><button class="primary" data-x="add">Add testimonial</button>' +
          '<label class="inline" style="margin-left:12px;"><input data-x="importFile" type="file" accept=".csv,.json" /> Import CSV/JSON</label></div>' +
        '</div>' +
        '<div>' +
          '<h2>Your wall</h2>' +
          '<div class="row" style="margin-bottom:10px;">' +
            '<label class="inline"><span style="margin-right:6px;">Layout</span>' +
              '<select data-x="layout" style="width:auto;">' + LAYOUTS.map((l) => '<option value="' + l.id + '">' + l.label + '</option>').join('') + '</select></label>' +
            '<label class="inline" style="margin-left:12px;"><span style="margin-right:6px;">Theme</span>' +
              '<select data-x="theme" style="width:auto;">' + THEME_PACKS.map((t) => '<option value="' + t.id + '">' + t.label + '</option>').join('') + '</select></label>' +
          '</div>' +
          '<div data-x="list" class="wall-list"></div>' +
          '<p class="muted small" data-x="count"></p>' +
        '</div>' +
      '</div>' +
      '<hr />' +
      '<div class="grid2">' +
        '<div>' +
          '<h2>Embed</h2>' +
          '<p class="muted small">Generate a static embed you host yourself (GitHub Pages or any static host). Free tier: up to ' + app.freeEmbedLimit + ' testimonials.</p>' +
          '<div class="row"><button class="primary" data-x="embed">Generate embed</button>' +
          '<button class="ghost" data-x="copyEmbed">Copy code</button></div>' +
          '<pre data-x="embedOut" style="display:none;"></pre>' +
        '</div>' +
        '<div>' +
          '<h2>Share image</h2>' +
          '<p class="muted small">Render a PNG card or collage of your testimonials, right in your browser.</p>' +
          '<div class="row"><label class="inline"><span style="margin-right:6px;">Style</span>' +
            '<select data-x="shareStyle" style="width:auto;">' + SHARE_STYLES.map((s) => '<option value="' + s.id + '">' + s.label + '</option>').join('') + '</select></label>' +
          '<button class="ghost" data-x="share">Render PNG</button></div>' +
          '<div data-x="shareOut"></div>' +
        '</div>' +
      '</div>' +
      '<hr />' +
      '<div class="row">' +
        '<button class="ghost" data-x="exportJson">Export JSON</button>' +
        '<button class="ghost" data-x="exportCsv">Export CSV</button>' +
        '<button class="ghost" data-x="exportAll">Export all (Pro)</button>' +
      '</div>' +
      '<p class="muted small" data-x="proNote"></p>' +
    '</div>';

  const q = (x) => el.querySelector('[data-x="' + x + '"]');

  function currentTheme() { return themeById(themeId, customTheme); }

  function isPro() { return app.isPro(); }

  function showProNote() {
    const note = q('proNote');
    if (isPro()) { note.textContent = 'Pro is active: unlimited testimonials, no badge, custom theme, all theme packs, bulk export.'; }
    else { note.textContent = 'Free tier: up to ' + app.freeEmbedLimit + ' testimonials embedded, badge shown, core templates. Pro is a one-time $' + (app.price || '79') + ' for unlimited everything.'; }
  }

  function renderList() {
    const list = q('list');
    list.innerHTML = '';
    reviews.forEach((r, i) => {
      const item = document.createElement('div');
      item.className = 'item';
      item.innerHTML =
        '<div><strong>' + esc(r.author || 'Customer') + '</strong> <span class="badge">' + stars(r.rating) + '</span></div>' +
        '<p>' + esc(r.text) + '</p>' +
        '<div class="small muted">' + esc(r.source || '') + (r.date ? ' &middot; ' + esc(r.date) : '') + '</div>' +
        '<div class="grow"></div>' +
        '<button class="btn-inline" data-i="' + i + '" data-act="edit">Edit</button>' +
        '<button class="btn-inline danger" data-i="' + i + '" data-act="del">Delete</button>';
      item.querySelector('[data-act="del"]').addEventListener('click', async () => {
        await app.removeReview(r.id);
        reviews.splice(i, 1);
        renderList();
      });
      item.querySelector('[data-act="edit"]').addEventListener('click', () => {
        q('author').value = r.author || '';
        q('rating').value = String(r.rating || 5);
        q('text').value = r.text || '';
        q('source').value = r.source || '';
        q('date').value = r.date || '';
        q('add').textContent = 'Save changes';
        q('add').dataset.editId = r.id;
      });
      list.appendChild(item);
    });
    q('count').textContent = reviews.length + ' testimonial' + (reviews.length === 1 ? '' : 's') + (isPro() ? '' : ' (free embed limit ' + app.freeEmbedLimit + ')');
    showProNote();
  }

  q('add').addEventListener('click', async () => {
    const rec = {
      id: q('add').dataset.editId || null,
      author: q('author').value.trim(),
      rating: Number(q('rating').value) || 5,
      text: q('text').value.trim(),
      source: q('source').value.trim(),
      date: q('date').value
    };
    if (!rec.text) { q('count').textContent = 'Add a testimonial text first.'; return; }
    const saved = await app.saveReview(rec);
    if (rec.id) {
      const idx = reviews.findIndex((r) => r.id === rec.id);
      if (idx >= 0) reviews[idx] = Object.assign({}, reviews[idx], rec);
    } else {
      reviews.push(Object.assign({}, rec, { id: saved }));
    }
    q('add').textContent = 'Add testimonial';
    delete q('add').dataset.editId;
    q('author').value = ''; q('text').value = ''; q('source').value = ''; q('date').value = '';
    renderList();
  });

  q('importFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const text = await file.text();
    let rows = [];
    try {
      rows = file.name.toLowerCase().endsWith('.json') ? JSON.parse(text) : parseCsv(text);
    } catch (err) { q('count').textContent = 'Import failed: invalid file.'; return; }
    for (const r of rows) {
      const saved = await app.saveReview({ author: r.author, rating: Number(r.rating) || 5, text: r.text, source: r.source, date: r.date });
      reviews.push(Object.assign({}, r, { id: saved }));
    }
    e.target.value = '';
    renderList();
  });

  q('layout').addEventListener('change', () => { layout = q('layout').value; });
  q('theme').addEventListener('change', () => { themeId = q('theme').value; });

  q('embed').addEventListener('click', () => {
    const allowed = isPro() ? reviews : reviews.slice(0, app.freeEmbedLimit);
    if (!allowed.length) { q('embedOut').textContent = 'Add testimonials first.'; q('embedOut').style.display = 'block'; return; }
    const theme = currentTheme();
    const noBadge = isPro();
    const fragment = embedSnippet(allowed, layout, theme, { noBadge });
    const doc = iframeDoc(allowed, layout, theme, { noBadge });
    q('embedOut').textContent = 'Static fragment (paste into your host page):\n' + fragment + '\n\nIframe srcdoc (sandboxed local preview):\n<iframe sandbox="allow-same-origin" srcdoc="' + esc(doc).replace(/"/g, '&quot;') + '" width="100%" height="420" style="border:0;"></iframe>\n\nHost the static fragment on GitHub Pages or any static host; no ReviewWall server is involved.';
    q('embedOut').style.display = 'block';
  });

  q('copyEmbed').addEventListener('click', async () => {
    const out = q('embedOut').textContent;
    if (!out || out.indexOf('Static fragment') < 0) { q('embedOut').textContent = 'Generate an embed first.'; q('embedOut').style.display = 'block'; return; }
    try { await navigator.clipboard.writeText(out); q('embedOut').textContent = 'Copied to clipboard.'; }
    catch (err) { q('embedOut').textContent = 'Copy blocked by browser. Select and copy manually.'; }
    q('embedOut').style.display = 'block';
  });

  q('share').addEventListener('click', () => {
    if (!reviews.length) { q('shareOut').innerHTML = '<p class="muted small">Add testimonials first.</p>'; return; }
    const theme = currentTheme();
    const style = q('shareStyle').value;
    const dataUrl = renderShare(reviews, style, theme);
    q('shareOut').innerHTML = '<img src="' + dataUrl + '" alt="Testimonial share image" style="max-width:100%;border:1px solid var(--line);border-radius:10px;margin-top:10px;" />' +
      '<div class="row" style="margin-top:8px;"><button class="ghost" data-x="dlShare">Download PNG</button></div>';
    q('shareOut').querySelector('[data-x="dlShare"]').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'reviewwall-' + style + '.png';
      a.click();
    });
  });

  q('exportJson').addEventListener('click', () => download('reviewwall-reviews.json', JSON.stringify(reviews, null, 2), 'application/json'));
  q('exportCsv').addEventListener('click', () => download('reviewwall-reviews.csv', toCsv(reviews), 'text/csv'));
  q('exportAll').addEventListener('click', () => {
    if (!isPro()) { q('proNote').textContent = 'Bulk export is a Pro feature. Upgrade to Pro to export the full embed package.'; return; }
    download('reviewwall-all.json', JSON.stringify({ reviews, layout, theme: themeId }, null, 2), 'application/json');
    download('reviewwall-embed.html', embedSnippet(reviews, layout, currentTheme(), { noBadge: true }), 'text/html');
  });

  app.listReviews().then((rows) => { reviews = rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); renderList(); });
}
