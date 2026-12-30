import { balancesAtDates, bookingKind, categoryPath, financeCategoryBranch, financeFormatMessage,
  financeTotals, parseBankExport, parseFinanceBalance, validFinanceCategory } from './finances.mjs';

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
  const marked = new Set();
  let editingBalance = false;

  function options(categories, kind, current) {
    return Object.entries(categories).filter(([, category]) => category.kind === kind)
      .sort(([a], [b]) => categoryPath(categories, a).localeCompare(categoryPath(categories, b), 'de'))
      .map(([id]) => `<option value="${html(id)}"${id === current ? ' selected' : ''}>${html(categoryPath(categories, id))}</option>`).join('');
  }

  function categoryEditor() {
    const { id, kind, name = '', parent = '' } = editor;
    return `<form data-category-form class="finance-category-form">
      <h2>${id ? 'Kategorie bearbeiten' : parent ? 'Unterkategorie anlegen' : 'Kategorie anlegen'}</h2>
      <p>${directions[kind]}${editor.bookings ? ` · ${editor.bookings.length} ausgewählt` : ''}</p>
      <label>Name <input name="name" required maxlength="100" value="${html(name)}"></label>
      <label>Oberkategorie <select name="parent"></select></label>
      <div class="actions"><button class="primary"${busy ? ' disabled' : ''}>Kategorie speichern</button>
      <button type="button" data-cancel-category${busy ? ' disabled' : ''}>Abbrechen</button></div>
    </form>`;
  }

  function balancePanel(balance, opening, openingDate) {
    const now = new Date();
    const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-');
    return `<section class="finance-balance" aria-label="Kontostand">
      <div><strong>Kontostand</strong><span>${balance ? `${money(balance.cents)} am ${html(dateLabel(balance.date))}` : 'Noch kein Kontostand eingetragen'}</span>
      ${opening !== undefined ? `<small>Berechneter Stand am ${html(dateLabel(openingDate))}: ${money(opening)}</small>` : ''}</div>
      <button type="button" data-edit-balance${busy ? ' disabled' : ''}>${balance ? 'Kontostand ändern' : 'Kontostand eingeben'}</button>
      ${editingBalance ? `<form data-balance-form class="finance-category-form">
        <label>Stichtag <input required type="date" name="date" max="${today}" value="${html(balance?.date ?? today)}"></label>
        <label>Kontostand in Euro <input required inputmode="decimal" name="amount"
          value="${balance ? (balance.cents / 100).toFixed(2).replace('.', ',') : ''}"></label>
        <small>Gib den Stand am Ende dieses Tages ein. Frühere Stände werden aus den importierten Buchungen zurückgerechnet und setzen vollständige Buchungen voraus.</small>
        <div class="actions"><button class="primary"${busy ? ' disabled' : ''}>Kontostand speichern</button>
        <button type="button" data-cancel-balance>Abbrechen</button></div></form>` : ''}</section>`;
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
    const { rows, categories, balance } = ledger;
    const years = [...new Set(rows.map(row => row.date.slice(0, 4)))].sort().reverse();
    if (!years.includes(activeYear)) activeYear = years[0];
    const visible = rows.filter(row => row.date.startsWith(activeYear ?? ''))
      .sort((a, b) => b.date.localeCompare(a.date) || b.valueDate.localeCompare(a.valueDate));
    const income = visible.filter(row => row.cents >= 0).reduce((sum, row) => sum + row.cents, 0);
    const expenses = visible.filter(row => row.cents < 0).reduce((sum, row) => sum + row.cents, 0);
    const openingDate = activeYear ? `${Number(activeYear) - 1}-12-31` : '';
    const balances = balancesAtDates(balance, rows, [...visible.map(row => row.date), openingDate].filter(Boolean));
    const selected = visible.filter(row => marked.has(row.id));
    const kind = selected.length ? bookingKind(selected[0].cents) : '';
    const mixed = selected.some(row => bookingKind(row.cents) !== kind);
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
      ${balancePanel(balance, balances.get(openingDate), openingDate)}
      <dl class="finance-summary"><div><dt>Einnahmen</dt><dd>${money(income)}</dd></div>
        <div><dt>Ausgaben</dt><dd>${money(expenses)}</dd></div>
        <div><dt>Saldo der Buchungen</dt><dd>${money(income + expenses)}</dd></div></dl>
      ${!visible.length ? '<p>Es sind noch keine Buchungen vorhanden.</p>' : section === 'totals'
    ? `<ul class="finance-rows">${financeTotals(visible, categories).map(group => `<li><div><small>${group.kind}</small>
        <strong>${html(group.name)}</strong></div><b>${money(group.cents)}</b></li>`).join('')}</ul>`
    : `${editor?.bookings ? categoryEditor() : ''}
      ${selected.length ? `<div class="finance-batch"><strong>${selected.length} ausgewählt</strong>
        <select data-batch-category aria-label="Kategorie für markierte Buchungen"${busy ? ' disabled' : ''}>
          <option value="" disabled selected>Kategorie wählen</option>
          <option value="unassign">Ohne Kategorie</option>${mixed ? '' : options(categories, kind)}
        </select>
        <button type="button" data-apply-batch${busy ? ' disabled' : ''}>Kategorie zuweisen</button>
        <button type="button" data-new-batch${busy || mixed ? ' disabled' : ''}>+ Kategorie</button>
        <button type="button" data-clear-batch>Auswahl aufheben</button>
        ${mixed ? '<small>Wähle für eine gemeinsame Kategorie nur Einnahmen oder nur Ausgaben aus.</small>' : ''}
      </div>` : ''}
      <ul class="finance-rows finance-bookings">${visible.map((row, index) => `<li>
        <input type="checkbox" data-mark-booking="${index}" aria-label="Buchung markieren: ${html(row.party || row.type || 'Buchung')} am ${html(dateLabel(row.date))}"
          ${marked.has(row.id) ? 'checked' : ''}${busy ? ' disabled' : ''}>
        <div><small>${html(dateLabel(row.date))}${row.valueDate && row.valueDate !== row.date ? ' · Wertstellung ' + html(dateLabel(row.valueDate)) : ''}</small>
        <strong>${html(row.party || row.type || 'Buchung')}</strong><span>${html(row.purpose)}</span>
        ${balances.has(row.date) ? `<small>Berechneter Tagesendstand: ${money(balances.get(row.date))}</small>` : ''}</div>
        <b class="${row.cents < 0 ? 'finance-expense' : 'finance-income'}">${money(row.cents)}</b>
        <select data-booking="${index}" aria-label="Kategorie für ${html(row.party || row.type || 'Buchung')} am ${html(dateLabel(row.date))}"${busy ? ' disabled' : ''}>
          <option value="">Ohne Kategorie</option>${options(categories, bookingKind(row.cents), row.category)}
          <option value="new-category">+ Kategorie anlegen</option>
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
      editor = undefined;
      draw();
    };
    const year = target.querySelector('[data-finance-year]');
    if (year) year.onchange = () => { activeYear = year.value; marked.clear(); editor = undefined; draw(); };
    if (year) bindBalance();
    for (const checkbox of target.querySelectorAll('[data-mark-booking]')) checkbox.onchange = () => {
      const { id } = visible[Number(checkbox.dataset.markBooking)];
      if (checkbox.checked) marked.add(id);
      else marked.delete(id);
      draw();
      target.querySelector(`[data-mark-booking="${checkbox.dataset.markBooking}"]`)?.focus({ preventScroll: true });
    };
    if (selected.length) {
      target.querySelector('[data-clear-batch]').onclick = () => { marked.clear(); draw(); };
      target.querySelector('[data-new-batch]').onclick = () => openEditor({ kind, bookings: selected });
      target.querySelector('[data-apply-batch]').onclick = () => {
        const category = target.querySelector('[data-batch-category]').value;
        if (category) assignCategories(selected, category === 'unassign' ? '' : category);
        else target.querySelector('[data-batch-category]').focus();
      };
    }
    for (const select of target.querySelectorAll('[data-booking]')) select.onchange = () => {
      const row = visible[Number(select.dataset.booking)];
      if (select.value === 'new-category') openEditor({ kind: bookingKind(row.cents), bookings: [row] });
      else assignCategories([row], select.value);
    };
    if (section === 'categories') bindCategories(categories, rows);
    bindCategoryEditor(categories);
  }

  function openEditor(next) {
    editor = next;
    status = '';
    draw();
    target.querySelector('[data-category-form] [name="name"]')?.focus();
  }

  function bindBalance() {
    target.querySelector('[data-edit-balance]').onclick = () => { editingBalance = true; draw(); };
    const form = target.querySelector('[data-balance-form]');
    if (!form) return;
    form.querySelector('[data-cancel-balance]').onclick = () => { editingBalance = false; draw(); };
    form.onsubmit = event => {
      event.preventDefault();
      const balance = parseFinanceBalance(form.elements.date.value, form.elements.amount.value);
      if (!balance) {
        form.elements.amount.setCustomValidity('Bitte gib einen gültigen Eurobetrag ein, zum Beispiel 2.450,00.');
        form.elements.amount.reportValidity();
        return;
      }
      void perform(async () => {
        await cloud.saveFinanceBalance(balance);
        editingBalance = false;
        return 'Kontostand gespeichert.';
      }, 'Der Kontostand konnte nicht gespeichert werden.');
    };
    form.elements.amount.oninput = () => form.elements.amount.setCustomValidity('');
  }

  function assignCategories(rows, id, category) {
    void perform(async () => {
      await cloud.assignFinanceCategories(rows, id, category);
      for (const row of rows) marked.delete(row.id);
      if (category) editor = undefined;
      return rows.length === 1 ? 'Kategorie zugeordnet.' : `Kategorie für ${rows.length} Buchungen zugeordnet.`;
    }, 'Die Kategorie konnte nicht zugeordnet werden. Prüfe, ob die Buchungen inzwischen geändert wurden.');
  }

  function bindCategories(categories, rows) {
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
  }

  function bindCategoryEditor(categories) {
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
      if (editor.bookings) {
        assignCategories(editor.bookings, id, category);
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
