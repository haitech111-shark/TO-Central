export function settingsSections({ hosted, admin, planner }) {
  return [
    { id: 'ansicht', title: 'Darstellung', detail: 'Desktop- und Mobilansicht, App-Installation', icon: '▣' },
    { id: 'umgebung', title: 'Umgebung', detail: 'Produktion und Testumgebung', icon: '⇄' },
    ...(planner ? [{ id: 'setlisten', title: 'Setlisten', detail: 'Farben und Markierungen', icon: '☷' }] : []),
    ...(hosted && admin ? [
      { id: 'mitglieder', title: 'Mitgliederverwaltung', detail: 'Konten, Rollen, Bereichsrechte und Umfrageteilnehmende', icon: '◎' },
      { id: 'kalender', title: 'Bandkalender', detail: 'Kalender-IDs für Anfragen, Gigs und Proben', icon: '▦' },
      { id: 'vertragsordner', title: 'Vertragsordner', detail: 'Drive-Ziele für gesendete und unterschriebene Verträge', icon: '▤' },
      { id: 'backups', title: 'Backups', detail: 'Produktivdaten sichern und wiederherstellen', icon: '↓' },
    ] : []),
  ];
}

export function settingsHref(section) {
  return section ? `#einstellungen?bereich=${section}` : '#einstellungen';
}

export function renderSettingsView(target, sections, active, mobile, html) {
  target.innerHTML = `<section class="settings-page" data-settings-section="${html(active?.id ?? '')}">
    ${active ? '<a class="settings-back" href="#einstellungen">‹ Alle Einstellungen</a>' : '<header><h1>Einstellungen</h1></header>'}
    <div class="settings-layout">
      ${!mobile || !active ? `<nav class="settings-menu" aria-label="Einstellungsbereiche">
        ${sections.map(section => `<a href="${settingsHref(section.id)}" ${section === active ? 'aria-current="page"' : ''}>
          <span class="settings-icon" aria-hidden="true">${section.icon}</span>
          <span><strong>${html(section.title)}</strong><small>${html(section.detail)}</small></span>
          <span class="settings-chevron" aria-hidden="true">›</span>
        </a>`).join('')}
      </nav>` : ''}
      ${active ? '<section class="settings-content"></section>' : ''}
    </div>
  </section>`;
  return target.querySelector('.settings-content');
}
