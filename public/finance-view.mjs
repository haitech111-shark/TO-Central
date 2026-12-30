import { categoryPath, financeFormatMessage, financeTotals, parseBankExport } from './finances.mjs';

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
  let editId = '';

  function options(categories, kind, current) {
    return Object.entries(categories).filter(([, category]) => category.kind === kind)
      .sort(([a], [b]) => categoryPath(categories, a).localeCompare(categoryPath(categories, b), 'de'))
      .map(([id]) => `<option value="${html(id)}"${id === current ? ' selected' : ''}>${html(categoryPath(categories, id))}</option>`).join('');
  }

  function categoryEditor(categories) {
    const current = categories[editId];
    return `<form data-category-form class="finance-category-form">
      <label>Kategorie <select data-edit-category><option value="">Neue Kategorie</option>
      ${Object.entries(directions).map(([kind, label]) => `<optgroup label="${label}">${options(categories, kind, editId)}</optgroup>`).join('')}</select></label>
      <label>Name <input name="name" required maxlength="100" value="${html(current?.name ?? '')}"></label>
      <label>Art <select name="kind"${current ? ' disabled' : ''}>
        ${Object.entries(directions).map(([kind, label]) => `<option value="${kind}"${current?.kind === kind ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
      <label>Oberkategorie <select name="parent"></select></label>
      <button class="primary"${busy ? ' disabled' : ''}>Kategorie speichern</button>
    </form>`;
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
      ${section === 'categories' ? categoryEditor(categories) : `<label class="finance-year">Jahr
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
    const form = target.querySelector('[data-category-form]');
    if (!form) return;
    const selection = form.querySelector('[data-edit-category]');
    selection.onchange = () => { editId = selection.value; draw(); };
    const kind = form.elements.kind;
    const parent = form.elements.parent;
    function updateParents() {
      const roots = Object.fromEntries(Object.entries(categories).filter(([id, entry]) => id !== editId && !entry.parent));
      parent.innerHTML = '<option value="">Keine</option>' + options(roots, kind.value, categories[editId]?.parent);
      parent.disabled = Object.values(categories).some(entry => entry.parent && entry.parent === editId);
    }
    updateParents();
    kind.onchange = updateParents;
    form.onsubmit = event => {
      event.preventDefault();
      const category = { name: form.elements.name.value.trim(), kind: kind.value, parent: parent.value };
      if (!category.name) return;
      void perform(async () => {
        await cloud.saveFinanceCategory(editId || crypto.randomUUID(), category);
        editId = '';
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
