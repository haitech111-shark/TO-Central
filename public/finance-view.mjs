import { categoryPath, financeCategoryBranch, financeFormatMessage, financeTotals, parseBankExport,
  validFinanceCategory } from './finances.mjs';

const currency = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const money = cents => currency.format(cents / 100);
const dateLabel = iso => iso.split('-').reverse().join('.');
const directions = { income: 'Einnahmen', expense: 'Ausgaben' };

export function createFinanceView({ cloud, account, sandbox, html }) {
  let target;
  let ledger;
  let activeYear;
  let status = '';
  let busy = false;
  let section = 'bookings';
  let editor;

  function options(categories, kind, current) {
    return Object.entries(categories).filter(([, category]) => category.kind === kind)
      .sort(([a], [b]) => categoryPath(categories, a).localeCompare(categoryPath(categories, b), 'de'))
      .map(([id]) => `<option value="${html(id)}"${id === current ? ' selected' : ''}>${html(categoryPath(categories, id))}</option>`).join('');
  }

  function categoryEditor() {
    const { id, kind, name = '', parent = '' } = editor;
    return `<form data-category-form class="finance-category-form">
      <h2>${id ? 'Kategorie bearbeiten' : parent ? 'Unterkategorie anlegen' : 'Kategorie anlegen'}</h2>
      <p>${directions[kind]}</p>
      <label>Name <input name="name" required maxlength="100" value="${html(name)}"></label>
      <label>Oberkategorie <select name="parent"></select></label>
      <div class="actions"><button class="primary"${busy ? ' disabled' : ''}>Kategorie speichern</button>
      <button type="button" data-cancel-category${busy ? ' disabled' : ''}>Abbrechen</button></div>
    </form>`;
  }

  function categoryManager(categories, rows) {
    const entries = Object.entries(categories).sort(([, a], [, b]) => a.name.localeCompare(b.name, 'de'));
    const usage = new Map();
    for (const { category } of rows) usage.set(category, (usage.get(category) ?? 0) + 1);
    const renderEntry = ([id, category], children = []) => {
      const label = html(categoryPath(categories, id));
      const count = usage.get(id) ?? 0;
      const disabled = busy ? ' disabled' : '';
      return `<li><div class="finance-category-row"><div><strong>${html(category.name)}</strong>
        <small>${count} ${count === 1 ? 'Buchung' : 'Buchungen'}</small></div>
        <div class="actions">
          ${!category.parent ? `<button type="button" data-add-subcategory="${html(id)}" aria-label="Unterkategorie für ${label} anlegen"${disabled}>+ Unterkategorie</button>` : ''}
          <button type="button" data-edit-category="${html(id)}" aria-label="${label} bearbeiten"${disabled}>Bearbeiten</button>
          <button type="button" data-delete-category="${html(id)}" aria-label="${label} löschen"${disabled}>Löschen</button>
        </div></div>
        ${children.length ? `<ul aria-label="Unterkategorien für ${label}">${children.map(child => renderEntry(child)).join('')}</ul>` : ''}</li>`;
    };
    return `${editor ? categoryEditor() : ''}<div class="finance-category-groups">
      ${Object.entries(directions).map(([kind, label]) => {
        const roots = entries.filter(([, entry]) => entry.kind === kind && !entry.parent);
        return `<section class="finance-category-group" data-kind="${kind}" aria-label="${label}">
          <header><h2>${label}</h2><button type="button" data-add-category="${kind}"${busy ? ' disabled' : ''}>+ Kategorie</button></header>
          ${roots.length ? `<ul>${roots.map(root => renderEntry(root, entries.filter(([, entry]) => entry.parent === root[0]))).join('')}</ul>`
            : '<p>Keine Kategorien vorhanden.</p>'}
        </section>`;
      }).join('')}</div>`;
  }

  function draw() {
    if (!target) return;
    if (!ledger) {
      target.innerHTML = `<header><h1>Finanzen</h1></header><p role="status">${html(status || 'Buchungen werden geladen …')}</p>`;
      return;
    }
    const { rows, categories } = ledger;
    const years = [...new Set(rows.map(row => row.date.slice(0, 4)))].sort().reverse();
    if (!years.includes(activeYear)) activeYear = years[0];
    const visible = rows.filter(row => row.date.startsWith(activeYear ?? ''))
      .sort((a, b) => b.date.localeCompare(a.date) || b.valueDate.localeCompare(a.valueDate));
    const income = visible.filter(row => row.cents >= 0).reduce((sum, row) => sum + row.cents, 0);
    const expenses = visible.filter(row => row.cents < 0).reduce((sum, row) => sum + row.cents, 0);
    target.innerHTML = `<section class="finance-view"><header><div><h1>Finanzen</h1></div>
      <button type="button" class="primary" data-bank-import${busy ? ' disabled' : ''}>Bankumsätze importieren</button>
      <input type="file" data-bank-file accept=".csv,text/csv" hidden>
      </header><p role="status">${html(status)}</p>
      ${sandbox ? '<p>In der Testumgebung werden importierte Beträge und Buchungstexte durch Beispiele ersetzt.</p>' : ''}
      <div class="actions finance-nav">${Object.entries({ bookings: 'Buchungen', totals: 'Jahresauswertung', categories: 'Kategorien' })
    .map(([key, label]) => `<button type="button" data-finance-section="${key}" aria-pressed="${section === key}">${label}</button>`).join('')}</div>
      ${section === 'categories' ? categoryManager(categories, rows) : `<label class="finance-year">Jahr
        <select data-finance-year${years.length ? '' : ' disabled'}>${years.map(year =>
          `<option value="${html(year)}"${year === activeYear ? ' selected' : ''}>${html(year)}</option>`).join('')}</select></label>
      <dl class="finance-summary"><div><dt>Einnahmen</dt><dd>${money(income)}</dd></div>
        <div><dt>Ausgaben</dt><dd>${money(expenses)}</dd></div>
        <div><dt>Saldo der Buchungen</dt><dd>${money(income + expenses)}</dd></div></dl>
      ${!visible.length ? '<p>Es sind noch keine Buchungen vorhanden.</p>' : section === 'totals'
    ? `<ul class="finance-rows">${financeTotals(visible, categories).map(group => `<li><div><small>${group.kind}</small>
        <strong>${html(group.name)}</strong></div><b>${money(group.cents)}</b></li>`).join('')}</ul>`
    : `<ul class="finance-rows">${visible.map((row, index) => `<li>
        <div><small>${html(dateLabel(row.date))}${row.valueDate && row.valueDate !== row.date ? ' · Wertstellung ' + html(dateLabel(row.valueDate)) : ''}</small>
        <strong>${html(row.party || row.type || 'Buchung')}</strong><span>${html(row.purpose)}</span></div>
        <b class="${row.cents < 0 ? 'finance-expense' : 'finance-income'}">${money(row.cents)}</b>
        <select data-booking="${index}" aria-label="Kategorie für ${html(row.party || row.type || 'Buchung')} am ${html(dateLabel(row.date))}"${busy ? ' disabled' : ''}>
          <option value="">Ohne Kategorie</option>${options(categories, row.cents < 0 ? 'expense' : 'income', row.category)}
        </select></li>`).join('')}</ul>`}`}</section>`;

    const file = target.querySelector('[data-bank-file]');
    target.querySelector('[data-bank-import]').onclick = () => file.click();
    file.onchange = async () => {
      if (!file.files[0] || busy) return;
      let imported;
      try { imported = parseBankExport(await file.files[0].arrayBuffer()); }
      catch { status = financeFormatMessage; draw(); return; }
      await perform(async () => {
        const count = await cloud.importFinances(imported);
        return count === 0 ? 'Keine neuen Buchungen gefunden.'
          : count === 1 ? '1 neue Buchung importiert.' : `${count} neue Buchungen importiert.`;
      }, 'Der Import konnte nicht abgeschlossen werden. Dieselbe Datei kann erneut importiert werden.');
    };
    for (const button of target.querySelectorAll('[data-finance-section]')) button.onclick = () => {
      section = button.dataset.financeSection;
      draw();
    };
    const year = target.querySelector('[data-finance-year]');
    if (year) year.onchange = () => { activeYear = year.value; draw(); };
    for (const select of target.querySelectorAll('[data-booking]')) select.onchange = () => {
      const row = visible[Number(select.dataset.booking)];
      void perform(async () => {
        await cloud.assignFinanceCategory(row.month, row.id, select.value);
        return 'Kategorie zugeordnet.';
      }, 'Die Kategorie konnte nicht zugeordnet werden.');
    };
    if (section === 'categories') bindCategories(categories, rows);
  }

  function bindCategories(categories, rows) {
    function openEditor(next) {
      editor = next;
      status = '';
      draw();
      target.querySelector('[data-category-form] [name="name"]')?.focus();
    }
    for (const button of target.querySelectorAll('[data-add-category], [data-add-subcategory], [data-edit-category], [data-delete-category]')) {
      const { addCategory, addSubcategory, editCategory, deleteCategory } = button.dataset;
      button.onclick = () => {
        if (addCategory) return openEditor({ kind: addCategory });
        if (addSubcategory) return openEditor({ kind: categories[addSubcategory].kind, parent: addSubcategory });
        if (editCategory) return openEditor({ ...categories[editCategory], id: editCategory });
        const branch = financeCategoryBranch(categories, deleteCategory);
        const count = rows.filter(row => branch.includes(row.category)).length;
        const children = branch.length === 2 ? ' und 1 Unterkategorie'
          : branch.length > 2 ? ` und ${branch.length - 1} Unterkategorien` : '';
        const assignments = count === 1 ? '1 Buchungszuordnung entfällt.' : `${count} Buchungszuordnungen entfallen.`;
        if (!window.confirm(`„${categoryPath(categories, deleteCategory)}“${children} löschen? ${assignments} Die Buchungen bleiben erhalten.`)) return;
        void perform(async () => {
          await cloud.deleteFinanceCategory(deleteCategory, branch);
          if (branch.includes(editor?.id) || branch.includes(editor?.parent)) editor = undefined;
          return 'Kategorie gelöscht.';
        }, 'Die Kategorie konnte nicht gelöscht werden. Prüfe, ob sich die Unterkategorien inzwischen geändert haben.');
      };
    }
    const form = target.querySelector('[data-category-form]');
    if (!form) return;
    form.querySelector('[data-cancel-category]').onclick = () => { editor = undefined; draw(); };
    const parent = form.elements.parent;
    const roots = Object.fromEntries(Object.entries(categories).filter(([id, entry]) => id !== editor.id && !entry.parent));
    parent.innerHTML = '<option value="">Keine</option>' + options(roots, editor.kind, editor.parent);
    parent.disabled = Boolean(editor.id && financeCategoryBranch(categories, editor.id).length > 1);
    form.onsubmit = event => {
      event.preventDefault();
      const category = { name: form.elements.name.value.trim(), kind: editor.kind, parent: parent.value };
      const id = editor.id || crypto.randomUUID();
      editor = { ...editor, ...category };
      if (!validFinanceCategory(categories, id, category)) {
        status = 'Prüfe den Namen und die Oberkategorie. Namen müssen innerhalb derselben Gruppe eindeutig sein.';
        draw();
        return;
      }
      void perform(async () => {
        await cloud.saveFinanceCategory(id, category, Boolean(editor.id));
        editor = undefined;
        return 'Kategorie gespeichert.';
      }, 'Die Kategorie konnte nicht gespeichert werden.');
    };
  }

  async function perform(action, error) {
    if (busy || !target) return;
    busy = true;
    draw();
    try { status = await action(); }
    catch { status = error; }
    try { ledger = await cloud.loadFinances(); }
    catch { status += ' Die Buchungen konnten nicht neu geladen werden.'; }
    busy = false;
    draw();
  }

  return {
    account,
    close() { target = undefined; },
    render(container) {
      const firstRender = !target;
      target = container;
      draw();
      if (firstRender) void cloud.loadFinances()
        .then(data => { ledger = data; draw(); })
        .catch(() => { status = 'Die Finanzdaten konnten nicht geladen werden.'; draw(); });
    },
  };
}
