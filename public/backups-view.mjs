import { connectBackupDrive, prepareDrivePicker } from './google-drive-backups.mjs';

export function createBackupsView({ cloud, account, html }) {
  let folder;
  let files = [];
  let selected = '';
  let status = '';
  let busy = false;
  let container;
  const allowed = account.email?.toLowerCase() === 'toern.on.band@gmail.com';
  const folderKey = 'to-central-backups-folder';
  const date = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'medium' });

  function draw() {
    if (!container?.querySelector('#production-backups')) return;
    render(container);
  }

  async function run(work, progress, failure) {
    if (busy) return;
    busy = true;
    status = progress;
    draw();
    try { await work(); }
    catch (error) {
      status = failure + (error.message ? ' (' + error.message + ')' : '');
    } finally {
      busy = false;
      draw();
    }
  }

  function render(target) {
    container = target;
    target.innerHTML = `<section id="production-backups" class="mobile-screen">
      <header><div><h1>Backups</h1><p class="subtle">Produktivdaten in Google Drive · 22_Backups</p></div></header>
      ${allowed ? `<div class="actions">
        ${folder ? `<button data-backup="save" ${busy ? 'disabled' : ''}>Backup speichern</button>
          <button data-backup="restore" ${busy || !selected ? 'disabled' : ''}>Backup laden</button>
          <button data-backup="disconnect" ${busy ? 'disabled' : ''}>Drive-Verbindung trennen</button>`
        : `<button data-backup="connect" ${busy ? 'disabled' : ''}>Google Drive verbinden</button>`}
      </div>
      <p role="status">${html(status)}</p>
      ${folder ? files.length ? `<fieldset class="backup-files"><legend>Gespeicherte Backups</legend>
        ${files.map(file => `<label class="backup-file">
          <input name="backupFile" type="radio" value="${html(file.id)}" ${selected === file.id ? 'checked' : ''} ${busy ? 'disabled' : ''}>
          <strong>${html(file.name.replace(/\.json$/i, ''))}</strong><time datetime="${html(file.createdTime)}">${html(date.format(new Date(file.createdTime)))}</time>
        </label>`).join('')}</fieldset>` : '<p>Im Ordner sind noch keine Backups vorhanden.</p>' : ''}
      ` : '<p>Melde dich in TO-Central mit dem Bandkonto toern.on.band@gmail.com an, um auf die Backups zuzugreifen.</p>'}
    </section>`;
    target.querySelector('[data-backup=disconnect]')?.addEventListener('click', () => {
      folder = undefined;
      files = [];
      selected = '';
      status = '';
      draw();
    });
    target.querySelector('[data-backup=connect]')?.addEventListener('click', () => void run(async () => {
      const drive = connectBackupDrive(await cloud.authorizeDrive());
      let id = localStorage.getItem(folderKey);
      if (id) {
        try { folder = await drive.openFolder(id); }
        catch { localStorage.removeItem(folderKey); id = null; }
      }
      if (!id) {
        await prepareDrivePicker();
        id = await drive.chooseFolder();
        if (id) {
          folder = await drive.openFolder(id);
          localStorage.setItem(folderKey, id);
        }
      }
      if (folder) files = await folder.list();
      status = folder ? 'Google Drive ist verbunden.' : 'Ordnerauswahl abgebrochen.';
    }, 'Google Drive wird verbunden …', 'Google Drive konnte nicht verbunden werden.'));
    target.querySelector('[data-backup=save]')?.addEventListener('click', () => {
      const name = window.prompt('Name des Backups', 'TO-Central ' + new Date().toLocaleDateString('de-DE'))?.trim();
      if (!name) return;
      if (name.length > 120) { status = 'Der Name darf höchstens 120 Zeichen lang sein.'; draw(); return; }
      void run(async () => {
        const saved = await folder.save(name, await cloud.exportProduction());
        files = [saved, ...files];
        selected = saved.id;
        status = 'Das Backup wurde in Google Drive gespeichert.';
      }, 'Backup wird gespeichert …', 'Das Backup konnte nicht gespeichert werden.');
    });
    target.querySelector('[data-backup=restore]')?.addEventListener('click', () => {
      const file = files.find(item => item.id === selected);
      if (!file || !window.confirm(`„${file.name}“ laden? Die aktuellen Setlisten und Gig-Daten in der Produktivumgebung werden durch das Backup ersetzt. Google-Kalender-Einträge werden dabei nicht geändert.`)) return;
      void run(async () => {
        await cloud.restoreProduction(await folder.load(file.id));
        status = 'Das Backup wurde in der Produktivumgebung wiederhergestellt.';
      }, 'Backup wird geladen …', 'Das Backup konnte nicht wiederhergestellt werden.');
    });
    for (const radio of target.querySelectorAll('input[name=backupFile]')) {
      radio.addEventListener('change', () => {
        selected = radio.value;
        target.querySelector('[data-backup=restore]').disabled = false;
      });
    }
  }

  return { account, render };
}
