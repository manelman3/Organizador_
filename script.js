'use strict';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const KEY = 'organizador.v1';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];
const DIAS = [
  'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira',
  'Quinta-feira', 'Sexta-feira', 'Sábado'
];
const FQ = {
  once: 'Uma única vez',
  daily: 'Todos os dias',
  weekly: 'Toda semana',
  biweekly: 'A cada 15 dias',
  monthly: 'Todo mês',
  yearly: 'Todo ano',
  workdays: 'Dias úteis',
  weekend: 'Finais de semana'
};

const PALETTE = [
  { label: 'Azul', value: '#1d6fb8' },
  { label: 'Verde', value: '#1f8a52' },
  { label: 'Roxo', value: '#6b4cc2' },
  { label: 'Vermelho', value: '#c93b3b' },
  { label: 'Rosa', value: '#c74375' },
  { label: 'Laranja suave', value: '#c97424' },
  { label: 'Ciano', value: '#1b8a99' },
  { label: 'Grafite', value: '#566578' }
];

const DEFAULT_FIN_CATS_OUT = [
  'Alimentação', 'Academia', 'Transporte', 'Moradia', 'Saúde',
  'Educação', 'Lazer', 'Compras', 'Assinaturas', 'Contas',
  'Internet', 'Telefone', 'Vestuário', 'Viagens', 'Presentes',
  'Pets', 'Impostos', 'Outros'
];

const DEFAULT_FIN_CATS_IN = [
  'Salário', 'Renda extra', 'Serviços', 'Reembolso',
  'Investimentos', 'Presentes recebidos', 'Outros'
];

const PAYMENT_METHODS = [
  'Pix', 'Cartão de crédito', 'Cartão de débito',
  'Dinheiro', 'Transferência bancária', 'Boleto', 'Outro'
];

const DEF = {
  tasks: [],
  rec: [],
  recDone: {},
  projects: [],
  notes: [],
  recipes: {
    folders: []
  },
  goals: [],
  cats: ['Pessoal', 'Estudos', 'Trabalho', 'Casa', 'Saúde'],
  custom: [],
  gym: {
    groups: [],
    progress: {}
  },
  projTree: [],
  finance: {
    transactions: [],
    categories: {
      in: [...DEFAULT_FIN_CATS_IN],
      out: [...DEFAULT_FIN_CATS_OUT]
    },
    closedMonths: {}
  },
  prefs: {
    tab: 'diario',
    theme: 'light',
    notif: { on: false, time: '08:00', last: '', shortcutName: 'Criar alarme' }
  }
};

const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const utc = s => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const dayDiff = (a, b) => Math.round((utc(a) - utc(b)) / 864e5);
const dim = (y, m) => new Date(y, m + 1, 0).getDate();
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const br = s => s ? s.split('-').reverse().join('/') : '';
const fmt = s => { const d = parse(s); return `${d.getDate()} de ${MESES[d.getMonth()].toLowerCase()}`; };
const stamp = x => new Date(x).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const chips = a => a.filter(Boolean).map(x => `<span class="chip">${esc(x)}</span>`).join('');
const moneyBR = cents => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const slugify = s => String(s || 'item').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';

let db = load();
let today = iso(new Date());
let sel = today;
let view = parse(today);
view.setDate(1);
let spc = {};

// Estados de navegação
let gymView = { type: 'home' };
let gymDate = today;

let projView = { type: 'home', projectId: null, folderPath: [] };
let projFilter = 'all';
let projSearch = '';

let recView = { type: 'home', folderId: null, recipeId: null };
let recSaveTimer = null;

let finMonth = today.slice(0, 7);
let finFilters = { type: 'all', category: 'all', payment: 'all' };
let mcEditType = 'out';

let confirmFn = null;
let pendingExercisePhoto = null;
let pendingGoalPhoto = null;
let pendingImportData = null;

/* ==========================================================================
   Persistência e Migração Segura
   ========================================================================== */
function migrateData(raw) {
  const base = structuredClone(DEF);
  const data = {
    ...base,
    ...raw,
    prefs: {
      ...base.prefs,
      ...(raw.prefs || {}),
      notif: { ...base.prefs.notif, ...(raw.prefs?.notif || {}) }
    }
  };

  if (!Array.isArray(data.tasks)) data.tasks = [];
  if (!Array.isArray(data.rec)) data.rec = [];
  if (!data.recDone || typeof data.recDone !== 'object') data.recDone = {};
  if (!Array.isArray(data.notes)) data.notes = [];
  if (!Array.isArray(data.cats)) data.cats = [...DEF.cats];
  if (!Array.isArray(data.custom)) data.custom = [];
  if (!data.recipes || typeof data.recipes !== 'object') data.recipes = { folders: [] };
  if (!Array.isArray(data.recipes.folders)) data.recipes.folders = [];
  if (!Array.isArray(data.goals)) data.goals = [];

  if (!Array.isArray(data.projTree)) data.projTree = [];
  if (!data.gym || typeof data.gym !== 'object') data.gym = { groups: [], progress: {} };
  if (!Array.isArray(data.gym.groups)) data.gym.groups = [];
  if (!data.gym.progress || typeof data.gym.progress !== 'object') data.gym.progress = {};

  if (!data.finance || typeof data.finance !== 'object') data.finance = structuredClone(DEF.finance);
  if (!Array.isArray(data.finance.transactions)) data.finance.transactions = [];
  if (!data.finance.categories || typeof data.finance.categories !== 'object') {
    data.finance.categories = { in: [...DEFAULT_FIN_CATS_IN], out: [...DEFAULT_FIN_CATS_OUT] };
  }
  if (!data.finance.closedMonths || typeof data.finance.closedMonths !== 'object') data.finance.closedMonths = {};

  return data;
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return migrateData(raw);
  } catch {
    return structuredClone(DEF);
  }
}

function save(skipRender = false) {
  spc = {};
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    toast('Não foi possível salvar os dados (armazenamento cheio)');
  }
  if (!skipRender) render();
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 2600);
}

function parseBRLToCents(str, allowZero = false) {
  const cleaned = String(str ?? '').replace(/[^\d,.-]/g, '').trim();
  if (!cleaned) return allowZero ? 0 : NaN;
  const normalized = cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned;
  const num = Number(normalized);
  if (!Number.isFinite(num)) return NaN;
  if (allowZero ? num < 0 : num <= 0) return NaN;
  return Math.round(num * 100);
}

/* ==========================================================================
   Parser inteligente de receitas (Meta AI / ChatGPT)
   ========================================================================== */
function parseImportedRecipeText(rawText) {
  const text = String(rawText || '').trim();
  let title = '';
  let folderName = '';
  let body = text;

  const titleMatch = text.match(/^(?:\*\*)?T[ÍI]TULO(?:\*\*)?\s*:\s*(.+)$/im);
  if (titleMatch) title = titleMatch[1].trim();

  const folderMatch = text.match(/^(?:\*\*)?PASTA(?:\*\*)?\s*:\s*(.+)$/im);
  if (folderMatch) folderName = folderMatch[1].trim();

  if (!title) {
    const firstLine = text.split(/\r?\n/).map(l => l.trim()).find(Boolean) || 'Receita importada';
    title = firstLine.replace(/^#+\s*/, '').slice(0, 80);
  }

  // Formata suavemente se vier com TÍTULO / PASTA no topo
  body = text
    .replace(/^(?:\*\*)?T[ÍI]TULO(?:\*\*)?\s*:\s*.+\r?\n?/im, '')
    .replace(/^(?:\*\*)?PASTA(?:\*\*)?\s*:\s*.+\r?\n?/im, '')
    .trim();

  if (!body) body = text;
  return { title, folderName, body };
}

function findOrCreateRecipeFolderByName(name) {
  const clean = (name || '').trim() || 'Geral';
  let folder = db.recipes.folders.find(f => f.name.toLowerCase() === clean.toLowerCase());
  if (!folder) {
    folder = { id: uid('rf'), name: clean, desc: '', recipes: [] };
    db.recipes.folders.push(folder);
  }
  return folder;
}

function handleIncomingUrlImport() {
  const params = new URLSearchParams(window.location.search);
  const imp = params.get('import');
  if (params.get('tab')) db.prefs.tab = params.get('tab');
  if (!imp) return;

  const parsed = parseImportedRecipeText(imp);
  const folder = findOrCreateRecipeFolderByName(parsed.folderName || 'Importadas');
  const now = new Date().toISOString();
  const recipe = {
    id: uid('rcp'),
    title: parsed.title,
    text: parsed.body,
    createdAt: now,
    updatedAt: now
  };
  folder.recipes.push(recipe);
  db.prefs.tab = 'receitas';
  recView = { type: 'recipe', folderId: folder.id, recipeId: recipe.id };
  save(true);
  // Limpa query string para não reimportar ao atualizar
  history.replaceState({}, '', window.location.pathname);
  toast(`Receita "${recipe.title}" importada em ${folder.name}!`);
}

/* ==========================================================================
   Seção: RECEITAS (Pastas + Página de Escrita Livre + Auto-Save)
   ========================================================================== */
function renderReceitas() {
  const pane = $('#receitas');
  if (!pane) return;

  if (recView.type === 'recipe' && recView.folderId && recView.recipeId) {
    const folder = db.recipes.folders.find(f => f.id === recView.folderId);
    const recipe = folder?.recipes.find(r => r.id === recView.recipeId);
    if (!folder || !recipe) {
      recView = { type: 'home', folderId: null, recipeId: null };
      return renderReceitas();
    }

    const len = (recipe.text || '').length;
    const words = (recipe.text || '').trim() ? recipe.text.trim().split(/\s+/).length : 0;

    pane.innerHTML = `
      <div class="breadcrumb">
        <button type="button" class="bc-item" data-rec-nav="home">Receitas</button>
        <span class="bc-sep">/</span>
        <button type="button" class="bc-item" data-rec-nav="folder" data-rf-id="${esc(folder.id)}">${esc(folder.name)}</button>
        <span class="bc-sep">/</span>
        <span class="bc-item current">${esc(recipe.title || 'Sem título')}</span>
      </div>

      <div class="recipe-editor-card">
        <input type="text" id="recTitleInput" class="recipe-title-input" value="${esc(recipe.title || '')}" placeholder="Título da receita">
        <textarea id="recBodyInput" class="recipe-textarea" placeholder="Escreva aqui os materiais/ingredientes, quantidades, passo a passo e observações…">${esc(recipe.text || '')}</textarea>
        <div class="modal-foot spread">
          <div>
            <span id="recSaveState" class="autosave-badge saved">Salvo</span>
            <span id="recCharCount" class="muted" style="margin-left:10px">${len.toLocaleString('pt-BR')} caracteres · ${words.toLocaleString('pt-BR')} palavras</span>
          </div>
          <div class="tools">
            <button type="button" class="ghost sm" data-rec-nav="folder" data-rf-id="${esc(folder.id)}">Voltar para pasta</button>
            <button type="button" class="ghost sm danger" data-rcp-del="${esc(recipe.id)}" data-rf-id="${esc(folder.id)}">Excluir receita</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (recView.type === 'folder' && recView.folderId) {
    const folder = db.recipes.folders.find(f => f.id === recView.folderId);
    if (!folder) {
      recView = { type: 'home', folderId: null, recipeId: null };
      return renderReceitas();
    }

    pane.innerHTML = `
      <div class="breadcrumb">
        <button type="button" class="bc-item" data-rec-nav="home">Receitas</button>
        <span class="bc-sep">/</span>
        <span class="bc-item current">${esc(folder.name)}</span>
      </div>
      <div class="dayhead">
        <div>
          <h2>${esc(folder.name)}</h2>
          <span class="muted">${folder.desc ? esc(folder.desc) + ' · ' : ''}${folder.recipes.length} receita(s)</span>
        </div>
        <div class="tools">
          <button type="button" class="ghost sm" data-rf-edit="${esc(folder.id)}">Renomear / Editar pasta</button>
          <button type="button" class="ghost sm" data-rec-import="${esc(folder.id)}">Colar da IA</button>
          <button type="button" class="primary" data-rcp-new="${esc(folder.id)}">+ Nova receita</button>
        </div>
      </div>

      ${folder.recipes.length ? `
        <ul class="list">
          ${folder.recipes.map(r => `
            <li class="task note" style="--c:var(--amber)">
              <button type="button" class="nbody" data-rcp-open="${esc(r.id)}" data-rf-id="${esc(folder.id)}">
                <strong>${esc(r.title || 'Sem título')}</strong>
                ${r.text ? `<span class="pv">${esc(r.text.slice(0, 320))}</span>` : ''}
                <span>${chips([
                  (r.text || '').length.toLocaleString('pt-BR') + ' caracteres',
                  r.updatedAt ? 'Atualizada em ' + stamp(r.updatedAt) : ''
                ])}</span>
              </button>
              <button type="button" class="ic del" data-rcp-del="${esc(r.id)}" data-rf-id="${esc(folder.id)}" title="Excluir receita">🗑</button>
            </li>
          `).join('')}
        </ul>
      ` : '<div class="empty">Nenhuma receita nesta pasta ainda. Clique em "+ Nova receita" ou em "Colar da IA".</div>'}
    `;
    return;
  }

  // Home de Receitas (Pastas)
  pane.innerHTML = `
    <div class="dayhead">
      <div>
        <h2>Receitas</h2>
        <span class="muted">Organize suas receitas em pastas e escreva livremente cada uma</span>
      </div>
      <div class="tools">
        <button type="button" class="ghost" data-rec-import="">Colar da IA (Meta/ChatGPT)</button>
        <button type="button" class="primary" data-rf-new>+ Criar pasta</button>
      </div>
    </div>

    ${db.recipes.folders.length ? `
      <div class="folder-grid">
        ${db.recipes.folders.map((f, idx) => {
          const color = PALETTE[(idx + 5) % PALETTE.length].value;
          return `<div class="folder-card" style="--accent:${color}" data-rf-open="${esc(f.id)}" role="button" tabindex="0">
            <div class="fc-top">
              <div class="fc-icon">📁</div>
              <div class="tools">
                <button type="button" class="ic" data-rf-edit="${esc(f.id)}" title="Editar pasta" aria-label="Editar pasta">✎</button>
              </div>
            </div>
            <div class="fc-title">${esc(f.name)}</div>
            ${f.desc ? `<div class="fc-desc">${esc(f.desc)}</div>` : ''}
            <div class="fc-meta">${f.recipes.length} receita(s)</div>
          </div>`;
        }).join('')}
      </div>
    ` : '<div class="empty">Nenhuma pasta de receitas criada ainda. Clique em "+ Criar pasta" para começar.</div>'}
  `;
}

function openRecFolderModal(folderId = null) {
  const f = $('#fRecFolder');
  f.reset();
  const folder = folderId ? db.recipes.folders.find(x => x.id === folderId) : null;
  f.dataset.edit = folder ? folder.id : '';
  $('#rfModalTitle').textContent = folder ? 'Editar pasta de receitas' : 'Nova pasta de receitas';
  f.name.value = folder?.name || '';
  f.desc.value = folder?.desc || '';
  $('#bDelRecFolder').hidden = !folder;
  $('#dRecFolder').showModal();
  f.name.focus();
}

$('#fRecFolder').onsubmit = e => {
  e.preventDefault();
  const f = e.target;
  const id = f.dataset.edit;
  const name = f.name.value.trim();
  if (!name) return;
  if (id) {
    const folder = db.recipes.folders.find(x => x.id === id);
    if (folder) {
      folder.name = name;
      folder.desc = f.desc.value.trim();
    }
    toast('Pasta atualizada');
  } else {
    db.recipes.folders.push({ id: uid('rf'), name, desc: f.desc.value.trim(), recipes: [] });
    toast('Pasta criada');
  }
  $('#dRecFolder').close();
  save();
};

$('#bDelRecFolder').onclick = () => {
  const id = $('#fRecFolder').dataset.edit;
  const folder = db.recipes.folders.find(x => x.id === id);
  if (!folder) return;
  $('#dRecFolder').close();
  openConfirm('Excluir pasta de receitas?', `A pasta "${folder.name}" e todas as ${folder.recipes.length} receita(s) dentro dela serão apagadas.`, () => {
    db.recipes.folders = db.recipes.folders.filter(x => x.id !== id);
    if (recView.folderId === id) recView = { type: 'home', folderId: null, recipeId: null };
    save();
    toast('Pasta excluída');
  });
};

function openRecImportModal(defaultFolderId = '') {
  const f = $('#fRecImport');
  f.reset();
  const selEl = $('#riFolderSelect');
  selEl.innerHTML =
    db.recipes.folders.map(fl => `<option value="${esc(fl.id)}">${esc(fl.name)}</option>`).join('') +
    '<option value="__auto">+ Usar pasta indicada pela IA (ou Geral)</option>';
  if (defaultFolderId && db.recipes.folders.some(fl => fl.id === defaultFolderId)) {
    selEl.value = defaultFolderId;
  } else {
    selEl.value = '__auto';
  }
  $('#dRecImport').showModal();
  f.raw.focus();
}

$('#fRecImport').onsubmit = e => {
  e.preventDefault();
  const f = e.target;
  const parsed = parseImportedRecipeText(f.raw.value);
  let folder;
  if (f.folderId.value && f.folderId.value !== '__auto') {
    folder = db.recipes.folders.find(fl => fl.id === f.folderId.value);
  }
  if (!folder) folder = findOrCreateRecipeFolderByName(parsed.folderName || 'Geral');

  const now = new Date().toISOString();
  const recipe = {
    id: uid('rcp'),
    title: parsed.title,
    text: parsed.body,
    createdAt: now,
    updatedAt: now
  };
  folder.recipes.push(recipe);
  recView = { type: 'recipe', folderId: folder.id, recipeId: recipe.id };
  $('#dRecImport').close();
  save();
  toast('Receita importada com sucesso');
};

function scheduleRecipeAutoSave() {
  const folder = db.recipes.folders.find(f => f.id === recView.folderId);
  const recipe = folder?.recipes.find(r => r.id === recView.recipeId);
  if (!recipe) return;

  const titleEl = $('#recTitleInput');
  const bodyEl = $('#recBodyInput');
  const stateEl = $('#recSaveState');
  const countEl = $('#recCharCount');

  if (stateEl) { stateEl.textContent = 'Salvando…'; stateEl.classList.remove('saved'); }
  const txt = bodyEl?.value || '';
  const words = txt.trim() ? txt.trim().split(/\s+/).length : 0;
  if (countEl) countEl.textContent = `${txt.length.toLocaleString('pt-BR')} caracteres · ${words.toLocaleString('pt-BR')} palavras`;

  clearTimeout(recSaveTimer);
  recSaveTimer = setTimeout(() => {
    recipe.title = titleEl?.value || '';
    recipe.text = txt;
    recipe.updatedAt = new Date().toISOString();
    save(true);
    if (stateEl) { stateEl.textContent = 'Salvo'; stateEl.classList.add('saved'); }
  }, 300);
}

/* ==========================================================================
   Seção: METAS (Cofrinho / Wishlist com Foto, Link, Preço, % e Prioridade)
   ========================================================================== */
const PRI_WEIGHT = { high: 0, medium: 1, low: 2 };
const PRI_LABEL = { high: 'Alta', medium: 'Média', low: 'Baixa' };

function sortGoalsByPriority(list) {
  return [...list].sort((a, b) => {
    const wa = PRI_WEIGHT[a.priority] ?? 1;
    const wb = PRI_WEIGHT[b.priority] ?? 1;
    if (wa !== wb) return wa - wb;
    return (a.order ?? 0) - (b.order ?? 0);
  });
}

function renderMetas() {
  const pane = $('#metas');
  if (!pane) return;

  const sorted = sortGoalsByPriority(db.goals);
  const totalTarget = sorted.reduce((acc, g) => acc + (g.targetCents || 0), 0);
  const totalSaved = sorted.reduce((acc, g) => acc + (g.savedCents || 0), 0);
  const totalPct = totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;

  pane.innerHTML = `
    <div class="dayhead">
      <div>
        <h2>Metas</h2>
        <span class="muted">Seu cofrinho de objetivos: adicione foto, link, preço, guarde valores e ordene por prioridade</span>
      </div>
      <button type="button" class="primary" data-goal-new>+ Nova meta</button>
    </div>

    ${sorted.length ? `
      <div class="stats" style="grid-template-columns:repeat(3,1fr)">
        <div><b>${moneyBR(totalSaved)}</b><span>Total guardado</span></div>
        <div><b>${moneyBR(totalTarget)}</b><span>Total das metas</span></div>
        <div><b>${totalPct}%</b><span>Progresso geral</span></div>
        <div class="bar ${totalPct >= 100 ? 'done' : ''}"><i style="width:${totalPct}%"></i></div>
      </div>

      <div class="goals-grid">
        ${sorted.map((g, idx) => {
          const target = Math.max(1, g.targetCents || 0);
          const saved = Math.max(0, g.savedCents || 0);
          const pct = Math.min(100, Math.round((saved / target) * 100));
          const remaining = Math.max(0, target - saved);
          const pri = g.priority || 'medium';
          return `<article class="goal-card pri-${esc(pri)}">
            ${g.photo ? `<img class="goal-photo" src="${esc(g.photo)}" alt="${esc(g.name)}" data-lightbox="${esc(g.photo)}">` : ''}
            <div class="goal-body">
              <div class="goal-top">
                <h3 class="goal-title">${esc(g.name)}</h3>
                <span class="pri-badge ${esc(pri)}">${PRI_LABEL[pri] || 'Média'}</span>
              </div>
              <div class="goal-values">
                <strong>${moneyBR(saved)}</strong>
                <span class="muted">de ${moneyBR(target)}</span>
              </div>
              <div class="goal-pct-row">
                <div class="bar ${pct >= 100 ? 'done' : ''}"><i style="width:${pct}%"></i></div>
                <b>${pct}%</b>
              </div>
              <div class="muted">${remaining > 0 ? `Faltam ${moneyBR(remaining)}` : 'Meta atingida! 🎉'}</div>
              ${g.notes ? `<div class="muted">${esc(g.notes)}</div>` : ''}
              ${g.link ? `<a class="goal-link" href="${esc(g.link)}" target="_blank" rel="noopener noreferrer">Abrir link do produto ↗</a>` : ''}
              <div class="goal-footer">
                <div class="tools">
                  <button type="button" class="primary sm" data-goal-vault="${esc(g.id)}">± Cofre</button>
                </div>
                <div class="tools">
                  <button type="button" class="ic" data-goal-move="up" data-goal-id="${esc(g.id)}" title="Mover para cima" ${idx === 0 ? 'disabled' : ''}>↑</button>
                  <button type="button" class="ic" data-goal-move="down" data-goal-id="${esc(g.id)}" title="Mover para baixo" ${idx === sorted.length - 1 ? 'disabled' : ''}>↓</button>
                  <button type="button" class="ic" data-goal-edit="${esc(g.id)}" title="Editar meta">✎</button>
                </div>
              </div>
            </div>
          </article>`;
        }).join('')}
      </div>
    ` : '<div class="empty">Nenhuma meta cadastrada ainda. Clique em "+ Nova meta" para criar sua primeira caixinha.</div>'}
  `;
}

function setGoalPhoto(dataUrl) {
  pendingGoalPhoto = dataUrl || null;
  if (pendingGoalPhoto) {
    $('#goalPhotoPreview').src = pendingGoalPhoto;
    $('#goalPhotoPreviewWrap').hidden = false;
    $('#goalPhotoUploadBtn').hidden = true;
  } else {
    $('#goalPhotoPreview').src = '';
    $('#goalPhotoPreviewWrap').hidden = true;
    $('#goalPhotoUploadBtn').hidden = false;
  }
}

function openGoalModal(goalId = null) {
  const g = goalId ? db.goals.find(x => x.id === goalId) : null;
  const f = $('#fGoal');
  f.reset();
  setGoalPhoto(g?.photo || null);
  f.dataset.edit = g ? g.id : '';
  $('#goalModalTitle').textContent = g ? 'Editar meta' : 'Nova meta';
  f.name.value = g?.name || '';
  f.target.value = g ? (g.targetCents / 100).toFixed(2).replace('.', ',') : '';
  f.saved.value = g ? (g.savedCents / 100).toFixed(2).replace('.', ',') : '0,00';
  f.priority.value = g?.priority || 'medium';
  f.link.value = g?.link || '';
  f.notes.value = g?.notes || '';
  $('#bDelGoal').hidden = !g;
  $('#dGoal').showModal();
  f.name.focus();
}

$('#goalPhotoUploadBtn').onclick = () => $('#goalPhotoInput').click();
$('#goalPhotoRemoveBtn').onclick = () => setGoalPhoto(null);

$('#goalPhotoInput').onchange = e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 640;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) { height = Math.round(height * (maxDim / width)); width = maxDim; }
        else { width = Math.round(width * (maxDim / height)); height = maxDim; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      setGoalPhoto(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = '';
};

$('#fGoal').onsubmit = e => {
  e.preventDefault();
  const f = e.target;
  const id = f.dataset.edit;
  const name = f.name.value.trim();
  const targetCents = parseBRLToCents(f.target.value, false);
  const savedCents = parseBRLToCents(f.saved.value, true);
  if (!name) return;
  if (Number.isNaN(targetCents)) return toast('Informe um preço alvo válido (ex: 1000,00)');
  if (Number.isNaN(savedCents)) return toast('Informe um valor guardado válido (ex: 100,00)');

  const payload = {
    name,
    targetCents,
    savedCents,
    priority: f.priority.value || 'medium',
    link: f.link.value.trim(),
    notes: f.notes.value.trim(),
    photo: pendingGoalPhoto
  };

  if (id) {
    const g = db.goals.find(x => x.id === id);
    if (g) Object.assign(g, payload);
    toast('Meta atualizada');
  } else {
    db.goals.push({
      id: uid('gol'),
      order: db.goals.length,
      ...payload
    });
    toast('Meta criada');
  }
  $('#dGoal').close();
  save();
};

$('#bDelGoal').onclick = () => {
  const id = $('#fGoal').dataset.edit;
  const g = db.goals.find(x => x.id === id);
  if (!g) return;
  $('#dGoal').close();
  openConfirm('Excluir meta?', `Remover a meta "${g.name}"?`, () => {
    db.goals = db.goals.filter(x => x.id !== id);
    save();
    toast('Meta excluída');
  });
};

function openGoalVaultModal(goalId) {
  const g = db.goals.find(x => x.id === goalId);
  if (!g) return;
  const f = $('#fGoalVault');
  f.reset();
  f.dataset.goalId = g.id;
  $('#gvModalTitle').textContent = `Cofre: ${g.name}`;
  const pct = g.targetCents > 0 ? Math.min(100, Math.round((g.savedCents / g.targetCents) * 100)) : 0;
  $('#gvSummary').textContent = `Guardado agora: ${moneyBR(g.savedCents)} de ${moneyBR(g.targetCents)} (${pct}%).`;
  $('#dGoalVault').showModal();
  f.amount.focus();
}

$('#fGoalVault').onsubmit = e => {
  e.preventDefault();
  const f = e.target;
  const g = db.goals.find(x => x.id === f.dataset.goalId);
  if (!g) return;
  const cents = parseBRLToCents(f.amount.value, false);
  if (Number.isNaN(cents)) return toast('Informe um valor válido maior que zero');
  if (f.op.value === 'add') {
    g.savedCents = (g.savedCents || 0) + cents;
    toast(`Adicionado ${moneyBR(cents)} ao cofre`);
  } else {
    g.savedCents = Math.max(0, (g.savedCents || 0) - cents);
    toast(`Retirado ${moneyBR(cents)} do cofre`);
  }
  $('#dGoalVault').close();
  save();
};

function moveGoal(goalId, direction) {
  const sorted = sortGoalsByPriority(db.goals);
  const idx = sorted.findIndex(g => g.id === goalId);
  if (idx === -1) return;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= sorted.length) return;

  // Se tiverem prioridades diferentes, adota a prioridade do destino para refletir na ordem
  const curr = sorted[idx];
  const target = sorted[swapIdx];
  curr.priority = target.priority;

  sorted.splice(idx, 1);
  sorted.splice(swapIdx, 0, curr);
  sorted.forEach((item, i) => { item.order = i; });
  save();
}

/* ==========================================================================
   Demais Seções (Dia a dia, Rotinas, Anotação, Projetos, Academia, Dinheiro)
   ========================================================================== */
function applyTheme(theme) {
  const valid = ['light', 'gray', 'dark'].includes(theme) ? theme : 'light';
  document.documentElement.setAttribute('data-theme', valid);
  const meta = $('#metaThemeColor');
  if (meta) meta.setAttribute('content', valid === 'dark' ? '#141820' : valid === 'gray' ? '#343942' : '#1d6fb8');
  $$('[data-theme-set]').forEach(btn => btn.classList.toggle('active', btn.dataset.themeSet === valid));
}

function buildShortcutUrl(timeStr, labelStr) {
  const scName = (db.prefs?.notif?.shortcutName || 'Criar alarme').trim() || 'Criar alarme';
  const payload = `${(timeStr || db.prefs?.notif?.time || '08:00').trim()}|${(labelStr || 'Lembrete').trim()}`;
  return `shortcuts://run-shortcut?name=${encodeURIComponent(scName)}&input=text&text=${encodeURIComponent(payload)}`;
}

function formatTimeRange(start, end) {
  if (start && end) return `${start} às ${end}`;
  if (start) return `Início ${start}`;
  if (end) return `Término ${end}`;
  return '';
}

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
    f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = (h + l - 7 * m + 114) % 31 + 1;
  return new Date(y, mo - 1, da);
}

function specials(y) {
  if (spc[y]) return spc[y];
  const m = {};
  const add = (d, name, t) => { const k = typeof d === 'string' ? d : iso(d); (m[k] = m[k] || []).push({ name, t }); };
  [['01-01','Confraternização Universal'],['04-21','Tiradentes'],['05-01','Dia do Trabalho'],['09-07','Independência do Brasil'],['10-12','Nossa Sra. Aparecida e Dia das Crianças'],['11-02','Finados'],['11-15','Proclamação da República'],['11-20','Consciência Negra'],['12-25','Natal']].forEach(([d,n]) => add(`${y}-${d}`, n, 'h'));
  [['02-14','Dia de São Valentim'],['03-08','Dia Internacional da Mulher'],['06-12','Dia dos Namorados'],['08-11','Dia do Estudante'],['09-21','Dia da Árvore'],['10-15','Dia do Professor'],['12-24','Véspera de Natal'],['12-31','Véspera de Ano Novo']].forEach(([d,n]) => add(`${y}-${d}`, n, 'c'));
  const nthSun = (mo, n) => { const f = new Date(y, mo, 1); return new Date(y, mo, 1 + (7 - f.getDay()) % 7 + 7 * (n - 1)); };
  add(nthSun(4, 2), 'Dia das Mães', 'c'); add(nthSun(7, 2), 'Dia dos Pais', 'c');
  const p = easter(y);
  add(addD(p, -48), 'Segunda de Carnaval', 'c'); add(addD(p, -47), 'Carnaval', 'c'); add(addD(p, -46), 'Quarta-feira de Cinzas', 'c');
  add(addD(p, -2), 'Sexta-feira Santa', 'h'); add(p, 'Páscoa', 'c'); add(addD(p, 60), 'Corpus Christi', 'c');
  db.custom.forEach(c => {
    if (c.yearly) {
      const [, mm, dd] = c.date.split('-');
      if (mm === '02' && dd === '29' && dim(y, 1) < 29) add(`${y}-02-28`, c.name, 'u');
      else add(`${y}-${mm}-${dd}`, c.name, 'u');
    } else if (c.date.startsWith(y + '-')) add(c.date, c.name, 'u');
  });
  return (spc[y] = m);
}

function occurs(r, d) {
  if (!r.active || d < r.start || (r.end && d > r.end)) return false;
  const [y, m, dd] = d.split('-').map(Number);
  const [sy, sm, sd] = r.start.split('-').map(Number);
  const wd = parse(d).getDay();
  const diff = dayDiff(d, r.start);
  const dayOK = dd === Math.min(sd, dim(y, m - 1));
  const monthOK = n => ((y - sy) * 12 + m - sm) % n === 0 && dayOK;
  switch (r.freq) {
    case 'once': return d === r.start;
    case 'daily': return true;
    case 'dow': return (r.days || []).includes(wd);
    case 'weekly': return diff % 7 === 0;
    case 'biweekly': return diff % 14 === 0;
    case 'monthly': return monthOK(1);
    case 'months': return monthOK(Math.max(1, +r.interval || 1));
    case 'yearly': return m === sm && dayOK;
    case 'workdays': return wd > 0 && wd < 6;
    case 'weekend': return wd === 0 || wd === 6;
    case 'custom': {
      const n = Math.max(1, +r.interval || 1);
      return r.unit === 'months' ? monthOK(n) : r.unit === 'weeks' ? diff % (7 * n) === 0 : diff % n === 0;
    }
  }
  return false;
}

function freqLabel(r) {
  const n = +r.interval || 1;
  if (r.freq === 'dow') return (r.days || []).map(d => DIAS[d].slice(0, 3)).join(', ');
  if (r.freq === 'months') return `A cada ${n} ${n > 1 ? 'meses' : 'mês'}`;
  if (r.freq === 'custom') return `A cada ${n} ${{ days: n > 1 ? 'dias' : 'dia', weeks: n > 1 ? 'semanas' : 'semana', months: n > 1 ? 'meses' : 'mês' }[r.unit]}`;
  return FQ[r.freq] || r.freq;
}

function items(d) {
  const out = [];
  db.tasks.filter(t => t.date === d && (!t.g || t.g === 'geral')).forEach(t => out.push({
    k: 't', id: t.id, title: t.title, desc: t.desc, cat: t.cat, pri: t.pri, color: t.color,
    startTime: t.startTime ?? t.time ?? '', endTime: t.endTime || '', alarmTime: t.alarmTime || '',
    notify: !!t.notify, done: !!t.done, doneAt: t.doneAt
  }));
  db.rec.filter(r => occurs(r, d) && (!r.g || r.g === 'geral')).forEach(r => {
    const x = db.recDone[r.id + '|' + d];
    out.push({
      k: 'r', id: r.id, title: r.title, desc: r.desc, cat: r.cat, pri: r.pri, color: r.color,
      startTime: r.startTime ?? r.time ?? '', endTime: r.endTime || '', alarmTime: r.alarmTime || '',
      notify: !!r.notify, done: !!x, doneAt: x
    });
  });
  return out.sort((a, b) => a.done - b.done);
}

function dayState(l, d) { if (!l.length) return ''; return l.every(x => x.done) ? 'done' : d < today ? 'late' : 'pend'; }

function renderCal() {
  const y = view.getFullYear(), m = view.getMonth(), first = new Date(y, m, 1).getDay();
  $('#calTitle').textContent = `${MESES[m]} ${y}`;
  let h = '<span></span>'.repeat(first);
  for (let d = 1; d <= dim(y, m); d++) {
    const s = `${y}-${pad(m + 1)}-${pad(d)}`;
    const l = items(s);
    const sp = specials(y)[s] || [];
    const projsOnDay = db.projTree.filter(p => p.start === s);
    const cls = [dayState(l, s), s === today && 'today', s === sel && 'sel'].filter(Boolean).join(' ');
    let marksHtml = '';
    if (sp.length || projsOnDay.length) {
      marksHtml = '<div class="cal-marks">';
      if (sp.some(x => x.t === 'h')) marksHtml += '<i class="cal-dot hol"></i>';
      else if (sp.length) marksHtml += '<i class="cal-dot com"></i>';
      projsOnDay.slice(0, 4).forEach(p => { marksHtml += `<i class="cal-dash" style="background:${esc(p.color || '#1d6fb8')}"></i>`; });
      marksHtml += '</div>';
    }
    h += `<button type="button" class="day ${cls}" data-d="${s}"><span class="dnum">${d}</span>${l.length ? `<i class="cnt">${l.length}</i>` : ''}${marksHtml}</button>`;
  }
  $('#calGrid').innerHTML = h;
}

function row(it, d) {
  const st = it.done ? 'done' : d < today ? 'late' : 'pend';
  const timeRange = formatTimeRange(it.startTime, it.endTime);
  const alarmHtml = it.alarmTime ? `<a class="alarm-btn" href="${esc(buildShortcutUrl(it.alarmTime, it.title))}">Alarme ${esc(it.alarmTime)}</a>` : '';
  return `<li class="task ${st}" style="--c:${esc(it.color || 'var(--line-strong)')}">
    <button type="button" class="chk" data-act="tog" data-k="${it.k}" data-id="${it.id}" data-d="${d}">${it.done ? '✓' : ''}</button>
    <div class="tx">
      <strong>${esc(it.title)}</strong>
      ${it.desc ? `<small>${esc(it.desc)}</small>` : ''}
      <div>${chips([timeRange, it.alarmTime ? `Alarme ${it.alarmTime}` : '', it.notify ? 'Lembrete ativo' : '', it.k === 'r' ? 'Rotina' : '', it.cat, it.pri && it.pri !== 'Média' ? 'Prioridade ' + it.pri.toLowerCase() : '', it.done && it.doneAt ? 'Concluída em ' + stamp(it.doneAt) : ''])}</div>
    </div>
    ${alarmHtml}
    <button type="button" class="ic" data-act="dup" data-k="${it.k}" data-id="${it.id}" title="Duplicar">⧉</button>
    <button type="button" class="ic" data-act="edit" data-k="${it.k}" data-id="${it.id}" title="Editar">✎</button>
    <button type="button" class="ic del" data-act="del" data-k="${it.k}" data-id="${it.id}" title="Excluir">🗑</button>
  </li>`;
}

function renderDay() {
  const d = sel, dt = parse(d), l = items(d), sp = specials(dt.getFullYear())[d] || [];
  const projsStart = db.projTree.filter(p => p.start === d);
  const done = l.filter(x => x.done).length;
  const pct = l.length ? Math.round(done / l.length * 100) : 0;
  $('#dayTitle').textContent = fmt(d) + (d === today ? ' (hoje)' : '');
  $('#dayWeek').textContent = `${DIAS[dt.getDay()]} · ${dt.getFullYear()}`;
  $('#specials').innerHTML = sp.map(x => `<span class="chip sp-${x.t}">${esc(x.name)}</span>`).join('');
  $('#dayProjects').innerHTML = projsStart.map(p => `<button type="button" class="chip" data-open-project="${esc(p.id)}" style="border-left:3px solid ${esc(p.color || '#1d6fb8')}">Início: ${esc(p.name)}</button>`).join('');
  $('#bAdd').textContent = sp.length ? `Criar tarefa em ${sp[0].name}` : '+ Adicionar tarefa';
  $('#sT').textContent = l.length; $('#sD').textContent = done; $('#sP').textContent = l.length - done; $('#sPct').textContent = pct + '%';
  $('#sBar').parentElement.classList.toggle('done', pct === 100 && l.length > 0);
  $('#sBar').style.width = pct + '%';
  $('#list').innerHTML = l.length ? l.map(i => row(i, d)).join('') : '<li class="empty">Nenhuma tarefa neste dia.</li>';
  const nx = [];
  for (let i = 1; i <= 14 && nx.length < 5; i++) {
    const s = iso(addD(parse(today), i));
    items(s).filter(x => !x.done).forEach(x => nx.length < 5 && nx.push({ s, x }));
  }
  $('#next').innerHTML = nx.length ? nx.map(({ s, x }) => `<li><button type="button" class="nxb" data-goto="${s}"><span>${br(s).slice(0, 5)}</span><strong>${esc(x.title)}</strong></button></li>`).join('') : '<li class="empty">Nenhuma pendência nos próximos 14 dias.</li>';
}

function renderRec() {
  const L = db.rec.filter(r => !r.g || r.g === 'geral');
  $('#rList').innerHTML = L.length ? L.map(r => {
    const alarmT = r.alarmTime || '';
    const timeRange = formatTimeRange(r.startTime ?? r.time ?? '', r.endTime || '');
    return `<li class="task ${r.active ? '' : 'off'}" style="--c:${esc(r.color || 'var(--blue)')}">
      <label class="sw"><input type="checkbox" data-act="pause" data-id="${r.id}" ${r.active ? 'checked' : ''}><span></span></label>
      <div class="tx">
        <strong>${esc(r.title)}</strong>
        ${r.desc ? `<small>${esc(r.desc)}</small>` : ''}
        <div>${chips([freqLabel(r), timeRange, alarmT ? `Alarme ${alarmT}` : '', r.notify ? 'Lembrete ativo' : '', 'Desde ' + br(r.start), r.end && 'Até ' + br(r.end), r.cat, r.active ? '' : 'Pausada'])}</div>
      </div>
      ${alarmT ? `<a class="alarm-btn" href="${esc(buildShortcutUrl(alarmT, r.title))}">Alarme ${esc(alarmT)}</a>` : ''}
      <button type="button" class="ic" data-act="dup" data-k="r" data-id="${r.id}" title="Duplicar">⧉</button>
      <button type="button" class="ic" data-act="edit" data-k="r" data-id="${r.id}" title="Editar">✎</button>
      <button type="button" class="ic del" data-act="del" data-k="r" data-id="${r.id}" title="Excluir">🗑</button>
    </li>`;
  }).join('') : '<li class="empty">Nenhuma rotina cadastrada.</li>';
}

const noteSort = (a, b) => a.date === b.date ? ((b.created || '') > (a.created || '') ? 1 : -1) : (a.date < b.date ? 1 : -1);
function renderNotes() {
  const q = ($('#nSearch').value || '').trim().toLowerCase();
  const L = db.notes.filter(n => !q || (n.title + ' ' + n.text).toLowerCase().includes(q)).sort(noteSort);
  $('#nList').innerHTML = L.length ? L.map(n => `<li class="task note">
    <button type="button" class="nbody" data-act="editnote" data-id="${n.id}">
      <strong>${esc(n.title || 'Sem título')}</strong>
      ${n.text ? `<span class="pv">${esc(n.text.slice(0, 400))}</span>` : ''}
      <span>${chips([br(n.date), DIAS[parse(n.date).getDay()], n.text.length.toLocaleString('pt-BR') + ' caracteres', n.updated && n.updated !== n.created ? 'Editada em ' + stamp(n.updated) : ''])}</span>
    </button>
    <button type="button" class="ic" data-act="dupnote" data-id="${n.id}" title="Duplicar">⧉</button>
    <button type="button" class="ic del" data-act="delnote" data-id="${n.id}" title="Excluir">🗑</button>
  </li>`).join('') : `<li class="empty">${q ? 'Nenhuma anotação encontrada.' : 'Nenhuma anotação ainda. Clique em "+ Nova anotação".'}</li>`;
}

/* --- Academia --- */
const RING_R = 46, RING_C = 2 * Math.PI * RING_R;
const ringSVG = (pct, size = 54, stroke = 8) => `<div class="ring-wrap ${pct >= 100 ? 'is-complete' : ''}" style="width:${size}px;height:${size}px"><svg viewBox="0 0 110 110" width="${size}" height="${size}"><circle class="ring-track" cx="55" cy="55" r="${RING_R}" stroke-width="${stroke}"></circle><circle class="ring-fill" cx="55" cy="55" r="${RING_R}" stroke-width="${stroke}" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C - (pct / 100) * RING_C}"></circle></svg><div class="ring-center" style="font-size:${size >= 80 ? '1.05rem' : '0.76rem'}">${pct}%</div></div>`;

function getExProgress(ex, dateKey) {
  const arr = (db.gym.progress[dateKey] || {})[ex.id];
  const sets = Math.max(1, Number(ex.sets) || 1);
  if (!Array.isArray(arr)) return new Array(sets).fill(false);
  const res = new Array(sets).fill(false);
  for (let i = 0; i < Math.min(arr.length, sets); i++) res[i] = !!arr[i];
  return res;
}
function workoutStats(w, dateKey) {
  let totalSets = 0, doneSets = 0, doneEx = 0;
  (w.exercises || []).forEach(ex => {
    const arr = getExProgress(ex, dateKey), d = arr.filter(Boolean).length;
    totalSets += arr.length; doneSets += d; if (arr.length && d === arr.length) doneEx++;
  });
  return { totalSets, doneSets, pct: totalSets ? Math.round(doneSets / totalSets * 100) : 0, totalEx: (w.exercises || []).length, doneEx };
}
function renderAcademia() {
  const pane = $('#academia');
  if (!pane) return;
  if (gymView.type === 'group') {
    const g = db.gym.groups.find(x => x.id === gymView.groupId);
    if (!g) { gymView = { type: 'home' }; return renderAcademia(); }
    pane.innerHTML = `<div class="breadcrumb"><button type="button" class="bc-item" data-gym-nav="home">Academia</button><span class="bc-sep">/</span><span class="bc-item current">${esc(g.name)}</span></div>
      <div class="dayhead"><div><h2>${esc(g.name)}</h2><span class="muted">${esc(g.desc || '')} · Meta ${g.weeklyGoal || 5}x/semana</span></div>
      <div class="tools"><button type="button" class="ghost sm" data-gym-edit-group="${esc(g.id)}">Editar grupo</button><button type="button" class="primary" data-gym-new-workout="${esc(g.id)}">+ Novo treino</button></div></div>
      <div class="gym-date-bar"><span>Data: <b>${br(gymDate)}</b></span><input type="date" id="gymDatePicker" value="${esc(gymDate)}" style="width:auto"></div>
      ${g.workouts.length ? `<div class="folder-grid">${g.workouts.map((w, i) => {
        const st = workoutStats(w, gymDate);
        return `<div class="folder-card" style="--accent:${PALETTE[i % PALETTE.length].value}" data-gym-open-workout="${esc(w.id)}" data-group-id="${esc(g.id)}">
          <div class="fc-top">${ringSVG(st.pct, 48, 7)}<button type="button" class="ic" data-gym-edit-workout="${esc(w.id)}" data-group-id="${esc(g.id)}">✎</button></div>
          <div class="fc-title">${esc(w.name)}</div><div class="fc-meta">${st.totalEx} exercício(s) · ${st.doneSets}/${st.totalSets} séries</div></div>`;
      }).join('')}</div>` : '<div class="empty">Nenhum treino neste grupo.</div>'}`;
    return;
  }
  if (gymView.type === 'workout') {
    const g = db.gym.groups.find(x => x.id === gymView.groupId);
    const w = g?.workouts.find(x => x.id === gymView.workoutId);
    if (!g || !w) { gymView = { type: 'home' }; return renderAcademia(); }
    const st = workoutStats(w, gymDate);
    pane.innerHTML = `<div class="breadcrumb"><button type="button" class="bc-item" data-gym-nav="home">Academia</button><span class="bc-sep">/</span><button type="button" class="bc-item" data-gym-nav="group" data-group-id="${esc(g.id)}">${esc(g.name)}</button><span class="bc-sep">/</span><span class="bc-item current">${esc(w.name)}</span></div>
      <div class="workout-banner">${ringSVG(st.pct, 82, 9)}<div class="workout-banner-info"><h3>${esc(w.name)}</h3><p class="muted">${st.doneSets}/${st.totalSets} séries concluídas</p></div>
      <div class="tools"><button type="button" class="primary" data-gym-new-ex="${esc(w.id)}" data-group-id="${esc(g.id)}">+ Novo exercício</button></div></div>
      <div class="gym-date-bar"><span>Data: <b>${br(gymDate)}</b></span><input type="date" id="gymDatePicker" value="${esc(gymDate)}" style="width:auto"></div>
      ${w.exercises.length ? `<div class="ex-list">${w.exercises.map(ex => {
        const arr = getExProgress(ex, gymDate);
        return `<article class="ex-card ${arr.every(Boolean) ? 'is-complete' : ''}">
          ${ex.photo ? `<img class="ex-photo" src="${esc(ex.photo)}" alt="${esc(ex.name)}" data-lightbox="${esc(ex.photo)}">` : ''}
          <div class="ex-body"><div class="ex-top"><div class="ex-title">${esc(ex.name)}</div><button type="button" class="ic" data-gym-edit-ex="${esc(ex.id)}" data-workout-id="${esc(w.id)}" data-group-id="${esc(g.id)}">✎</button></div>
          <div class="ex-meta"><span>${ex.sets} série(s)</span>${ex.videoUrl ? `<a href="${esc(ex.videoUrl)}" target="_blank" rel="noopener noreferrer">Ver vídeo ↗</a>` : ''}</div>
          ${ex.notes ? `<p class="ex-notes">${esc(ex.notes)}</p>` : ''}
          <div class="series-rack">${arr.map((c, idx) => `<button type="button" class="serie-box ${c ? 'done' : ''}" data-gym-set="${idx}" data-ex-id="${esc(ex.id)}">${idx + 1}</button>`).join('')}</div></div></article>`;
      }).join('')}</div>` : '<div class="empty">Nenhum exercício cadastrado.</div>'}`;
    return;
  }
  pane.innerHTML = `<div class="dayhead"><div><h2>Academia</h2><span class="muted">Grupos de treino e acompanhamento de séries</span></div><div class="tools"><button type="button" class="ghost" data-pdf-gym="${esc(gymDate.slice(0,7))}">PDF Mensal</button><button type="button" class="primary" data-gym-new-group>+ Novo grupo</button></div></div>
    ${db.gym.groups.length ? `<div class="folder-grid">${db.gym.groups.map((g, i) => `<div class="folder-card" style="--accent:${PALETTE[i % PALETTE.length].value}" data-gym-open-group="${esc(g.id)}">
      <div class="fc-top"><div class="fc-icon">📁</div><button type="button" class="ic" data-gym-edit-group="${esc(g.id)}">✎</button></div>
      <div class="fc-title">${esc(g.name)}</div><div class="fc-desc">${esc(g.desc || '')}</div><div class="fc-meta">${g.workouts.length} treino(s) · Meta ${g.weeklyGoal || 5}x/sem</div></div>`).join('')}</div>` : '<div class="empty">Nenhum grupo criado.</div>'}`;
}

/* --- Projetos --- */
function countFolderItems(f) {
  let total = (f.items || []).length, done = (f.items || []).filter(i => i.done).length;
  (f.folders || []).forEach(sub => { const c = countFolderItems(sub); total += c.total; done += c.done; });
  return { total, done };
}
const calcFolderProgress = n => { const { total, done } = countFolderItems(n); return { total, done, pct: total ? Math.round(done / total * 100) : 0 }; };
function resolveProjectFolder(project, path) {
  let current = project; const trail = [];
  for (const id of path) { const nx = (current.folders || []).find(f => f.id === id); if (!nx) break; current = nx; trail.push(nx); }
  return { current, trail };
}
function renderProjetos() {
  const pane = $('#projetos');
  if (!pane) return;
  if (projView.type === 'folder' && projView.projectId) {
    const p = db.projTree.find(x => x.id === projView.projectId);
    if (!p) { projView = { type: 'home', projectId: null, folderPath: [] }; return renderProjetos(); }
    const { current, trail } = resolveProjectFolder(p, projView.folderPath);
    const prog = calcFolderProgress(current), isRoot = !trail.length;
    let bc = `<button type="button" class="bc-item" data-proj-nav="home">Projetos</button><span class="bc-sep">/</span><button type="button" class="bc-item ${isRoot ? 'current' : ''}" data-proj-nav="root">${esc(p.name)}</button>`;
    trail.forEach((f, idx) => { bc += `<span class="bc-sep">/</span><button type="button" class="bc-item ${idx === trail.length - 1 ? 'current' : ''}" data-proj-nav="depth" data-depth="${idx + 1}">${esc(f.name)}</button>`; });
    pane.innerHTML = `<div class="breadcrumb">${bc}</div>
      <div class="dayhead"><div><h2>${esc(current.name)}</h2><span class="muted">${prog.done}/${prog.total} itens (${prog.pct}%)</span></div>
      <div class="tools">${isRoot ? `<button type="button" class="ghost sm" data-proj-edit="${esc(p.id)}">Editar projeto</button>` : `<button type="button" class="ghost sm" data-pf-edit="${esc(current.id)}">Editar pasta</button>`}<button type="button" class="ghost" data-pf-new>+ Nova pasta</button><button type="button" class="primary" data-pi-new>+ Novo item</button></div></div>
      ${(current.folders || []).length ? `<div class="folder-grid" style="margin-bottom:14px">${current.folders.map(sub => { const sp = calcFolderProgress(sub); return `<div class="folder-card" style="--accent:${esc(p.color || '#1d6fb8')}" data-pf-open="${esc(sub.id)}"><div class="fc-top"><div class="fc-icon">📁</div><button type="button" class="ic" data-pf-edit="${esc(sub.id)}">✎</button></div><div class="fc-title">${esc(sub.name)}</div><div class="fc-meta">${sp.done}/${sp.total} (${sp.pct}%)</div></div>`; }).join('')}</div>` : ''}
      ${(current.items || []).length ? `<ul class="list">${current.items.map(it => `<li class="task ${it.done ? 'done' : ''}" style="--c:${esc(p.color || '#1d6fb8')}"><button type="button" class="chk" data-pi-toggle="${esc(it.id)}">${it.done ? '✓' : ''}</button><div class="tx"><strong>${esc(it.name)}</strong>${it.desc ? `<small>${esc(it.desc)}</small>` : ''}</div><button type="button" class="ic" data-pi-edit="${esc(it.id)}">✎</button><button type="button" class="ic del" data-pi-del="${esc(it.id)}">🗑</button></li>`).join('')}</ul>` : '<div class="empty">Nenhum item nesta pasta.</div>'}`;
    return;
  }
  pane.innerHTML = `<div class="dayhead"><div><h2>Projetos</h2><span class="muted">Estruture projetos em pastas, subpastas e checklists</span></div><button type="button" class="primary" data-proj-new>+ Novo projeto</button></div>
    ${db.projTree.length ? `<div class="folder-grid">${db.projTree.map(p => { const pr = calcFolderProgress(p); return `<div class="folder-card" style="--accent:${esc(p.color || '#1d6fb8')}" data-proj-open="${esc(p.id)}"><div class="fc-top"><div class="fc-icon">📂</div><button type="button" class="ic" data-proj-edit="${esc(p.id)}">✎</button></div><div class="fc-title">${esc(p.name)}</div><div class="fc-meta">Início: ${br(p.start)} · ${pr.done}/${pr.total} (${pr.pct}%)</div></div>`; }).join('')}</div>` : '<div class="empty">Nenhum projeto cadastrado.</div>'}`;
}

/* --- Dinheiro --- */
function shiftMonthKey(ym, delta) { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + delta, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; }
function formatMonthLabel(ym) { const [y, m] = ym.split('-').map(Number); return `${MESES[m - 1]} ${y}`; }
function computeMonthSummary(ym) {
  const txs = db.finance.transactions.filter(t => (t.monthKey || t.date.slice(0, 7)) === ym);
  let totalInCents = 0, totalOutCents = 0; const byCategoryOut = {};
  txs.forEach(t => { const v = Math.abs(Math.round(Number(t.amountCents) || 0)); if (t.type === 'in') totalInCents += v; else { totalOutCents += v; byCategoryOut[t.category] = (byCategoryOut[t.category] || 0) + v; } });
  return { txs, totalInCents, totalOutCents, balanceCents: totalInCents - totalOutCents, byCategoryOut };
}
function renderDinheiro() {
  const pane = $('#dinheiro');
  if (!pane) return;
  const s = computeMonthSummary(finMonth);
  const txs = [...s.txs].sort((a, b) => (a.date < b.date ? 1 : -1));
  pane.innerHTML = `<div class="dayhead"><div><h2>Dinheiro</h2><span class="muted">Controle mensal de entradas e saídas</span></div>
    <div class="tools"><button type="button" class="ghost sm" data-pdf-money="${esc(finMonth)}">PDF Mensal</button><button type="button" class="ghost" data-fin-new="in">+ Entrada</button><button type="button" class="primary" data-fin-new="out">+ Saída</button></div></div>
    <div class="month-nav"><div class="month-nav-controls"><button type="button" class="ic" data-fin-month="-1">‹</button><strong>${formatMonthLabel(finMonth)}</strong><button type="button" class="ic" data-fin-month="1">›</button></div></div>
    <div class="fin-cards"><div class="fin-card in"><span>Entradas</span><b>${moneyBR(s.totalInCents)}</b></div><div class="fin-card out"><span>Saídas</span><b>${moneyBR(s.totalOutCents)}</b></div><div class="fin-card ${s.balanceCents >= 0 ? 'pos' : 'neg'}"><span>Saldo</span><b>${moneyBR(s.balanceCents)}</b></div></div>
    ${txs.length ? `<ul class="list">${txs.map(t => `<li class="task" style="--c:${t.type === 'in' ? 'var(--green)' : 'var(--red)'}"><div class="tx"><strong>${esc(t.title)}</strong><div>${chips([br(t.date), t.category, t.payment])}</div></div><span class="tx-amount ${t.type}">${t.type === 'in' ? '+' : '−'} ${moneyBR(t.amountCents)}</span><button type="button" class="ic" data-fin-edit="${esc(t.id)}">✎</button><button type="button" class="ic del" data-fin-del="${esc(t.id)}">🗑</button></li>`).join('')}</ul>` : '<div class="empty">Nenhuma movimentação neste mês.</div>'}`;
}

function populateColorSelects() {
  const optHtml = '<option value="">Sem cor</option>' + PALETTE.map(c => `<option value="${c.value}">${c.label}</option>`).join('');
  const reqHtml = PALETTE.map(c => `<option value="${c.value}">${c.label}</option>`).join('');
  $$('select.color-select').forEach(s => { s.innerHTML = optHtml; });
  $$('select.color-select-req').forEach(s => { s.innerHTML = reqHtml; });
}

function renderDates() {
  $('#cList').innerHTML = db.custom.length ? db.custom.map(c => `<li class="task"><div class="tx"><strong>${esc(c.name)}</strong><div>${chips([br(c.date), c.yearly ? 'Todo ano' : 'Só nesta data'])}</div></div><button type="button" class="ic del" data-act="delc" data-id="${c.id}">🗑</button></li>`).join('') : '<li class="empty">Nenhuma data personalizada.</li>';
}

function render() {
  applyTheme(db.prefs.theme);
  const nowDt = parse(today);
  $('#headerDate').textContent = `${DIAS[nowDt.getDay()]}, ${fmt(today)} de ${nowDt.getFullYear()}`;
  $$('.tab').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === db.prefs.tab));
  $$('.pane').forEach(p => { p.hidden = p.id !== db.prefs.tab; });
  renderCal(); renderDay(); renderRec(); renderNotes(); renderReceitas(); renderMetas(); renderProjetos(); renderAcademia(); renderDinheiro(); renderDates();
}

/* ==========================================================================
   Modais e Eventos Gerais
   ========================================================================== */
function openConfirm(title, msg, onConfirm) {
  $('#confirmTitle').textContent = title;
  $('#confirmMsg').textContent = msg;
  confirmFn = onConfirm;
  $('#dConfirm').showModal();
}
$('#confirmCancel').onclick = () => { confirmFn = null; $('#dConfirm').close(); };
$('#confirmOk').onclick = () => { const fn = confirmFn; confirmFn = null; $('#dConfirm').close(); if (fn) fn(); };

function fillCats(el, val) {
  el.innerHTML = db.cats.map(c => `<option>${esc(c)}</option>`).join('') + '<option value="__new">+ Nova categoria…</option>';
  el.value = db.cats.includes(val) ? val : db.cats[0];
}
function syncFreq() {
  const f = $('#fTask'), v = f.fq.value;
  $('#lDt').textContent = v === 'once' ? 'Data' : 'Data de início';
  $('#rEnd').hidden = $('#rAct').hidden = v === 'once';
  $('#rDow').hidden = v !== 'dow';
  $('#rInt').hidden = v !== 'months' && v !== 'custom';
  $('#rUn').hidden = v !== 'custom';
}
function openTask(o = {}) {
  const f = $('#fTask'); f.reset();
  const src = o.id ? (o.k === 'r' ? db.rec : db.tasks).find(x => x.id === o.id) : null;
  f.dataset.edit = o.id || ''; f.dataset.kind = o.id ? o.k : '';
  $('#tTitle').textContent = o.id ? 'Editar tarefa' : o.freq ? 'Nova rotina' : 'Nova tarefa';
  fillCats(f.ct, src?.cat);
  f.ttl.value = src?.title || ''; f.dsc.value = src?.desc || '';
  f.dt.value = src ? (src.date || src.start) : (o.d || sel);
  f.fq.value = src ? (o.k === 'r' ? src.freq : 'once') : (o.freq || 'once');
  f.tmStart.value = src ? (src.startTime ?? src.time ?? '') : '';
  f.tmEnd.value = src?.endTime || ''; f.tmAlarm.value = src?.alarmTime || '';
  f.en.value = src?.end || ''; f.iv.value = src?.interval || 1; f.un.value = src?.unit || 'days';
  f.pr.value = src?.pri || 'Média'; f.cl.value = src?.color || '';
  f.ac.checked = src ? src.active !== false : true; f.nt.checked = !!src?.notify;
  $$('.dw', f).forEach(c => { c.checked = (src?.days || []).includes(+c.value); });
  syncFreq(); $('#dTask').showModal(); f.ttl.focus();
}
$('#fTask').onsubmit = e => {
  e.preventDefault();
  const f = e.target, v = f.fq.value, isRec = v !== 'once', id = f.dataset.edit, oldK = f.dataset.kind;
  const base = { title: f.ttl.value.trim(), desc: f.dsc.value.trim(), startTime: f.tmStart.value || '', endTime: f.tmEnd.value || '', alarmTime: f.tmAlarm.value || '', time: f.tmStart.value || '', cat: f.ct.value, pri: f.pr.value, color: f.cl.value, notify: f.nt.checked, g: 'geral' };
  if (!base.title || !f.dt.value) return;
  const days = $$('.dw', f).filter(c => c.checked).map(c => +c.value);
  if (v === 'dow' && !days.length) return toast('Escolha ao menos um dia da semana');
  const old = id ? (oldK === 'r' ? db.rec : db.tasks).find(x => x.id === id) : null;
  const target = old && ((oldK === 'r') === isRec) ? old : null;
  if (old && !target) { if (oldK === 'r') db.rec = db.rec.filter(x => x.id !== id); else db.tasks = db.tasks.filter(x => x.id !== id); }
  if (isRec) {
    const data = { ...base, freq: v, start: f.dt.value, end: f.en.value, days: v === 'dow' ? days : [], interval: Math.max(1, +f.iv.value || 1), unit: f.un.value, active: f.ac.checked };
    if (target) Object.assign(target, data); else db.rec.push({ id: uid('rec'), ...data });
  } else {
    const data = { ...base, date: f.dt.value };
    if (target) Object.assign(target, data); else db.tasks.push({ id: uid('tsk'), done: false, doneAt: null, ...data });
    sel = f.dt.value; view = parse(sel); view.setDate(1);
  }
  $('#dTask').close(); save(); toast('Salvo com sucesso');
};

function countNote() {
  const t = $('#nTxt').value, w = t.trim() ? t.trim().split(/\s+/).length : 0;
  $('#nCount').textContent = `${t.length.toLocaleString('pt-BR')} caracteres · ${w.toLocaleString('pt-BR')} palavra${w === 1 ? '' : 's'}`;
}
function openNote(id) {
  const f = $('#fNote'), n = id ? db.notes.find(x => x.id === id) : null;
  f.reset(); f.dataset.edit = id || '';
  $('#nTitle').textContent = id ? 'Editar anotação' : 'Nova anotação';
  f.ttl.value = n?.title || ''; f.dt.value = n?.date || today; f.txt.value = n?.text || '';
  countNote(); $('#dNote').showModal(); (n ? f.txt : f.ttl).focus();
}
$('#nTxt').addEventListener('input', countNote);
$('#nSearch').addEventListener('input', renderNotes);
$('#fNote').onsubmit = e => {
  e.preventDefault();
  const f = e.target, id = f.dataset.edit, old = id && db.notes.find(x => x.id === id), now = new Date().toISOString();
  const data = { title: f.ttl.value.trim(), date: f.dt.value, text: f.txt.value };
  if (!data.title && !data.text.trim()) return toast('Escreva um título ou um texto');
  if (old) Object.assign(old, data, { updated: now }); else db.notes.push({ id: uid('nte'), created: now, updated: now, ...data });
  $('#dNote').close(); save(); toast('Anotação salva');
};

$('#fCustom').onsubmit = e => {
  e.preventDefault();
  const f = e.target;
  db.custom.push({ id: uid('cst'), name: f.nm.value.trim(), date: f.dt.value, yearly: f.yr.checked });
  f.reset(); f.yr.checked = true; save(); toast('Data especial adicionada');
};

/* --- Click delegation --- */
document.addEventListener('click', e => {
  const lb = e.target.closest('[data-lightbox]');
  if (lb) { $('#lightboxImg').src = lb.dataset.lightbox; $('#lightbox').hidden = false; return; }
  if (e.target.id === 'lightbox' || e.target.id === 'lightboxImg') { $('#lightbox').hidden = true; $('#lightboxImg').src = ''; return; }
  const th = e.target.closest('[data-theme-set]');
  if (th) { db.prefs.theme = th.dataset.themeSet; save(); return; }

  // Receitas
  if (e.target.closest('[data-rf-new]')) return openRecFolderModal();
  const rfEdit = e.target.closest('[data-rf-edit]');
  if (rfEdit) { e.stopPropagation(); return openRecFolderModal(rfEdit.dataset.rfEdit); }
  const rfOpen = e.target.closest('[data-rf-open]');
  if (rfOpen) { recView = { type: 'folder', folderId: rfOpen.dataset.rfOpen, recipeId: null }; return renderReceitas(); }
  const recImp = e.target.closest('[data-rec-import]');
  if (recImp) { return openRecImportModal(recImp.dataset.recImport); }
  const recNav = e.target.closest('[data-rec-nav]');
  if (recNav) {
    if (recNav.dataset.recNav === 'home') recView = { type: 'home', folderId: null, recipeId: null };
    else recView = { type: 'folder', folderId: recNav.dataset.rfId, recipeId: null };
    return renderReceitas();
  }
  const rcpNew = e.target.closest('[data-rcp-new]');
  if (rcpNew) {
    const folder = db.recipes.folders.find(f => f.id === rcpNew.dataset.rcpNew);
    if (!folder) return;
    const now = new Date().toISOString();
    const r = { id: uid('rcp'), title: 'Nova receita', text: '', createdAt: now, updatedAt: now };
    folder.recipes.push(r);
    recView = { type: 'recipe', folderId: folder.id, recipeId: r.id };
    save();
    return;
  }
  const rcpOpen = e.target.closest('[data-rcp-open]');
  if (rcpOpen) { recView = { type: 'recipe', folderId: rcpOpen.dataset.rfId, recipeId: rcpOpen.dataset.rcpOpen }; return renderReceitas(); }
  const rcpDel = e.target.closest('[data-rcp-del]');
  if (rcpDel) {
    const folder = db.recipes.folders.find(f => f.id === rcpDel.dataset.rfId);
    const r = folder?.recipes.find(x => x.id === rcpDel.dataset.rcpDel);
    if (!folder || !r) return;
    openConfirm('Excluir receita?', `Deseja excluir "${r.title || 'Sem título'}"?`, () => {
      folder.recipes = folder.recipes.filter(x => x.id !== r.id);
      if (recView.recipeId === r.id) recView = { type: 'folder', folderId: folder.id, recipeId: null };
      save(); toast('Receita excluída');
    });
    return;
  }

  // Metas
  if (e.target.closest('[data-goal-new]')) return openGoalModal();
  const gEdit = e.target.closest('[data-goal-edit]');
  if (gEdit) return openGoalModal(gEdit.dataset.goalEdit);
  const gVault = e.target.closest('[data-goal-vault]');
  if (gVault) return openGoalVaultModal(gVault.dataset.goalVault);
  const gMove = e.target.closest('[data-goal-move]');
  if (gMove) return moveGoal(gMove.dataset.goalId, gMove.dataset.goalMove);

  // Projetos
  if (e.target.closest('[data-proj-new]')) { $('#fProject').reset(); $('#fProject').dataset.edit = ''; $('#projModalTitle').textContent = 'Novo projeto'; $('#fProject').start.value = today; $('#bDelProject').hidden = true; $('#dProject').showModal(); return; }
  const openPrj = e.target.closest('[data-proj-open],[data-open-project]');
  if (openPrj) { db.prefs.tab = 'projetos'; projView = { type: 'folder', projectId: openPrj.dataset.projOpen || openPrj.dataset.openProject, folderPath: [] }; save(); return; }
  const pNav = e.target.closest('[data-proj-nav]');
  if (pNav) {
    if (pNav.dataset.projNav === 'home') projView = { type: 'home', projectId: null, folderPath: [] };
    else if (pNav.dataset.projNav === 'root') projView.folderPath = [];
    else projView.folderPath = projView.folderPath.slice(0, Number(pNav.dataset.depth));
    return renderProjetos();
  }
  if (e.target.closest('[data-pf-new]')) { $('#fProjFolder').reset(); $('#fProjFolder').dataset.edit = ''; $('#bDelProjFolder').hidden = true; $('#dProjFolder').showModal(); return; }
  const pfOpen = e.target.closest('[data-pf-open]');
  if (pfOpen) { projView.folderPath.push(pfOpen.dataset.pfOpen); return renderProjetos(); }
  if (e.target.closest('[data-pi-new]')) { $('#fProjItem').reset(); $('#fProjItem').dataset.edit = ''; $('#bDelProjItem').hidden = true; $('#dProjItem').showModal(); return; }
  const piTog = e.target.closest('[data-pi-toggle]');
  if (piTog) {
    const p = db.projTree.find(x => x.id === projView.projectId); if (!p) return;
    const { current } = resolveProjectFolder(p, projView.folderPath);
    const it = (current.items || []).find(i => i.id === piTog.dataset.piToggle);
    if (it) it.done = !it.done; save(); return;
  }

  // Academia
  if (e.target.closest('[data-gym-new-group]')) { $('#fGymGroup').reset(); $('#fGymGroup').dataset.edit = ''; $('#bDelGymGroup').hidden = true; $('#dGymGroup').showModal(); return; }
  const gOpen = e.target.closest('[data-gym-open-group]');
  if (gOpen) { gymView = { type: 'group', groupId: gOpen.dataset.gymOpenGroup }; return renderAcademia(); }
  const gNav = e.target.closest('[data-gym-nav]');
  if (gNav) { gymView = gNav.dataset.gymNav === 'home' ? { type: 'home' } : { type: 'group', groupId: gNav.dataset.groupId }; return renderAcademia(); }
  const gNewW = e.target.closest('[data-gym-new-workout]');
  if (gNewW) { $('#fGymWorkout').reset(); $('#fGymWorkout').dataset.groupId = gNewW.dataset.gymNewWorkout; $('#fGymWorkout').dataset.edit = ''; $('#bDelGymWorkout').hidden = true; $('#dGymWorkout').showModal(); return; }
  const gOpenW = e.target.closest('[data-gym-open-workout]');
  if (gOpenW) { gymView = { type: 'workout', groupId: gOpenW.dataset.groupId, workoutId: gOpenW.dataset.gymOpenWorkout }; return renderAcademia(); }
  const gNewE = e.target.closest('[data-gym-new-ex]');
  if (gNewE) { $('#fGymExercise').reset(); $('#fGymExercise').dataset.groupId = gNewE.dataset.groupId; $('#fGymExercise').dataset.workoutId = gNewE.dataset.gymNewEx; $('#fGymExercise').dataset.edit = ''; $('#bDelGymExercise').hidden = true; pendingExercisePhoto = null; $('#gePhotoPreviewWrap').hidden = true; $('#gePhotoUploadBtn').hidden = false; $('#dGymExercise').showModal(); return; }
  const gSet = e.target.closest('[data-gym-set]');
  if (gSet) {
    let targetEx = null;
    for (const g of db.gym.groups) for (const w of g.workouts) { const f = w.exercises.find(ex => ex.id === gSet.dataset.exId); if (f) targetEx = f; }
    if (!targetEx) return;
    const arr = getExProgress(targetEx, gymDate), idx = Number(gSet.dataset.gymSet); arr[idx] = !arr[idx];
    if (!db.gym.progress[gymDate]) db.gym.progress[gymDate] = {};
    db.gym.progress[gymDate][targetEx.id] = arr; save(); return;
  }

  // Dinheiro
  const fnNew = e.target.closest('[data-fin-new]');
  if (fnNew) {
    const f = $('#fMoneyTx'); f.reset(); f.dataset.edit = '';
    const tp = fnNew.dataset.finNew; f.type.value = tp;
    $('#mtCategory').innerHTML = (db.finance.categories[tp] || []).map(c => `<option>${esc(c)}</option>`).join('');
    $('#mtPayment').innerHTML = PAYMENT_METHODS.map(p => `<option>${esc(p)}</option>`).join('');
    f.date.value = today; $('#bDelMoneyTx').hidden = true; $('#dMoneyTx').showModal(); return;
  }
  const fnM = e.target.closest('[data-fin-month]');
  if (fnM) { finMonth = shiftMonthKey(finMonth, Number(fnM.dataset.finMonth)); return renderDinheiro(); }
  const fnDel = e.target.closest('[data-fin-del]');
  if (fnDel) { db.finance.transactions = db.finance.transactions.filter(t => t.id !== fnDel.dataset.finDel); save(); toast('Excluído'); return; }

  // Gerais
  const t = e.target.closest('[data-tab],[data-nav],[data-d],[data-act],[data-goto],[data-close]');
  if (!t) return;
  const D = t.dataset;
  if (D.close !== undefined) t.closest('dialog').close();
  else if (D.tab) { db.prefs.tab = D.tab; save(); }
  else if (D.nav) { view = new Date(view.getFullYear(), view.getMonth() + (+D.nav), 1); renderCal(); }
  else if (D.goto) { sel = D.goto; view = parse(sel); view.setDate(1); save(); }
  else if (D.act === 'tog') {
    const now = new Date().toISOString();
    if (D.k === 't') { const x = db.tasks.find(i => i.id === D.id); if (x) { x.done = !x.done; x.doneAt = x.done ? now : null; } }
    else { const k = D.id + '|' + D.d; if (db.recDone[k]) delete db.recDone[k]; else db.recDone[k] = now; }
    save();
  } else if (D.act === 'edit') openTask({ k: D.k, id: D.id });
  else if (D.act === 'del') {
    openConfirm('Excluir?', 'Deseja remover este item?', () => {
      if (D.k === 'r') { db.rec = db.rec.filter(x => x.id !== D.id); } else { db.tasks = db.tasks.filter(x => x.id !== D.id); }
      save(); toast('Excluído');
    });
  } else if (D.act === 'new') openTask({ d: sel });
  else if (D.act === 'newrec') openTask({ d: sel, freq: 'daily' });
  else if (D.act === 'newnote') openNote();
  else if (D.act === 'editnote') openNote(D.id);
  else if (D.act === 'delnote') { openConfirm('Excluir anotação?', 'Remover permanentemente?', () => { db.notes = db.notes.filter(n => n.id !== D.id); save(); toast('Anotação excluída'); }); }
  else if (D.act === 'today') { sel = today; view = parse(today); view.setDate(1); save(); }
  else if (D.act === 'dates') $('#dDates').showModal();
  else if (D.act === 'notif') { const f = $('#fNotif'); f.on.checked = !!db.prefs.notif?.on; f.tm.value = db.prefs.notif?.time || '08:00'; f.scName.value = db.prefs.notif?.shortcutName || 'Criar alarme'; $('#dNotif').showModal(); }
  else if (D.act === 'delc') { db.custom = db.custom.filter(c => c.id !== D.id); save(); }
  else if (D.d) { sel = D.d; view = parse(sel); view.setDate(1); db.prefs.tab = 'diario'; save(); }
});

document.addEventListener('input', e => {
  if (e.target.id === 'recTitleInput' || e.target.id === 'recBodyInput') scheduleRecipeAutoSave();
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'gymDatePicker') { gymDate = t.value || today; renderAcademia(); }
  else if (t.name === 'fq') syncFreq();
  else if (t.id === 'expAllChk') $$('.exp-sec').forEach(c => { c.checked = t.checked; });
  else if (t.dataset.act === 'pause') { const r = db.rec.find(x => x.id === t.dataset.id); if (r) r.active = t.checked; save(); }
});

/* Submits de Projetos, Academia, Dinheiro */
$('#fProject').onsubmit = e => {
  e.preventDefault(); const f = e.target;
  db.projTree.push({ id: uid('prj'), name: f.name.value.trim(), desc: f.desc.value.trim(), start: f.start.value, due: f.due.value || '', color: f.color.value || PALETTE[0].value, folders: [], items: [], createdAt: Date.now() });
  $('#dProject').close(); save(); toast('Projeto criado');
};
$('#fProjFolder').onsubmit = e => {
  e.preventDefault(); const p = db.projTree.find(x => x.id === projView.projectId); if (!p) return;
  const { current } = resolveProjectFolder(p, projView.folderPath);
  if (!Array.isArray(current.folders)) current.folders = [];
  current.folders.push({ id: uid('fld'), name: e.target.name.value.trim(), desc: e.target.desc.value.trim(), folders: [], items: [] });
  $('#dProjFolder').close(); save(); toast('Pasta criada');
};
$('#fProjItem').onsubmit = e => {
  e.preventDefault(); const p = db.projTree.find(x => x.id === projView.projectId); if (!p) return;
  const { current } = resolveProjectFolder(p, projView.folderPath);
  if (!Array.isArray(current.items)) current.items = [];
  current.items.push({ id: uid('itm'), name: e.target.name.value.trim(), desc: e.target.desc.value.trim(), due: e.target.due.value || '', done: false });
  $('#dProjItem').close(); save(); toast('Item adicionado');
};
$('#fGymGroup').onsubmit = e => {
  e.preventDefault(); const f = e.target;
  db.gym.groups.push({ id: uid('grp'), name: f.name.value.trim(), desc: f.desc.value.trim(), weeklyGoal: +f.weeklyGoal.value || 5, workouts: [] });
  $('#dGymGroup').close(); save(); toast('Grupo criado');
};
$('#fGymWorkout').onsubmit = e => {
  e.preventDefault(); const f = e.target, g = db.gym.groups.find(x => x.id === f.dataset.groupId); if (!g) return;
  g.workouts.push({ id: uid('wrk'), name: f.name.value.trim(), desc: f.desc.value.trim(), exercises: [] });
  $('#dGymWorkout').close(); save(); toast('Treino criado');
};
$('#fGymExercise').onsubmit = e => {
  e.preventDefault(); const f = e.target, g = db.gym.groups.find(x => x.id === f.dataset.groupId), w = g?.workouts.find(x => x.id === f.dataset.workoutId); if (!w) return;
  w.exercises.push({ id: uid('ex'), name: f.name.value.trim(), sets: Math.max(1, +f.sets.value || 1), time: f.time.value || '', notes: f.notes.value.trim(), videoUrl: f.videoUrl.value.trim(), photo: pendingExercisePhoto });
  $('#dGymExercise').close(); save(); toast('Exercício adicionado');
};
$('#fMoneyTx').onsubmit = e => {
  e.preventDefault(); const f = e.target, cents = parseBRLToCents(f.amount.value, false); if (Number.isNaN(cents)) return toast('Valor inválido');
  db.finance.transactions.push({ id: uid('fin'), type: f.type.value, title: f.title.value.trim(), amountCents: cents, date: f.date.value, monthKey: f.date.value.slice(0, 7), category: f.category.value, payment: f.payment.value, notes: f.notes.value.trim() });
  finMonth = f.date.value.slice(0, 7); $('#dMoneyTx').close(); save(); toast('Registrado');
};
$('#fNotif').onsubmit = e => {
  e.preventDefault(); const f = e.target;
  db.prefs.notif = { on: f.on.checked, time: f.tm.value || '08:00', last: '', shortcutName: f.scName.value.trim() || 'Criar alarme' };
  $('#dNotif').close(); save(); toast('Lembretes salvos');
};

/* Exportar / Importar JSON */
$('#bExport').onclick = () => { $('#dExport').showModal(); };
$('#fExport').onsubmit = e => {
  e.preventDefault();
  const json = JSON.stringify(db, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = `organizador-pessoal-${iso(new Date())}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  $('#dExport').close(); toast('Backup JSON exportado');
};
$('#bImport').onclick = () => $('#fImport').click();
$('#fImport').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    pendingImportData = JSON.parse(await file.text());
    $('#importSummaryMsg').textContent = 'Deseja adicionar este arquivo aos seus dados atuais ou substituir tudo?';
    $('#dImportMode').showModal();
  } catch { toast('Arquivo JSON inválido'); }
  e.target.value = '';
};
$('#bImportReplace').onclick = () => {
  if (!pendingImportData) return;
  db = migrateData(pendingImportData); pendingImportData = null; $('#dImportMode').close(); save(); toast('Dados substituídos');
};
$('#bImportMerge').onclick = () => {
  if (!pendingImportData) return;
  const inc = pendingImportData;
  if (Array.isArray(inc.tasks)) inc.tasks.forEach(t => db.tasks.push({ ...t, id: uid('tsk') }));
  if (Array.isArray(inc.rec)) inc.rec.forEach(r => db.rec.push({ ...r, id: uid('rec') }));
  if (Array.isArray(inc.notes)) inc.notes.forEach(n => db.notes.push({ ...n, id: uid('nte') }));
  if (inc.recipes?.folders) inc.recipes.folders.forEach(f => db.recipes.folders.push({ ...f, id: uid('rf') }));
  if (Array.isArray(inc.goals)) inc.goals.forEach(g => db.goals.push({ ...g, id: uid('gol') }));
  if (Array.isArray(inc.projTree)) inc.projTree.forEach(p => db.projTree.push({ ...p, id: uid('prj') }));
  pendingImportData = null; $('#dImportMode').close(); save(); toast('Dados mesclados');
};

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

populateColorSelects();
handleIncomingUrlImport();
render();
