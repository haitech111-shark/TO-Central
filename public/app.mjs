import { demo } from './demo.mjs';
import { readPlan, placeSong, exportRows, sheetRoles, setOverviewPosition, overviewColumns, collectionSets, saveCollection, addSet, removeSet, markingId, markings, defaultSongDuration, validSongDuration, setDurationLabel } from './planner.mjs';
import { makeOverviewPdf } from './overview-pdf.mjs';
import { changeGigChecklist, gigChecklist, gigPollAccepted, gigStatuses, prepareGig, preparePlanning, planningFields, planningEmailFields, splitPlanningEmails, statusHistory, nextGigAction } from './gigs.mjs';
import { defaultGigTaxRates, gigAmounts } from './gig-finances.mjs';
import { createFinanceView } from './finance-view.mjs';
import { changeGigContract, gigContractFields, isContractLink, parseContractRows, sandboxContractFolder, splitContractLinks } from './gig-contracts.mjs';
import { connectContractDrive } from './google-drive-contracts.mjs';
import { gigPlayDays, gigPlayTimeLabels } from './gig-play-times.mjs';
import { calendarTarget, needsCalendarSync, removeGigCalendarEvents, syncCalendarEvent } from './gig-calendar.mjs';
import { googleCalendar } from './google-calendar.mjs';
import { areaNames, defaultAccess, canAccessArea } from './access.mjs';
import { createGigBackup, readGigBackup } from './gig-backup.mjs';
import { createBackupsView } from './backups-view.mjs';
import { createRehearsalView } from './rehearsal-view.mjs';
import { renderSettingsView, settingsHref, settingsSections } from './settings-view.mjs';
import { gigDateRangeLabel, pollDateLabel, pollDays, pollReminderText, pollShareText, pollSlot, sameGigDates } from './gig-poll.mjs';
import { sandboxGig, sandboxHistory, sandboxPlanning } from './sandbox.mjs';

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const status = document.querySelector('#status');
const sandboxMode = new URLSearchParams(location.search).get('umgebung') === 'test';
const fieldScope = sandboxMode ? 'test-' : '';
const storageKey = `to-central-${fieldScope}plan-v1`;
const gigStorageKey = `to-central-${fieldScope}gigs-v1`;
const planningStorageKey = `to-central-${fieldScope}gig-planning-v1`;
let sandboxGeneration;
let stopWatchingSandbox;
let refreshingSandbox = false;
const plannerModeKey = 'to-central-planner-mode';
const narrowScreen = matchMedia('(max-width: 580px), (max-width: 960px) and (hover: none) and (pointer: coarse)');
let plannerModePreference;
try {
  const savedMode = localStorage.getItem(plannerModeKey);
  if (savedMode === 'mobile' || savedMode === 'desktop') plannerModePreference = savedMode;
} catch {
  // The automatic layout still works when browser storage is unavailable.
}

function plannerMode() {
  return plannerModePreference ?? (narrowScreen.matches ? 'mobile' : 'desktop');
}

let installPrompt;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
});
window.addEventListener('appinstalled', () => { installPrompt = undefined; render(); });
const hosted = !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const emptySharedPlan = { version: 1, id: 'to-central-band', songs: [], sets: [] };
const pages = areaNames;
const abbreviations = { Default: 'D', Guitar: 'G', Bass: 'B', Drums: 'Dr', Vocal: 'V', Keys: 'K' };
const html = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const id = () => crypto.randomUUID();

let plan = demo;
let previous;
let undoRevision;
let query = '';
let sortDirection = 1;
const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });
const collapsedSets = new Set();
let boardOrder = [];
let selectedCollectionId = '';
let preview = false;
let mobileQuery = '';
let mobileReordering = false;
let dragged;
let setScrollFrame;
let setScrollSpeed = 0;
let statusTimer;
let cloud;
let user;
let stopWatching;
let stopWatchingGigs;
let gigs;
let gigError = false;
let gigFilter = '';
let stopWatchingCalendarConfig;
let calendarConfig;
let calendarToken;
let calendarConnecting = false;
const calendarSyncs = new Set();
let revision;
let saving = false;
let accessState = 'loading';
let memberAdmin = false;
let memberOrganization = false;
let accessMatrix;
let planReady = !hosted;
let currentPage;
let planningGigId;
let planningHistoryVersion;
let previousGigTasksOpen = false;
let pollView;
let planningData;
let planningError = false;
let contractDriveSession;
let contractFolders;
let stopWatchingContractFolders;
let currentSettingsSection;
const contractTransfers = new Set();
const pendingContractUploads = new Map();
let stopWatchingPlanning;
const collapsedHistory = new Set();
let activeDictation;
let ownAlias = '';
let ownUidAdmin = false;
let memberList;
let presenceSession;
let onlineMembers = [];
let editorUid;
const editActions = new Set(['song', 'set', 'collection-new', 'collection-edit', 'position', 'move', 'undo', 'markings',
  'mobile-add', 'mobile-picker', 'mobile-pick-song', 'mobile-reorder', 'mobile-up', 'mobile-down']);
const sheets = new Map();

function message(text) {
  status.textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { status.textContent = ''; }, 6000);
}

if (!hosted) {
  try {
    gigs = JSON.parse(localStorage.getItem(gigStorageKey) ?? '[]');
    if (!Array.isArray(gigs)) throw new Error('Invalid local gig board.');
  } catch {
    gigs = [];
    gigError = true;
  }
}

try {
  const saved = hosted ? null : localStorage.getItem(storageKey);
  if (saved) plan = readPlan(JSON.parse(saved));
} catch {
  message('Der gespeicherte Plan konnte nicht geladen werden.');
}

async function change(next, { undo = false } = {}) {
  if (next === plan) return true;
  if (hosted) {
    if (!requireEditor()) return false;
    if (accessState !== 'ready' || saving) {
      message('Der Bandplan ist gerade nicht zum Speichern bereit.');
      return false;
    }
    saving = true;
    const account = user;
    const currentPlan = plan;
    const expectedRevision = revision;
    try {
      const result = await cloud.save(next, expectedRevision);
      if (result === 'editor') return requireEditor(true);
      if (result) {
        if (user === account && accessState === 'ready' && revision <= expectedRevision + 1) {
          previous = undo ? undefined : currentPlan;
          undoRevision = undo ? undefined : expectedRevision + 1;
        }
        return true;
      }
      message('Der Bandplan wurde inzwischen geändert. Bitte versuche es mit dem aktuellen Stand erneut.');
    } catch {
      message('Die Änderung konnte nicht gespeichert werden. Prüfe Verbindung, Freigabe und Plangröße.');
    } finally {
      saving = false;
      if (user === account && accessState === 'ready') render();
    }
    return false;
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    message('Der Plan konnte auf diesem Gerät nicht gespeichert werden.');
    return false;
  }
  previous = undo ? undefined : plan;
  plan = next;
  render();
  return true;
}

function renderAccess() {
  const descriptions = {
    loading: 'Der Zugang zum Bandplan wird geprüft.',
    signedOut: 'Melde dich mit deinem Google-Konto an.',
    denied: 'Für dieses Konto ist noch keine Freigabe hinterlegt. Bitte melde dich mit der Google-Adresse an, die du der Band gegeben hast.',
    error: 'Der Bandplan konnte gerade nicht geladen werden.',
  };
  app.innerHTML = `<header><div><h1>Setlisten</h1><p class="subtle">${descriptions[accessState]}</p>
    ${accessState === 'denied' && user?.email ? `<p class="subtle">Angemeldet als ${html(user.email)}</p>` : ''}
    </div><div class="actions">
    ${user ? logoutButton() : cloud && accessState === 'signedOut' ? button('Mit Google anmelden', 'login', 'class="primary"') : ''}
    ${accessState === 'signedOut' ? installButton() : ''}
    ${reloadButton()}
    </div></header>`;
}

async function startHostedPlan() {
  try {
    const { connectPlan } = await import('./firebase-plan.mjs');
    cloud = await connectPlan({ sandbox: sandboxMode });
    cloud.observeUser(account => {
      stopWatching?.();
      stopWatching = undefined;
      stopWatchingSandbox?.();
      stopWatchingSandbox = undefined;
      sandboxGeneration = undefined;
      stopWatchingGigs?.();
      stopPlanning();
      stopWatchingContractFolders?.();
      stopWatchingContractFolders = undefined;
      contractFolders = undefined;
      stopPollView();
      stopWatchingGigs = undefined;
      stopCalendar();
      gigs = undefined;
      gigError = false;
      gigFilter = '';
      stopPresence();
      if (dialog.open) dialog.close();
      if (user?.uid !== account?.uid) {
        contractDriveSession = undefined;
        pendingContractUploads.clear();
      }
      user = account;
      memberAdmin = false;
      memberOrganization = false;
      accessMatrix = undefined;
      planReady = false;
      ownAlias = '';
      ownUidAdmin = false;
      memberList = undefined;
      plan = emptySharedPlan;
      revision = undefined;
      previous = undefined;
      undoRevision = undefined;
      selectedCollectionId = '';
      boardOrder = [];
      collapsedSets.clear();
      query = '';
      preview = false;
      mobileQuery = '';
      mobileReordering = false;
      accessState = account ? 'loading' : 'signedOut';
      render();
      if (!account) return;
      void cloud.readMemberProfile(account.uid).then(async profile => {
        if (user !== account) return;
        if (!profile.enabled) { accessState = 'denied'; render(); return; }
        const matrix = await cloud.readAccessMatrix();
        const generation = sandboxMode ? await cloud.initializeSandbox() : undefined;
        if (user !== account) return;
        memberAdmin = profile.admin;
        memberOrganization = profile.organization;
        ownAlias = profile.alias;
        ownUidAdmin = profile.uidAdmin;
        accessMatrix = matrix;
        sandboxGeneration = generation;
        accessState = 'ready';
        if (!sandboxMode && memberAdmin && isMembersSettingsRoute()) void refreshMembers();
        render();
        if (sandboxMode) {
          stopWatchingSandbox = cloud.watchSandbox(current => {
            if (user === account && current !== generation) location.reload();
          }, () => message('Der Stand der Testumgebung konnte nicht geprüft werden.'));
        }
        if ((!sandboxMode || generation) && areaAvailable('planer')) startPlanWatching(account);
      }).catch(error => {
        if (user !== account) return;
        accessState = error.code === 'permission-denied' ? 'denied' : 'error';
        render();
      });
    });
  } catch {
    accessState = 'error';
    render();
  }
}

function areaAvailable(area) {
  const role = memberAdmin ? 'admin' : memberOrganization ? 'organization' : 'member';
  return !hosted || canAccessArea(accessMatrix, role, area);
}

function startPlanWatching(account) {
  stopWatching = cloud.watch((next, nextRevision) => {
        if (user !== account || revision === nextRevision) return;
        if (dialog.open && !saving && dialog.dataset.area !== 'gigs') dialog.close();
        plan = next ?? emptySharedPlan;
        revision = nextRevision;
        if (undoRevision !== undefined && nextRevision > undoRevision) {
          previous = undefined;
          undoRevision = undefined;
        }
        planReady = true;
        render();
        if (!presenceSession) {
          presenceSession = cloud.startPresence(account, (members, editor) => {
            if (user !== account) return;
            onlineMembers = members;
            editorUid = editor;
            renderPresence();
          }, () => {
            if (user === account) message('Der Bearbeitungsstatus konnte nicht aktualisiert werden.');
          });
        }
      }, error => {
        if (user !== account) return;
        if (dialog.open) dialog.close();
        plan = emptySharedPlan;
        stopPresence();
        planReady = false;
        message('Der Setlisten-Plan konnte nicht geladen werden.');
        render();
      });
}

function stopPresence() {
  presenceSession?.stop();
  presenceSession = undefined;
  onlineMembers = [];
  editorUid = undefined;
}

function logoutButton() {
  return button('<span aria-hidden="true">⇥</span> Abmelden', 'logout', 'class="logout-button"');
}

function reloadButton() {
  return button('<span aria-hidden="true">↻</span> Neu laden', 'reload-app', 'class="logout-button"');
}

function installButton() {
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) return '';
  return button('Zum Startbildschirm hinzufügen', 'install-app', 'class="logout-button"');
}

async function installApp() {
  const prompt = installPrompt;
  if (prompt) {
    installPrompt = undefined;
    try {
      await prompt.prompt();
      return;
    } catch {
      // Fall back to the browser's own install menu.
    }
  }
  const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const steps = appleMobile
    ? '<ol><li>Öffne TO-Central direkt in Safari.</li><li>Tippe auf <strong>Teilen</strong>.</li><li>Wähle <strong>Zu Home-Bildschirm hinzufügen</strong>.</li><li>Aktiviere <strong>Als Web-App öffnen</strong>, falls Safari die Option zeigt, und tippe auf <strong>Hinzufügen</strong>.</li></ol>'
    : '<p>Öffne das Browsermenü. Wähle dort <strong>App installieren</strong> oder <strong>Zum Startbildschirm hinzufügen</strong>, falls dein Browser die Option anbietet. Öffne TO-Central dafür direkt im Browser, wenn du den Link aus WhatsApp geöffnet hast.</p>';
  const alternate = appleMobile && location.hostname === 'to-zentrale.web.app'
    ? '<p>Falls die Google-Anmeldung auf dem iPhone Probleme macht, öffne zuerst die alternative Adresse in Safari und füge diese zum Home-Bildschirm hinzu. <a href="https://to-zentrale.firebaseapp.com/">Alternative Firebase-Adresse öffnen</a></p>' : '';
  const instructions = form('Zum Startbildschirm hinzufügen', steps + alternate, () => true, 'OK');
  instructions.querySelector('[data-close]').remove();
}

function renderPresence() {
  const strip = app.querySelector('#planner-presence');
  if (!strip) return;
  const content = onlineMembers.map(member => {
    const editing = member.uid === editorUid;
    const label = `${html(member.alias)}${member.uid === user?.uid ? ' (ich)' : ''}`;
    const classes = editing ? 'presence-chip is-editor' : 'presence-chip';
    const description = editing ? ' title="Bearbeitet gerade"' : '';
    return member.uid === user?.uid
      ? button(label, 'claim-editor', `class="${classes}" aria-pressed="${editing}"${description}`)
      : `<span class="${classes}"${description}>${label}${editing ? '<span class="sr-only"> (bearbeitet)</span>' : ''}</span>`;
  }).join('');
  if (strip.dataset.content !== content) {
    strip.dataset.content = content;
    strip.innerHTML = content;
  }
}

function requireEditor(forceNotice = false) {
  if (!hosted || (!forceNotice && user && editorUid === user.uid)) return true;
  const notice = form('Bearbeitung nicht aktiv',
    '<p>Du bist gerade nicht der Bearbeiter. Klicke über der Setlisten-Überschrift auf deinen Namen, um die Bearbeitung zu übernehmen.</p>',
    () => true, 'OK');
  notice.querySelector('[data-close]').remove();
  notice.querySelector('[type=submit]').focus();
  return false;
}

function download(bytes, type, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function songName(song) {
  const marking = markings(plan).find(item => item.id === markingId(song));
  const title = `<span class="song-name" style="color:${marking.color}" title="${html(marking.label)}">${html(song.title)}</span>`;
  return song.comment?.trim()
    ? `<span class="song-text">${title}<span class="song-comment">${html(song.comment)}</span></span>`
    : title;
}

function editMarkings() {
  const palette = markings(plan);
  form('Markierungen bearbeiten', palette.map(item => `
    <label><span style="color:${item.color}">● ${item.name}</span>
      <input name="${item.id}" maxlength="30" required value="${html(item.label)}">
    </label>`).join(''), values => {
    const labels = palette.map(item => [item.id, values.get(item.id).trim()]);
    if (labels.some(([, label]) => !label)) throw new Error('Bitte gib für jede Farbe eine Bezeichnung ein.');
    return change({ ...plan, markingLabels: Object.fromEntries(labels) });
  });
}

function button(label, action, attrs = '') {
  return `<button type="button" data-action="${action}" ${attrs}>${label}</button>`;
}

function renderRepertoire() {
  const list = app.querySelector('.repertoire');
  if (!list) return;
  const needle = query.trim().toLocaleLowerCase('de');
  list.innerHTML = plan.songs.filter(song => song.title.toLocaleLowerCase('de').includes(needle))
    .sort((left, right) => sortDirection * collator.compare(left.title, right.title))
    .map(song => `<div class="song" draggable="true" data-song="${html(song.id)}">
      <span aria-hidden="true">⋮⋮</span>${songName(song)}
      <span class="actions">
        ${button('…', 'song', `class="mini" aria-label="Optionen für Song: ${html(song.title)}"`)}
      </span></div>`).join('') || '<p class="subtle">Keine passenden Songs.</p>';
}

function activeCollection() {
  return plan.collections?.find(collection => collection.id === selectedCollectionId);
}

function activeSets() {
  return collectionSets(plan, selectedCollectionId);
}

function setsOnBoard() {
  const newestFirst = [...activeSets()].sort((left, right) =>
    (Number.isFinite(right.createdAt) ? right.createdAt : 0)
    - (Number.isFinite(left.createdAt) ? left.createdAt : 0));
  const sets = new Map(newestFirst.map(set => [set.id, set]));
  const order = [...new Set([...boardOrder, ...sets.keys()])];
  return order.filter(id => sets.has(id)).map(id => sets.get(id));
}

function moveSetOnBoard(source, target, after = false) {
  if (source === target) return;
  const ordered = setsOnBoard().map(set => set.id).filter(id => id !== source);
  const index = ordered.indexOf(target);
  if (index < 0) return;
  ordered.splice(index + Number(after), 0, source);
  boardOrder = ordered;
  render();
}

function environmentSwitch() {
  const destination = new URL(location.href);
  if (sandboxMode) destination.searchParams.delete('umgebung');
  else destination.searchParams.set('umgebung', 'test');
  return `<a class="environment-switch" href="${html(destination.href)}">${sandboxMode ? 'Zur Produktion' : 'Zur Testumgebung'}</a>`;
}

function renderEnvironment() {
  document.body.dataset.environment = sandboxMode ? 'test' : 'production';
  document.querySelector('#sandbox-label').hidden = !sandboxMode;
  document.querySelector('#environment-controls').innerHTML = `
    ${environmentSwitch()}
    ${sandboxMode && !sandboxGeneration && hosted && accessState === 'ready' && memberAdmin
      ? button('Produktivdaten übernehmen', 'sandbox-refresh', refreshingSandbox ? 'disabled' : '') : ''}`;
}

function copyLocalSandbox() {
  const source = JSON.parse(localStorage.getItem('to-central-gigs-v1') ?? '[]');
  const details = JSON.parse(localStorage.getItem('to-central-gig-planning-v1') ?? '{}');
  const planning = Object.fromEntries(source.filter(gig => details[gig.id]).map((gig, index) => {
    const data = details[gig.id];
    return [gig.id, { details: sandboxPlanning(data.details, index), history: data.history.map(sandboxHistory) }];
  }));
  const planData = localStorage.getItem('to-central-plan-v1');
  localStorage.setItem(storageKey, planData ?? JSON.stringify(demo));
  localStorage.setItem(gigStorageKey, JSON.stringify(source.map(sandboxGig)));
  localStorage.setItem(planningStorageKey, JSON.stringify(planning));
  return source.length;
}

function openSandboxRefresh() {
  if (!sandboxMode || refreshingSandbox || (hosted && (!memberAdmin || accessState !== 'ready'))) return;
  const account = user;
  const element = form('Testdaten neu befüllen', `<p>Die bisherigen Testdaten werden durch eine neue Kopie ersetzt. Preise, Notizen und vertrauliche Texte in der Historie werden durch Beispieldaten ersetzt.</p>
    <label class="checkbox"><input name="confirm" type="checkbox" required> Ich möchte die vorhandenen Testdaten ersetzen.</label>
    <p id="sandbox-copy-progress" role="status"></p>`, async () => {
    if (user !== account || refreshingSandbox) return false;
    refreshingSandbox = true;
    renderEnvironment();
    const progress = element.querySelector('#sandbox-copy-progress');
    progress.textContent = 'Testdaten werden vorbereitet.';
    try {
      if (hosted) {
        await cloud.copyProductionToSandbox((current, total) => {
          progress.textContent = `Gigs werden kopiert (${current} von ${total}).`;
        });
      } else {
        copyLocalSandbox();
        location.reload();
      }
      return true;
    } catch { throw new Error('Die Testdaten konnten nicht vollständig kopiert werden. Bitte versuche es erneut.'); }
    finally {
      refreshingSandbox = false;
      renderEnvironment();
    }
  }, 'Testdaten ersetzen');
  dialog.dataset.area = 'gigs';
}

let backupsView;
let rehearsalView;
let financeView;

function render() {
  const mobile = plannerMode() === 'mobile';
  document.body.dataset.plannerMode = mobile ? 'mobile' : 'desktop';
  renderEnvironment();
  const bottomNav = document.querySelector('#mobile-navigation');
  bottomNav.hidden = true;
  document.querySelector('.brand').href = mobile ? '#home' : '#planer';
  if (hosted && accessState !== 'ready') {
    rehearsalView?.close();
    rehearsalView = undefined;
    financeView?.close();
    financeView = undefined;
    backupsView = undefined;
    document.querySelector('#navigation').replaceChildren();
    renderAccess();
    return;
  }
  if (hosted && sandboxMode && !sandboxGeneration && !location.hash.startsWith('#einstellungen')) {
    document.querySelector('#navigation').innerHTML = reloadButton() + logoutButton();
    app.innerHTML = `<header><div><h1>Testumgebung</h1><p class="subtle">${memberAdmin
      ? 'Übernimm die Produktivdaten, um die Spielumgebung für die Band einzurichten.'
      : 'Die Spielumgebung wird verfügbar, sobald ein Administrator die Testdaten bereitstellt.'}</p></div>
      ${mobile ? logoutButton() : ''}</header><a href="${settingsHref('umgebung')}">Einstellungen öffnen</a>`;
    return;
  }
  const [route, parameters] = location.hash.slice(1).split('?', 2);
  const mobileRoute = new URLSearchParams(parameters);
  const pollId = route === 'umfrage' ? mobileRoute.get('gig') : null;
  if (pollView && pollView.id !== pollId) stopPollView();
  const visiblePages = Object.fromEntries(Object.entries(pages).flatMap(([page, title]) => {
    const entries = areaAvailable(page) ? [[page, title]] : [];
    if (page === 'booking' && hosted) entries.push(['umfragen', 'Umfragen']);
    return entries;
  }));
  visiblePages.einstellungen = 'Einstellungen';
  const legacySettings = ['mitglieder', 'backups'].includes(route);
  const fallback = areaAvailable('planer') ? 'planer' : Object.keys(visiblePages)[0];
  const page = legacySettings ? 'einstellungen' : route === 'umfrage' || (hosted && route === 'umfragen') ? route : mobile && (route === 'home' || !route) ? 'home'
    : Object.hasOwn(visiblePages, route) ? route : fallback;
  currentPage = page;
  const settings = page === 'einstellungen' ? settingsSections({ hosted, admin: memberAdmin, planner: areaAvailable('planer') }) : [];
  currentSettingsSection = settings.find(section => section.id === (legacySettings ? route : mobileRoute.get('bereich')))?.id;
  if (page !== 'umfragen' && rehearsalView) {
    rehearsalView.close();
    rehearsalView = undefined;
  }
  if (page !== 'finanzen' && financeView) {
    financeView.close();
    financeView = undefined;
  }
  if (page !== 'booking' || mobileRoute.get('gig') !== planningGigId) stopPlanning();
  const collections = plan.collections ?? [];
  if (page === 'planer') {
    const nextCollectionId = collections.find(collection => route === collectionRoute(collection.id))?.id ?? '';
    if (selectedCollectionId !== nextCollectionId) {
      selectedCollectionId = nextCollectionId;
      boardOrder = [];
    }
  }
  const nav = document.querySelector('#navigation');
  nav.innerHTML = Object.entries(visiblePages).map(([key, title]) => {
    const current = key === page && key !== 'planer';
    const link = `<a href="#${key}" ${current ? 'aria-current="page"' : ''}>${title}</a>`;
    if (key !== 'planer') return link;
    return `<div class="nav-group">${link}<div class="collection-nav" role="group" aria-label="Set-Sammlungen">
      <a href="#planer" ${page === 'planer' && !selectedCollectionId ? 'aria-current="page"' : ''}>Alle Sets</a>
      ${collections.map(collection => `<a href="#${html(collectionRoute(collection.id))}"
        ${key === page && selectedCollectionId === collection.id ? 'aria-current="page"' : ''}>${html(collection.title)}</a>`).join('')}
      </div></div>`;
  }).join('')
    + (hosted ? installButton() : '') + reloadButton() + (hosted ? logoutButton() : '');
  if (mobile) {
    renderMobileNavigation(bottomNav, page, mobileRoute.get('view'));
    if (page === 'home') {
      renderMobileHome(visiblePages);
      return;
    }
    if (page === 'planer') {
      if (!planReady) { app.innerHTML = '<p>Setlisten werden geladen oder sind derzeit nicht verfügbar.</p>'; return; }
      const focusedSearch = document.activeElement?.id === 'mobile-song-search';
      renderMobilePlanner(mobileRoute, collections);
      if (focusedSearch) app.querySelector('#mobile-song-search')?.focus({ preventScroll: true });
      return;
    }
  }
  if (!page) { app.innerHTML = '<p>Für dieses Konto sind keine Bereiche freigegeben.</p>'; return; }
  if (hosted && page === 'finanzen') {
    if (!financeView || financeView.account !== user) {
      financeView?.close();
      financeView = createFinanceView({ cloud, account: user, sandbox: sandboxMode, html, download });
    }
    financeView.render(app);
    return;
  }
  if (page === 'umfragen') {
    const organizer = areaAvailable('booking');
    if (rehearsalView?.account !== user || rehearsalView?.organizer !== organizer) {
      rehearsalView?.close();
      rehearsalView = createRehearsalView({ cloud, account: user, organizer, sandbox: sandboxMode, html });
    }
    rehearsalView.render(app, mobileRoute.get('probe'));
    return;
  }
  if (page === 'einstellungen') {
    renderSettings(settings, mobile);
    return;
  }
  if (page === 'umfrage') { renderPoll(pollId); return; }
  if (page === 'gigs' || page === 'booking') {
    renderGigBoard();
    return;
  }
  if (hosted && page === 'leadsheets') {
    app.innerHTML = '<header><div><h1>Lead-Sheets</h1><p class="subtle">Die PDF-Verwaltung ist derzeit im lokalen Planer verfügbar.</p></div></header>';
    return;
  }
  if (page === 'leadsheets') {
    app.innerHTML = `<header><div><h1>Lead-Sheets</h1><p class="subtle">PDFs nach Song und Besetzung verwalten</p></div>
      ${button('Sammel-PDF erstellen', 'export', 'class="primary"')}</header>
      <section class="panel lead-library"><h2>Repertoire</h2>
        <input type="search" aria-label="Songs suchen" placeholder="Songs suchen" value="${html(query)}">
        <div class="repertoire"></div></section>`;
    renderLeadRepertoire();
    return;
  }
  if (page !== 'planer') {
    app.innerHTML = `<header><div><h1>${pages[page]}</h1><p class="subtle">Dieser Bereich ist in Planung.</p></div></header>`;
    return;
  }
  if (!planReady) { app.innerHTML = '<p>Setlisten werden geladen oder sind derzeit nicht verfügbar.</p>'; return; }

  const songs = new Map(plan.songs.map(song => [song.id, song]));
  const visibleSets = activeSets();
  const collection = activeCollection();
  const boardSets = setsOnBoard();
  const overviewPositions = new Map(visibleSets.map((set, index) => [set.id, index + 1]));
  const renderSet = set => {
    const setId = html(set.id);
    const collapsed = collapsedSets.has(set.id);
    const duration = `<p class="set-duration">${html(setDurationLabel(set, songs))}</p>`;
    const heading = `<div class="set-heading"${preview ? '' : ' data-drop'}>
      <h3${preview ? '' : ' draggable="true" data-set-handle'}>${preview ? '' : '<span aria-hidden="true">⋮⋮ </span>'}${html(set.title)}</h3>
      <span class="actions set-controls">
        ${button(String(overviewPositions.get(set.id)), 'position', `class="mini" aria-label="Position in der Übersicht ändern: ${html(set.title)}"`)}
        ${preview ? '' : `
        ${button('…', 'set', `class="mini" aria-label="Set-Optionen: ${html(set.title)}"`)}
        ${button(collapsed ? '+' : '−', 'collapse', `class="mini" aria-expanded="${!collapsed}" aria-label="Set ${collapsed ? 'ausklappen' : 'einklappen'}: ${html(set.title)}"`)}
        `}
      </span></div>`;
    if (preview) {
      return `<section class="set" data-set="${setId}">${heading}<ol>${set.entries.map(entry =>
        `<li>${songName(songs.get(entry.songId))}</li>`).join('')}</ol>${duration}</section>`;
    }
    const rows = set.entries.map((entry, index) => {
      const song = songs.get(entry.songId);
      return `<div class="song" draggable="true" data-song="${html(song.id)}" data-entry="${html(entry.id)}" data-drop>
        <span class="position">${index + 1}</span>${songName(song)}
        ${button('⋯', 'move', `class="mini" aria-label="Song verschieben oder entfernen: ${html(song.title)}"`)}</div>`;
    }).join('');
    return `<section class="set" data-set="${setId}">${heading}${collapsed
      ? `<p class="drop-end" data-drop>${set.entries.length} Songs</p>`
      : `${rows}<div class="drop-end" data-drop>Ans Ende ziehen</div>`}${duration}</section>`;
  };
  const setCards = preview
    ? overviewColumns(visibleSets).map(column => `<div class="overview-column">${column.map(renderSet).join('')}</div>`).join('')
    : boardSets.map(renderSet).join('');

  app.innerHTML = `${hosted ? '<div id="planner-presence" aria-label="Angemeldete Bandmitglieder"></div>' : ''}
    <header><div><h1>${preview ? 'Setübersicht' : 'Setlisten planen'}</h1>
    <p class="subtle">${plan.songs.length} Songs · ${visibleSets.length} Sets · ${hosted ? 'Gemeinsamer Bandplan' : 'Auf diesem Gerät gespeichert'}</p></div>
    <div class="actions">
      ${button(preview ? 'Zum Planer' : 'Vorschau', 'preview', 'class="primary"')}
      ${button(plannerMode() === 'mobile' ? 'Desktop-Ansicht' : 'Mobil-Ansicht', 'toggle-planner-mode')}
      ${preview ? button('Setübersicht als PDF', 'overview-pdf') : [
        button('Import / Sicherung', 'import'),
        button('Rückgängig', 'undo', previous && (!hosted || (!saving && undoRevision === revision)) ? '' : 'disabled'),
      ].join('')}
    </div></header>
    <div class="actions collection-controls">
      <label for="collection">Set-Sammlung</label>
      <select id="collection">
        <option value="">Alle Sets</option>
        ${collections.map(item => `<option value="${html(item.id)}" ${item === collection ? 'selected' : ''}>${html(item.title)}</option>`).join('')}
      </select>
      ${preview ? '' : button('Neue Sammlung', 'collection-new') + (collection ? button('Sammlung bearbeiten', 'collection-edit') : '')}
    </div>
    <div class="board">
      ${preview ? '' : `<section class="panel planner-repertoire"><div class="panel-heading"><h2>Repertoire</h2>${button('Neuer Song', 'song')}</div>
        <input type="search" aria-label="Songs suchen" placeholder="Songs suchen" value="${html(query)}">
        <div class="actions sort-buttons" aria-label="Alphabetisch sortieren">
          ${button('A–Z', 'sort-asc', `aria-label="Alphabetisch aufsteigend" aria-pressed="${sortDirection === 1}"`)}
          ${button('Z–A', 'sort-desc', `aria-label="Alphabetisch absteigend" aria-pressed="${sortDirection === -1}"`)}
        </div>
        <div class="repertoire"></div></section>`}
      <section class="${preview ? 'preview' : 'planner-sets'}">
        <div class="panel-heading"><h2>Sets</h2>${preview ? '' : button('Neues Set', 'set')}</div>
        <div class="legend" aria-label="Markierungen">
          ${markings(plan).map(item => `<span style="color:${item.color}">● ${html(item.label)}</span>`).join('')}
        </div>
        <div class="sets">${setCards || '<p>Lege ein Set an, um Songs einzuordnen.</p>'}</div>
      </section>
    </div>`;
  renderRepertoire();
  renderPresence();
}

const mobileIcons = {
  home: '▦', planer: '☷', repertoire: '♫', leadsheets: '▤', gigs: '▣',
  booking: '✉', technik: '⚙', promo: '◇', finanzen: '€', umfragen: '✓', einstellungen: '⚙',
};

function mobileRouteFor(view, setId, collectionId = selectedCollectionId) {
  const route = collectionId ? collectionRoute(collectionId) : 'planer';
  if (!view) return '#' + route;
  const parameters = new URLSearchParams({ view });
  if (setId) parameters.set('set', setId);
  return '#' + route + '?' + parameters;
}

function mobileLink(href, icon, label, attributes = '') {
  return `<a href="${html(href)}" ${attributes}><span class="mobile-icon" aria-hidden="true">${icon}</span><span>${html(label)}</span></a>`;
}

function renderMobileNavigation(nav, page, view) {
  nav.hidden = false;
  const current = page === 'planer' ? view === 'repertoire' ? 'repertoire' : 'planer' : page;
  nav.innerHTML = [
    ['home', '#home', 'Menü'],
    ['planer', mobileRouteFor(), 'Sets'],
    ['repertoire', mobileRouteFor('repertoire'), 'Repertoire'],
  ].filter(([key]) => key === 'home' || areaAvailable('planer')).map(([key, href, title]) => mobileLink(href, mobileIcons[key], title,
    current === key ? 'aria-current="page"' : '')).join('');
}

function renderMobileHome(visiblePages) {
  const available = new Set(['planer', 'leadsheets', 'gigs', 'booking', 'umfragen', 'finanzen', 'einstellungen']);
  app.innerHTML = `<div class="mobile-screen">
    <header class="mobile-title"><div><h1>Menü</h1></div></header>
    <div class="mobile-home-grid">
      ${Object.entries(visiblePages).map(([key, title]) => mobileLink(
        key === 'planer' ? mobileRouteFor() : '#' + key, mobileIcons[key], title,
        `class="mobile-tile${available.has(key) ? '' : ' mobile-tile-later'}"`)).join('')}
    </div>
    <div class="mobile-settings">
      ${button('Desktop-Ansicht', 'toggle-planner-mode')}
      ${reloadButton()}${hosted ? installButton() + logoutButton() : ''}
    </div>
  </div>`;
}

function mobileOptions(items) {
  return `<details class="mobile-options">
    <summary class="mobile-icon-button" aria-label="Weitere Optionen">…</summary>
    <div class="mobile-option-list">${items.join('')}</div>
  </details>`;
}

function mobilePresence() {
  return hosted ? '<div id="planner-presence" aria-label="Angemeldete Bandmitglieder"></div>' : '';
}

function mobileSongCount(count) {
  return `${count} ${count === 1 ? 'Song' : 'Songs'}`;
}

function mobileCollectionPicker(collections) {
  return `<label class="mobile-collection" for="collection"><span>Set-Sammlung</span><select id="collection">
    <option value="">Alle Sets</option>
    ${collections.map(item => `<option value="${html(item.id)}" ${item.id === selectedCollectionId ? 'selected' : ''}>${html(item.title)}</option>`).join('')}
  </select></label>`;
}

function renderMobilePlanner(route, collections) {
  const view = route.get('view');
  const sets = activeSets();
  const songs = new Map(plan.songs.map(song => [song.id, song]));
  const set = sets.find(item => item.id === route.get('set'));
  const selectingSongs = view === 'add' && set;
  const searching = selectingSongs || view === 'repertoire';
  const back = (href, label) => mobileLink(href, '‹', label, 'class="mobile-back"');
  const legend = () => `<div class="legend mobile-legend" aria-label="Markierungen">
    ${markings(plan).map(item => `<span style="color:${item.color}">● ${html(item.label)}</span>`).join('')}</div>`;
  let content;

  if (searching) {
    content = `${selectingSongs ? back(mobileRouteFor('set', set.id), set.title) : ''}
      <header class="mobile-title"><div>
        <h1>${selectingSongs ? 'Songs hinzufügen' : 'Repertoire'}</h1>
        ${selectingSongs ? `<p class="subtle">${html(set.title)} · ${mobileSongCount(set.entries.length)}</p>` : ''}
        </div>${selectingSongs ? `<a class="mobile-finish" href="${html(mobileRouteFor('set', set.id))}">Fertig</a>`
          : `<div class="mobile-toolbar">
            ${button('+', 'song', 'class="mobile-icon-button primary" aria-label="Neuer Song"')}
          </div>`}
      </header>
      <label class="mobile-search"><span class="mobile-search-icon" aria-hidden="true"></span>
        <input id="mobile-song-search" type="search" aria-label="Songs suchen" placeholder="Songs suchen" value="${html(mobileQuery)}">
      </label>
      ${selectingSongs ? '' : `<div class="mobile-sort-bar">
        ${button(sortDirection === 1 ? 'A–Z ↓' : 'Z–A ↑', sortDirection === 1 ? 'sort-desc' : 'sort-asc', 'aria-label="Alphabetische Sortierung umkehren"')}
      </div>`}
      <div class="mobile-list" id="mobile-song-results"${selectingSongs ? ` data-set="${html(set.id)}"` : ''}></div>`;
  } else if (view === 'set' && set) {
    content = `${back(mobileRouteFor(), 'Sets')}<div data-set="${html(set.id)}">
      <header class="mobile-title"><div><h1>${html(set.title)}</h1><p class="subtle">${mobileSongCount(set.entries.length)}</p></div>
        <div class="mobile-toolbar">
          ${mobileOptions([button('Set bearbeiten', 'set'), button('Position in der Übersicht', 'position')])}
          ${button('+', 'mobile-picker', 'class="mobile-icon-button primary" aria-label="Songs hinzufügen"')}
        </div>
      </header>
      ${set.entries.length > 1 ? `<div class="mobile-sort-bar">
        ${button(mobileReordering ? 'Fertig' : 'Reihenfolge ändern', 'mobile-reorder', `aria-pressed="${mobileReordering}"`)}
      </div>` : ''}
      <div class="mobile-list">
        ${set.entries.map((entry, index) => {
          const song = songs.get(entry.songId);
          const title = html(song.title);
          return `<div class="mobile-row mobile-track" draggable="true" data-drop data-song="${html(song.id)}" data-entry="${html(entry.id)}">
            <span class="position">${index + 1}</span>${songName(song)}
            <span class="mobile-toolbar">${mobileReordering
              ? button('↑', 'mobile-up', `class="mobile-icon-button" aria-label="${title} nach oben" ${index === 0 ? 'disabled' : ''}`)
                + button('↓', 'mobile-down', `class="mobile-icon-button" aria-label="${title} nach unten" ${index === set.entries.length - 1 ? 'disabled' : ''}`)
              : button('…', 'move', `class="mobile-icon-button" aria-label="Song verschieben oder entfernen: ${title}"`)}</span>
          </div>`;
        }).join('') || '<p class="mobile-empty">In diesem Set sind noch keine Songs.</p>'}
        <div class="drop-end" data-drop>Ans Ende ziehen</div>
      </div><p class="set-duration">${html(setDurationLabel(set, songs))}</p></div>`;
  } else if (view === 'preview') {
    content = `${back(mobileRouteFor(), 'Sets')}
      <header class="mobile-title"><h1>Setübersicht</h1>${button('PDF exportieren', 'overview-pdf', 'class="primary"')}</header>
      ${mobileCollectionPicker(collections)}${legend()}
      <div class="mobile-overview">${sets.map((item, index) => `<section class="set" data-set="${html(item.id)}">
        <div class="set-heading"><h2>${html(item.title)}</h2>
        ${button(String(index + 1), 'position', `aria-label="Position in der Übersicht ändern: ${html(item.title)}"`)}</div>
        <ol>${item.entries.map(entry => `<li>${songName(songs.get(entry.songId))}</li>`).join('')}</ol>
        <p class="set-duration">${html(setDurationLabel(item, songs))}</p>
      </section>`).join('') || '<p>Diese Sammlung enthält noch keine Sets.</p>'}</div>`;
  } else {
    const undoEnabled = previous && (!hosted || (!saving && undoRevision === revision));
    const overviewHref = html(mobileRouteFor('preview'));
    content = `<header class="mobile-title"><div><h1>Sets</h1><p class="subtle">${sets.length} ${sets.length === 1 ? 'Set' : 'Sets'}</p></div>
      <div class="mobile-toolbar">
        ${mobileOptions([
          `<a href="${overviewHref}">Setübersicht öffnen</a>`,
          button('Neue Sammlung', 'collection-new'),
          ...(selectedCollectionId ? [button('Sammlung bearbeiten', 'collection-edit')] : []),
          button('Import / Sicherung', 'import'),
          button('Rückgängig', 'undo', undoEnabled ? '' : 'disabled'), button('Desktop-Ansicht', 'toggle-planner-mode'),
        ])}
        ${button('+', 'set', 'class="mobile-icon-button primary" aria-label="Neues Set"')}
      </div></header>
      ${mobileCollectionPicker(collections)}
      <div class="mobile-list">${setsOnBoard().map(item => `<a class="mobile-row mobile-set-link" href="${html(mobileRouteFor('set', item.id))}">
        <span><strong>${html(item.title)}</strong><small>${mobileSongCount(item.entries.length)} · ${html(setDurationLabel(item, songs))}</small></span><span aria-hidden="true">›</span>
      </a>`).join('') || '<p class="mobile-empty">Diese Sammlung enthält noch keine Sets.</p>'}</div>
      <a class="mobile-finish mobile-preview-link" href="${overviewHref}">Setübersicht öffnen</a>`;
  }
  app.innerHTML = `<div class="mobile-screen">${mobilePresence()}${content}</div>`;
  if (searching) renderMobileSongs();
  renderPresence();
}

function renderMobileSongs() {
  const list = app.querySelector('#mobile-song-results');
  const needle = mobileQuery.trim().toLocaleLowerCase('de');
  const selected = plan.sets.find(set => set.id === list.dataset.set);
  const counts = new Map();
  for (const entry of selected?.entries ?? []) counts.set(entry.songId, (counts.get(entry.songId) ?? 0) + 1);
  list.innerHTML = plan.songs.filter(song => song.title.toLocaleLowerCase('de').includes(needle))
    .sort((left, right) => sortDirection * collator.compare(left.title, right.title))
    .map(song => `<div class="mobile-row" data-song="${html(song.id)}">
      <div>${songName(song)}${counts.has(song.id) ? `<small>${counts.get(song.id)}× im Set</small>` : ''}</div>
      <div class="mobile-toolbar">
        ${selected ? '' : button('…', 'song', `class="mobile-icon-button" aria-label="Optionen für Song: ${html(song.title)}"`)}
        ${selected
          ? button('+', 'mobile-pick-song', `class="mobile-icon-button mobile-add" aria-label="Zu Set hinzufügen: ${html(song.title)}"`)
          : button('<span class="mobile-assign-icon" aria-hidden="true">+</span>', 'mobile-add',
            `class="mobile-icon-button mobile-add" aria-label="Song einem Set zuweisen: ${html(song.title)}"`)}
      </div>
    </div>`).join('') || '<p class="mobile-empty">Keine passenden Songs.</p>';
}

const memberRoles = { member: 'Bandmitglied', organization: 'Band-Orga', admin: 'Administrator' };

function memberRoleField(role = 'member') {
  return `<label>Rolle<select name="role">${Object.entries(memberRoles).map(([value, name]) =>
    `<option value="${value}"${value === role ? ' selected' : ''}>${name}</option>`).join('')}</select></label>`;
}

function membersWithOwnAccount(members) {
  const email = user?.emailVerified ? user.email?.toLowerCase() : undefined;
  if (!memberAdmin || !email) return members;
  const entry = members.find(member => member.email === email);
  const own = { email, enabled: true, alias: ownAlias || entry?.alias || '', role: 'admin', own: true,
    emailManaged: Boolean(entry && !ownUidAdmin) };
  return [own, ...members.filter(member => member.email !== email)];
}

function renderMembers(target = app) {
  const members = membersWithOwnAccount(memberList ?? []);
  const groups = ['admin', 'organization', 'member'].map(role => {
    const group = members.filter(member => (member.role ?? 'member') === role);
    if (!group.length) return '';
    const rows = group.map(({ email, enabled, alias, own, emailManaged = true }) => `<li class="member-row" data-member-email="${html(email)}">
    <span class="song-name">${html(alias || email)}
      <small class="song-comment">${alias ? html(email) + ' · ' : ''}${own ? 'Du · ' : ''}${enabled ? 'Freigeschaltet' : 'Gesperrt'}</small></span>
    <div class="actions">${button('Alias bearbeiten', own ? 'own-alias' : 'member-alias', `aria-label="Alias bearbeiten: ${html(email)}"`)}
    ${emailManaged ? button('Rolle ändern', 'member-role', `aria-label="Rolle ändern: ${html(email)}"`)
      + button(enabled ? 'Sperren' : 'Freischalten', enabled ? 'member-disable' : 'member-enable',
        `aria-label="${enabled ? 'Sperren' : 'Freischalten'}: ${html(email)}"`) : ''}</div></li>`).join('');
    return `<section class="member-group" data-member-role="${role}" aria-labelledby="member-role-${role}">
      <h2 id="member-role-${role}">${memberRoles[role]}</h2><ul>${rows}</ul></section>`;
  }).join('');
  target.innerHTML = `<header><div><h1>Mitgliederverwaltung</h1>
    <p class="subtle">Freigeschaltete Mitglieder melden sich mit ihrer Google-Adresse an und können den Bandplan bearbeiten.</p></div>
    <div class="actions">${button('Bereichsrechte', 'access-matrix')}
    ${button('Umfrage-Teilnehmende', 'poll-participants')}
    ${button('Mitglied freischalten', 'member-add', 'class="primary"')}</div></header>
    <section class="member-groups" aria-label="Mitgliederfreigaben">${groups}${!memberList
      ? `<p>Weitere Freigaben noch nicht geladen.</p>${button('Liste laden', 'members-refresh')}`
      : !groups ? '<p>Noch keine Freigaben eingetragen.</p>' : ''}</section>`;
}

function isMembersSettingsRoute() {
  const [route, params] = location.hash.slice(1).split('?', 2);
  return route === 'mitglieder' || (route === 'einstellungen' && new URLSearchParams(params).get('bereich') === 'mitglieder');
}

function renderSettings(sections, mobile) {
  const active = sections.find(section => section.id === currentSettingsSection);
  const target = renderSettingsView(app, sections, active, mobile, html);
  if (!target) return;
  const productionUrl = new URL(location.href);
  productionUrl.searchParams.delete('umgebung');
  const panel = body => { target.innerHTML = `<header><h1>${html(active.title)}</h1></header><div class="settings-panel">${body}</div>`; };
  switch (active.id) {
    case 'mitglieder':
      if (sandboxMode) panel(`<p>Konten, Rollen und Bereichsfreigaben gelten für beide Umgebungen.</p>
        <a href="${html(productionUrl.href)}">Mitglieder in der Produktion verwalten</a>`);
      else renderMembers(target);
      break;
    case 'kalender':
      if (sandboxMode) panel('<p>Kalenderaktionen werden in der Testumgebung simuliert.</p>');
      else {
        watchBandCalendar();
        panel(`<dl class="settings-values">
          <div><dt>Törn On! Anfragen</dt><dd>${html(calendarConfig?.inquiries ?? 'Keine Kalender-ID hinterlegt')}</dd></div>
          <div><dt>Törn On! Gigs + Proben</dt><dd>${html(calendarConfig?.confirmed ?? 'Keine Kalender-ID hinterlegt')}</dd></div>
        </dl>${button('Kalender-IDs bearbeiten', 'gig-calendar-settings', 'class="primary"')}`);
      }
      break;
    case 'vertragsordner':
      if (sandboxMode && !sandboxGeneration) {
        panel(`<p>Übernimm zuerst Produktivdaten, um die Testumgebung einzurichten.</p><a href="${settingsHref('umgebung')}">Zur Umgebung</a>`);
        break;
      }
      watchContractFolderSettings();
      panel(`<dl class="settings-values">${Object.entries(gigContractFields).map(([field, label]) => {
        const folder = contractFolders?.[field];
        return `<div data-contract-field="${field}"><dt>${label}</dt><dd>
          <span>${html(folder?.name ?? (contractFolders ? 'Kein Zielordner hinterlegt' : 'Zielordner werden geladen …'))}</span>
          ${button(folder ? 'Zielordner ändern' : 'Zielordner hinterlegen',
            'gig-contract-configure', !contractFolders || contractTransfers.has('settings/' + field) ? 'disabled' : '')}
        </dd></div>`;
      }).join('')}</dl>`);
      break;
    case 'backups':
      if (sandboxMode) panel(`<p>Backups sichern die Daten der Produktivumgebung.</p><a href="${html(productionUrl.href)}">Backups in der Produktion öffnen</a>`);
      else {
        if (backupsView?.account !== user) backupsView = createBackupsView({ cloud, account: user, html });
        backupsView.render(target);
      }
      break;
    case 'setlisten':
      panel(`<p>Die Markierungen gelten für das Repertoire und die Setübersicht.</p>
        ${button('Markierungen bearbeiten', 'markings', planReady ? '' : 'disabled')}`);
      break;
    case 'ansicht':
      panel(`<p>Aktive Ansicht: ${mobile ? 'Mobil' : 'Desktop'}</p><div class="actions">
        ${button(mobile ? 'Desktop-Ansicht verwenden' : 'Mobil-Ansicht verwenden', 'toggle-planner-mode')}
        ${hosted ? installButton() : ''}${reloadButton()}${hosted ? logoutButton() : ''}</div>`);
      break;
    case 'umgebung':
      panel(`<p>Aktive Umgebung: ${sandboxMode ? 'Testumgebung' : 'Produktion'}</p><div class="actions">
        ${environmentSwitch()}
        ${sandboxMode && (!hosted || memberAdmin) ? button('Produktivdaten übernehmen', 'sandbox-refresh', refreshingSandbox ? 'disabled' : '') : ''}
      </div>`);
      break;
  }
}

async function refreshMembers() {
  const account = user;
  try {
    const records = await cloud.listMembers();
    if (user !== account || !memberAdmin) return;
    memberList = records.sort((left, right) => left.email.localeCompare(right.email));
    if (isMembersSettingsRoute()) render();
  } catch {
    message('Die Freigabeliste konnte nicht geladen werden.');
  }
}

function editOwnAlias() {
  const account = user;
  form('Alias bearbeiten', `
    <p>${html(account.email)}</p>
    <label>Alias<input name="alias" maxlength="60" value="${html(ownAlias)}"></label>
    <p class="subtle">Ohne Alias wird dein Google-Anzeigename verwendet, sofern keiner in deiner E-Mail-Freigabe hinterlegt ist.</p>
  `, async values => {
    if (user !== account || !memberAdmin) return false;
    const alias = values.get('alias').trim();
    try {
      await cloud.setOwnAlias(account.uid, alias);
    } catch {
      throw new Error('Der Alias konnte nicht gespeichert werden.');
    }
    if (user !== account) return false;
    ownAlias = alias;
    await refreshMembers();
    message('Alias gespeichert.');
  });
}

function editMembership(email, enabled = true, editAlias = false) {
  const account = user;
  const alias = memberList?.find(member => member.email === email)?.alias ?? '';
  const addressField = email ? `<p>${html(email)}</p>`
    : '<label>Google-Adresse<input name="email" type="email" maxlength="254" required></label>';
  const aliasField = !email || editAlias
    ? `<label>Alias (optional)<input name="alias" maxlength="60" value="${html(alias)}"></label>` : '';
  form(editAlias ? 'Alias bearbeiten' : enabled ? 'Mitglied freischalten' : 'Mitglied sperren',
    addressField + aliasField + (!email ? memberRoleField() : ''), async values => {
    const address = email ?? values.get('email').trim().toLowerCase();
    if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(address)) throw new Error('Bitte gib eine gültige Google-Adresse ein.');
    if (user !== account || !memberAdmin) return false;
    try {
      const newAlias = values.get('alias')?.trim();
      if (editAlias) await cloud.setMemberAlias(address, newAlias);
      else await cloud.setMemberAccess(address, enabled, newAlias, values.get('role') ?? undefined);
    } catch {
      throw new Error('Die Freigabe konnte nicht geändert werden.');
    }
    if (user !== account) return false;
    await refreshMembers();
    message(editAlias ? 'Alias gespeichert.' : enabled ? 'Mitglied freigeschaltet.' : 'Mitglied gesperrt.');
  }, editAlias ? 'Speichern' : enabled ? 'Freischalten' : 'Sperren');
}

function editMemberRole(email) {
  const account = user;
  const role = memberList?.find(member => member.email === email)?.role ?? 'member';
  form('Rolle ändern', `<p>${html(email)}</p>${memberRoleField(role)}`, async values => {
    if (user !== account || !memberAdmin) return false;
    const nextRole = values.get('role');
    if (!Object.hasOwn(memberRoles, nextRole)) throw new Error('Bitte wähle eine gültige Rolle.');
    try { await cloud.setMemberRole(email, nextRole); }
    catch { throw new Error('Die Rolle konnte nicht gespeichert werden.'); }
    if (user !== account) return false;
    await refreshMembers();
    message('Rolle gespeichert.');
  });
}

function editAccessMatrix() {
  const account = user;
  const roles = ['member', 'organization'];
  form('Bereichsrechte', `<div class="access-matrix-scroll"><table class="access-matrix">
    <thead><tr><th scope="col">Bereich</th>${roles.map(role => `<th scope="col">${memberRoles[role]}</th>`).join('')}<th scope="col">Admin</th></tr></thead>
    <tbody>${Object.entries(areaNames).map(([area, label]) => `<tr><th scope="row">${label}</th>${roles.map(role =>
      `<td><input type="checkbox" name="${role}" value="${area}" aria-label="${label} für ${memberRoles[role]}"${canAccessArea(accessMatrix, role, area) ? ' checked' : ''}></td>`).join('')}
      <td><input type="checkbox" checked disabled aria-label="${label} für Administrator"></td></tr>`).join('')}
    <tr><th scope="row">Mitglieder verwalten</th><td>–</td><td>–</td><td><input type="checkbox" checked disabled aria-label="Mitgliederverwaltung für Administrator"></td></tr>
    </tbody></table></div>`, async values => {
      if (user !== account || !memberAdmin) return false;
      const matrix = Object.fromEntries(roles.map(role => [role, values.getAll(role)]));
      try { await cloud.saveAccessMatrix(matrix); }
      catch { throw new Error('Die Bereichsrechte konnten nicht gespeichert werden.'); }
      if (user !== account) return false;
      accessMatrix = matrix;
      message('Bereichsrechte gespeichert.');
    });
}

function renderLeadRepertoire() {
  const list = app.querySelector('.repertoire');
  const needle = query.trim().toLocaleLowerCase('de');
  list.innerHTML = plan.songs.filter(song => song.title.toLocaleLowerCase('de').includes(needle))
    .sort((left, right) => collator.compare(left.title, right.title))
    .map(song => `<div class="song" data-song="${html(song.id)}"><span></span>${songName(song)}
      ${button('PDF zuordnen', 'attach', `aria-label="PDF zuordnen: ${html(song.title)}"`)}</div>`).join('')
    || '<p class="subtle">Keine passenden Songs.</p>';
}

let dialogViewportFrame;

function updateDialogViewport() {
  if (!dialog.open || plannerMode() !== 'mobile' || !window.visualViewport) return;
  cancelAnimationFrame(dialogViewportFrame);
  dialogViewportFrame = requestAnimationFrame(() => {
    if (!dialog.open || plannerMode() !== 'mobile') return;
    const { height, offsetTop } = window.visualViewport;
    const bottom = Math.max(0, window.innerHeight - height - offsetTop);
    dialog.style.setProperty('--dialog-bottom', `${bottom}px`);
    dialog.style.setProperty('--dialog-visible-height', `${height}px`);

    const fields = dialog.querySelector('.fields');
    const focused = document.activeElement;
    if (!fields.contains(focused)) return;
    const area = fields.getBoundingClientRect();
    const field = focused.getBoundingClientRect();
    if (field.top < area.top || field.height > area.height) fields.scrollTop += field.top - area.top;
    else if (field.bottom > area.bottom) fields.scrollTop += field.bottom - area.bottom;
  });
}

window.visualViewport?.addEventListener('resize', updateDialogViewport);
window.visualViewport?.addEventListener('scroll', updateDialogViewport);
window.addEventListener('resize', updateDialogViewport);

function watchBandCalendar() {
  if (hosted && !sandboxMode && !stopWatchingCalendarConfig) {
    const account = user;
    stopWatchingCalendarConfig = cloud.watchCalendarConfig(config => {
      if (user !== account) return;
      calendarConfig = config;
      if (isGigPage()) renderGigBoard();
      if (currentSettingsSection === 'kalender') render();
    }, () => {
      if (user === account) message('Die Kalendereinstellungen konnten nicht geladen werden.');
    });
  }
}

function renderGigBoard() {
  watchBandCalendar();
  if (hosted && !stopWatchingGigs && !gigError) {
    const account = user;
    stopWatchingGigs = cloud.watchGigs(records => {
      if (user !== account) return;
      gigs = records;
      if (isGigPage()) renderGigBoard();
    }, () => {
      if (user !== account) return;
      gigs = undefined;
      stopWatchingGigs = undefined;
      gigError = true;
      if (dialog.dataset.area === 'gigs' && dialog.open) dialog.close();
      if (isGigPage()) renderGigBoard();
    });
  }

  const header = `<header class="mobile-title"><h1>${currentPage === 'booking' ? 'Gigplanung' : 'Gigs'}</h1>${gigs && !gigError
    ? `<div class="actions">${currentPage === 'booking' ? button('Import / Sicherung', 'gig-backup') : ''}
      ${button(plannerMode() === 'mobile' ? '+' : 'Neuer Gig', 'gig-new', 'class="primary gig-new" aria-label="Neuer Gig"')}</div>` : ''}</header>`;
  if (gigError || !gigs) {
    app.innerHTML = `${header}<p role="status">${gigError
      ? 'Das Gig-Board konnte nicht geladen werden.' : 'Das Gig-Board wird geladen.'}</p>
      ${hosted && gigError ? button('Erneut versuchen', 'gig-retry') : ''}`;
    return;
  }
  const selectedId = currentPage === 'booking' ? new URLSearchParams(location.hash.split('?')[1]).get('gig') : null;
  const selectedGig = gigs.find(gig => gig.id === selectedId);
  if (selectedGig) {
    renderPlanningGig(selectedGig);
    return;
  }

  const ordered = [...gigs].sort((a, b) => (a.date || '9999-99-99').localeCompare(b.date || '9999-99-99')
    || collator.compare(a.title, b.title));
  const groups = Object.entries(gigStatuses).filter(([status]) => !gigFilter || gigFilter === status)
    .map(([status, title]) => {
      const cards = ordered.filter(gig => gig.status === status);
      if (!cards.length) return '';
      return `<section class="gig-group" data-gig-status="${status}">
        <h2>${title} <span>${cards.length}</span></h2>
        ${cards.map(gig => `<article class="gig-card" data-gig-id="${html(gig.id)}">
          <h3>${html(gig.title)}</h3>
          <p>${html(gigDateRangeLabel(gig))}${gig.location ? ` · ${html(gig.location)}` : ''}</p>
          ${gigPollAccepted(gig) ? '<p class="poll-success">✓ Umfrage erfolgreich</p>' : ''}
          ${gig.venueAddress ? `<p>${html(gig.venueAddress)}</p>` : ''}
          ${gigPlayTimeLabels(gig).map(label => `<p class="gig-play-time">${html(label)}</p>`).join('')}
          ${gig.notes ? `<p class="gig-notes">${html(gig.notes)}</p>` : ''}
          ${sandboxMode ? sandboxCalendarLabel(gig) : ''}
          ${hosted && calendarConfig && needsCalendarSync(gig) ? '<p>Kalenderabgleich ausstehend</p>' : ''}
          <div class="actions">
            ${currentPage === 'booking' ? `<a class="mobile-finish" href="#booking?gig=${encodeURIComponent(gig.id)}">Gig öffnen</a>` : button('Bearbeiten', 'gig-edit', `aria-label="Gig bearbeiten: ${html(gig.title)}"`)}
            ${hosted ? pollLink(gig.id) : ''}
            ${hosted && calendarConfig && needsCalendarSync(gig) ? button('Kalender abgleichen', 'gig-calendar-sync',
              calendarSyncs.has(gig.id) || calendarConnecting ? 'disabled' : '') : ''}
          </div>
        </article>`).join('')}
      </section>`;
    }).join('');
  const calendarControls = sandboxMode ? '<p class="subtle gig-calendar-controls">Kalendereinträge werden in der Testumgebung nur in der App geplant.</p>' : hosted ? `<div class="actions gig-calendar-controls">
    ${calendarConfig ? calendarToken ? '<span>Google-Kalender verbunden</span>'
      : button('Google-Kalender verbinden', 'gig-calendar-connect', calendarConnecting ? 'disabled' : '')
      : '<span>Bandkalender noch nicht eingerichtet</span>'}
  </div>` : '';
  app.innerHTML = `${header}${calendarControls}<label class="gig-filter">Status filtern<select id="gig-filter">
    <option value="">Alle Status</option>${Object.entries(gigStatuses).map(([status, title]) =>
    `<option value="${status}"${status === gigFilter ? ' selected' : ''}>${title}</option>`).join('')}
    </select></label>
    <div class="gig-board">${groups || `<p>${gigs.length ? 'Für diesen Status gibt es keine Gigs.' : 'Hier erscheinen deine Gigs, sobald du die erste Anfrage erfasst hast.'}</p>`}</div>`;
}

function sandboxCalendarLabel(gig) {
  const target = calendarTarget(gig);
  if (!target) return '<p>Testkalender · kein Termin</p>';
  return `<p>Testkalender · ${target === 'inquiries' ? 'Anfragen' : 'Gigs + Proben'}</p>`;
}

function pollLink(gigId) {
  return `<a class="mobile-finish" href="#umfrage?gig=${encodeURIComponent(gigId)}">Bandumfrage</a>`;
}

function stopPollView() {
  pollView?.stop?.();
  pollView = undefined;
}

async function editPollParticipants() {
  const account = user;
  try {
    const [members, selected] = await Promise.all([cloud.listMembers(), cloud.readPollParticipants()]);
    if (user !== account || !memberAdmin || currentSettingsSection !== 'mitglieder') return;
    const eligible = membersWithOwnAccount(members).filter(member => member.enabled)
      .sort((a, b) => collator.compare(a.alias || a.email, b.alias || b.email));
    const options = eligible.map(({ email, alias }) => `<label class="checkbox"><input type="checkbox" name="participant" value="${html(email)}"${Object.hasOwn(selected, email) ? ' checked' : ''}>
      <span>${html(alias ? `${alias} · ${email}` : email)}</span></label>`).join('');
    form('Umfrage-Teilnehmende', `<p>Die Auswahl gilt für neue Bandumfragen. Wähle die freigeschalteten Konten, die üblicherweise mitspielen.</p>
      ${options || '<p>Es gibt noch keine freigeschalteten Google-Adressen.</p>'}`, async values => {
      if (user !== account) return false;
      const emails = new Set(values.getAll('participant'));
      if (emails.size > 50) throw new Error('Bitte wähle höchstens 50 Teilnehmende.');
      const participants = Object.fromEntries(eligible.filter(member => emails.has(member.email))
        .map(({ email, alias }) => [email, alias || email.split('@')[0]]));
      await cloud.savePollParticipants(participants);
      message('Teilnehmende gespeichert.');
    });
    dialog.dataset.area = 'gigs';
  } catch { message('Die Umfrage-Teilnehmenden konnten nicht geladen werden.'); }
}

function renderPoll(gigId) {
  const back = areaAvailable('booking') ? '#booking' : areaAvailable('gigs') ? '#gigs' : '#home';
  const opening = `<section class="gig-workspace"><a class="mobile-back" href="${back}">‹ Zurück</a><h1>Bandumfrage</h1>`;
  if (!hosted || !gigId || !/^[\w-]{1,128}$/.test(gigId)) {
    app.innerHTML = `${opening}<p>Bandumfragen sind über einen gültigen Link in der angemeldeten Web-App verfügbar.</p></section>`;
    return;
  }
  if (pollView?.id !== gigId) {
    stopPollView();
    const view = { id: gigId };
    pollView = view;
    view.stop = cloud.watchGigPoll(gigId, (key, value) => {
      if (pollView !== view) return;
      if (key === 'poll' && view.poll?.revision !== value?.revision) view.reasons = undefined;
      view[key] = value;
      renderPoll(gigId);
    }, () => {
      if (pollView !== view) return;
      view.failed = true;
      renderPoll(gigId);
    });
  }
  const { poll, gig, failed, busy, reasons } = pollView;
  if (failed || gig === null) {
    app.innerHTML = `${opening}<p>Die Umfrage ist nicht verfügbar oder für dieses Konto nicht freigegeben.</p></section>`;
    return;
  }
  if (poll === undefined || gig === undefined) {
    app.innerHTML = `${opening}<p role="status">Umfrage wird geladen.</p></section>`;
    return;
  }
  const organizer = areaAvailable('booking');
  const header = `${opening}<div><h2>${html(gig.title)}</h2><p class="subtle">${html(gigDateRangeLabel(gig))}</p></div>`;
  if (!poll) {
    app.innerHTML = `${header}${organizer && gig.status === 'inquiry'
      ? `<div class="actions">${button('Umfrage an Band erstellen', 'poll-create', busy ? 'disabled' : 'class="primary"')}</div>`
      : '<p>Für diesen Gig liegt keine Bandumfrage vor.</p>'}</section>`;
    return;
  }
  const email = user.emailVerified ? user.email?.toLowerCase() : undefined;
  const canVote = email && Object.hasOwn(poll.participants, email);
  const changedDate = !sameGigDates(poll, gig);
  const open = gig.status === 'inquiry' && !poll.completedAt && !changedDate;
  const link = new URL(`#umfrage?gig=${encodeURIComponent(gigId)}`, location.href).href;
  const invitation = pollShareText({ ...poll, title: gig.title }, link);
  const reminder = open && organizer ? pollReminderText({ ...poll, title: gig.title }, link) : '';
  function sharePoll(text, label, previewLabel) {
    return sandboxMode
      ? `<details class="sandbox-share-preview"><summary>${html(previewLabel)}</summary><p>${html(text)}</p></details>`
      : `<a class="mobile-finish" href="https://wa.me/?text=${html(encodeURIComponent(text))}" target="_blank" rel="noopener noreferrer">${html(label)}</a>`;
  }
  const participants = Object.entries(poll.participants).sort((a, b) => collator.compare(a[1], b[1]));
  const days = pollDays(poll);
  const total = participants.length * days.length;
  const sections = days.map(day => {
    const rows = participants.map(([voter, name]) => {
      const slot = pollSlot(poll, voter, day);
      const vote = poll.votes[slot];
      const replacement = poll.replacements[slot];
      const status = vote === 'yes' ? 'Zugesagt' : replacement ? `Vertretung: ${replacement}` : vote === 'no' ? 'Abgesagt' : 'Offen';
      return `<li data-voter="${html(voter)}"><div><strong>${html(name)}</strong><p>${html(status)}</p>
        ${organizer && vote && reasons?.[slot] ? `<p class="subtle poll-comment">${html(reasons[slot])}</p>` : ''}</div>
        ${open && organizer && vote !== 'yes' ? button(replacement ? 'Vertretung ändern' : 'Vertretung eintragen', 'poll-replacement', `aria-label="Vertretung für ${html(name)}"`) : ''}</li>`;
    }).join('');
    return `<section data-poll-day="${html(day)}">
      ${days.length > 1 ? `<h3>${html(pollDateLabel(day))}</h3>` : ''}
      ${open && canVote ? button(poll.votes[pollSlot(poll, email, day)] ? 'Stimme ändern' : 'Abstimmen', 'poll-vote', 'class="primary"') : ''}
      <ul class="poll-participants">${rows}</ul></section>`;
  }).join('');
  const result = changedDate ? `Termin geändert. Diese Umfrage galt für ${gigDateRangeLabel(poll)}.`
    : poll.completedAt ? '✓ Umfrage erfolgreich' : !open ? 'Die Umfrage ist geschlossen.'
      : `${total - poll.pending.length} von ${total} Plätzen besetzt`;
  app.innerHTML = `${header}<section class="gig-detail-panel" aria-label="Abstimmung">
    <p class="${poll.completedAt && !changedDate ? 'poll-success' : ''}" role="status">${html(result)}</p>
    ${poll.comment ? `<p class="poll-comment"><strong>Hinweis der Gigplanung</strong><br>${html(poll.comment)}</p>` : ''}
    <div class="actions">
      ${organizer && !changedDate ? button('Hinweis bearbeiten', 'poll-comment') : ''}
      ${open && organizer ? sharePoll(invitation, 'In WhatsApp teilen', 'WhatsApp-Vorschau') : ''}
      ${reminder ? sharePoll(reminder, 'Erinnerung per WhatsApp teilen', 'Erinnerungsvorschau') : ''}
      ${changedDate && organizer && gig.status === 'inquiry' ? button('Umfrage für neues Datum starten', 'poll-create', busy ? 'disabled' : '') : ''}
    </div>${sections}
    ${organizer && Object.keys(poll.votes).length && !reasons ? button('Stimmkommentare anzeigen', 'poll-reasons') : ''}
    </section></section>`;
}

async function startGigPoll() {
  const view = pollView;
  if (!view || view.busy || !areaAvailable('booking')) return;
  if (view.poll && !window.confirm('Umfrage für das neue Datum starten? Die bisherigen Stimmen und Vertretungen werden zurückgesetzt.')) return;
  view.busy = true;
  renderPoll(view.id);
  try {
    const result = await cloud.createGigPoll(view.id);
    if (result === 'no-participants') message('Wähle zuerst unter Mitglieder verwalten die Umfrage-Teilnehmenden aus.');
    else if (result === 'closed') message('Der Gig befindet sich nicht mehr im Status Anfrage.');
  } catch { message('Die Bandumfrage konnte nicht erstellt werden.'); }
  finally {
    view.busy = false;
    if (pollView === view) renderPoll(view.id);
  }
}

async function submitGigPoll(view, email, action, value, reason, day) {
  if (pollView !== view) return false;
  try {
    const result = await cloud.updateGigPoll(view.id, email, action, value, reason, day);
    if (result === 'calendar-busy') throw new Error('Der Kalenderabgleich läuft. Bitte versuche es danach erneut.');
    if (result !== true) throw new Error('Die Umfrage ist inzwischen geschlossen oder der Termin wurde geändert.');
    view.reasons = undefined;
    message(action === 'vote' ? 'Stimme gespeichert.' : 'Vertretung gespeichert.');
  } catch (error) {
    throw new Error(error.code ? 'Die Änderung konnte nicht gespeichert werden. Prüfe, ob die Umfrage noch offen ist.' : error.message);
  }
}

async function editPollVote(day) {
  const view = pollView;
  const email = user.email?.toLowerCase();
  if (!view?.poll || !email || !Object.hasOwn(view.poll.participants, email)) return;
  const current = view.poll.votes[pollSlot(view.poll, email, day)];
  let reason = '';
  try { if (current) reason = await cloud.readPollReason(view.id, view.poll, email, day); }
  catch { message('Der bisherige Kommentar konnte nicht geladen werden.'); return; }
  if (pollView !== view) return;
  form('Verfügbarkeit abstimmen', `<fieldset><legend>Kannst du ${day ? `am ${html(pollDateLabel(day))}` : 'beim Gig'} mitspielen?</legend>
    <label class="checkbox"><input type="radio" name="vote" value="yes" required${current === 'yes' ? ' checked' : ''}> Ja, ich kann</label>
    <label class="checkbox"><input type="radio" name="vote" value="no" required${current === 'no' ? ' checked' : ''}> Nein, ich kann nicht</label></fieldset>
    <label>Kommentar zur Stimme (optional)<textarea name="reason" maxlength="400" rows="3">${html(reason)}</textarea>
    <small>Der Kommentar ist für dich und die Gigplanung sichtbar.</small></label>`, values =>
    submitGigPoll(view, email, 'vote', values.get('vote'), values.get('reason')?.trim() ?? '', day));
  dialog.dataset.area = 'gigs';
}

function editPollReplacement(email, day) {
  const view = pollView;
  if (!view?.poll || !areaAvailable('booking') || !Object.hasOwn(view.poll.participants, email)) return;
  form('Vertretung eintragen', `<p>${html(view.poll.participants[email])}${day ? ` · ${html(pollDateLabel(day))}` : ''}</p>
    <label>Name der Vertretung<input name="name" maxlength="120" value="${html(view.poll.replacements[pollSlot(view.poll, email, day)] ?? '')}"></label>
    <p class="subtle">Lass den Namen leer, um die Vertretung zu entfernen.</p>`,
  values => submitGigPoll(view, email, 'replacement', values.get('name'), '', day));
  dialog.dataset.area = 'gigs';
}

function editPollComment() {
  const view = pollView;
  if (!view?.poll || !areaAvailable('booking')) return;
  form('Hinweis der Gigplanung', `<label>Hinweis an alle Teilnehmenden
    <textarea name="comment" maxlength="1000" rows="4">${html(view.poll.comment ?? '')}</textarea></label>`, async values => {
    if (view !== pollView) return false;
    try { await cloud.savePollComment(view.id, values.get('comment').trim()); }
    catch { throw new Error('Der Hinweis konnte nicht gespeichert werden.'); }
  });
  dialog.dataset.area = 'gigs';
}

async function showPollReasons() {
  const view = pollView;
  if (!view || !areaAvailable('booking')) return;
  try {
    view.reasons = await cloud.readPollReasons(view.id, view.poll);
    if (pollView === view) renderPoll(view.id);
  } catch { message('Die Absagegründe konnten nicht geladen werden.'); }
}

function stopPlanning() {
  stopWatchingPlanning?.();
  stopWatchingPlanning = undefined;
  planningGigId = undefined;
  planningHistoryVersion = undefined;
  previousGigTasksOpen = false;
  planningData = undefined;
  planningError = false;
  collapsedHistory.clear();
}

function localPlanning(gigId) {
  const records = JSON.parse(localStorage.getItem(planningStorageKey) ?? '{}');
  return records[gigId] ?? { details: {}, history: [] };
}

function saveLocalPlanning(gigId, data) {
  const records = JSON.parse(localStorage.getItem(planningStorageKey) ?? '{}');
  records[gigId] = data;
  localStorage.setItem(planningStorageKey, JSON.stringify(records));
}

function localHistory(data, entry) {
  data.history.push({ ...entry, id: id(), createdAt: Date.now(), authorName: 'Lokal' });
}

function renderGigChecklist(gig, details) {
  const [current, ...previous] = gigChecklist(gig, details);
  const openCount = tasks => tasks.filter(task => !task.done).length;
  const list = tasks => `<ul class="gig-task-list">${tasks.map(task => `<li><label class="gig-task${task.done ? ' gig-task-done' : ''}">
    <input type="checkbox" data-gig-task="${task.id}"${task.done ? ' checked' : ''}${task.automatic ? ' disabled' : ''}>
    <span>${html(task.label)}${task.automatic ? '<small>Automatisch durch die Bandumfrage</small>' : ''}</span>
    </label></li>`).join('')}</ul>`;
  return `<section class="gig-detail-panel" aria-labelledby="gig-checklist-title">
    <div class="panel-heading"><h2 id="gig-checklist-title">Checkliste · ${html(gigStatuses[current.status])}</h2>
      <p class="subtle">${openCount(current.tasks)} offen</p></div>
    ${gig.status !== 'inquiry' && gigPollAccepted(gig)
      ? '<p class="poll-success">✓ Umfrage erfolgreich</p>' : ''}
    ${current.tasks.length ? list(current.tasks) : '<p>Für diesen Status sind keine Aufgaben vorgesehen.</p>'}
    ${previous.length ? `<details id="gig-previous-tasks"${previousGigTasksOpen ? ' open' : ''}>
      <summary>Frühere Checklisten (${openCount(previous.flatMap(stage => stage.tasks))} offen)</summary>
      ${previous.map(stage => `<section class="gig-task-stage"><h3>${html(gigStatuses[stage.status])}</h3>${list(stage.tasks)}</section>`).join('')}
    </details>` : ''}
  </section>`;
}

async function saveGigTask(control) {
  const gig = gigs?.find(item => item.id === planningGigId);
  if (!gig || currentPage !== 'booking' || !areaAvailable('booking')) return;
  const task = control.dataset.gigTask;
  const done = control.checked;
  control.disabled = true;
  try {
    if (hosted) {
      if (!await cloud.saveGigChecklist(gig.id, task, done, id())) throw new Error('Task is unavailable.');
    } else {
      const data = localPlanning(gig.id);
      const result = changeGigChecklist(gig, data.details, task, done);
      if (!result) throw new Error('Task is unavailable.');
      if (!result.unchanged) {
        data.details = result.details;
        localHistory(data, { type: 'task', text: result.text });
        saveLocalPlanning(gig.id, data);
        planningData = data;
        refreshGigBoard();
      }
    }
  } catch {
    control.checked = !done;
    message('Die Aufgabe konnte nicht gespeichert werden. Bitte versuche es erneut.');
  } finally { control.disabled = false; }
}

function watchContractFolderSettings() {
  if (!hosted || stopWatchingContractFolders) return;
  const account = user;
  const generation = sandboxGeneration;
  stopWatchingContractFolders = cloud.watchContractFolders(folders => {
    if (user !== account || sandboxGeneration !== generation) return;
    contractFolders = folders;
    if (currentSettingsSection === 'vertragsordner') render();
    else if (planningGigId) refreshGigBoard();
  }, () => {
    if (user === account) message('Die zentralen Vertragsordner konnten nicht geladen werden.');
  });
}

function renderPlanningGig(gig) {
  if (planningGigId !== gig.id || planningHistoryVersion !== gig.historyVersion) {
    stopPlanning();
    planningGigId = gig.id;
    planningHistoryVersion = gig.historyVersion;
    if (hosted) {
      const account = user;
      watchContractFolderSettings();
      stopWatchingPlanning = cloud.watchGigPlanning(gig.id, gig.historyVersion, data => {
        if (user !== account || planningGigId !== gig.id || planningHistoryVersion !== gig.historyVersion) return;
        planningData = data;
        refreshGigBoard();
      }, () => {
        if (user !== account || planningGigId !== gig.id || planningHistoryVersion !== gig.historyVersion) return;
        planningData = undefined;
        planningError = true;
        refreshGigBoard();
      });
    } else planningData = localPlanning(gig.id);
  }
  const details = planningData?.details ?? {};
  const date = gigDateRangeLabel(gig);
  const history = [...(planningData?.history ?? [])].sort((a, b) => b.createdAt - a.createdAt);
  const historyTitle = { status: 'Statusänderung', gig: 'Gig-Daten geändert', note: 'Textnotiz', dictated: 'Sprachnotiz', details: 'Grunddaten geändert', task: 'Checkliste geändert' };
  const detailValue = value => html(value || '–');
  const priceTaxRate = details.priceTaxRate ?? defaultGigTaxRates.priceTaxRate;
  const technologyTaxRate = details.technologyTaxRate ?? defaultGigTaxRates.technologyTaxRate;
  const amountPair = (value, rate, input) => {
    const { net, gross } = gigAmounts(value, rate, input);
    return `<span>${html(net)} netto</span><br><span>${html(gross)} brutto</span>
      <br><small>${html(rate.toLocaleString('de-DE'))} % USt.</small>`;
  };
  const focusedTask = document.activeElement?.dataset.gigTask;
  app.innerHTML = `<section class="gig-workspace" data-gig-id="${html(gig.id)}">
    <a class="mobile-back" href="#booking">‹ Gigplanung</a>
    <header class="mobile-title"><div><h1>${html(gig.title)}</h1><p>${html(gigStatuses[gig.status])}</p></div>
      <div class="actions">${button('Gig bearbeiten', 'gig-edit')}${hosted ? pollLink(gig.id) : ''}</div></header>
    ${sandboxMode ? sandboxCalendarLabel(gig) : ''}
    ${hosted && calendarConfig && needsCalendarSync(gig) ? button('Kalender abgleichen', 'gig-calendar-sync', calendarSyncs.has(gig.id) || calendarConnecting ? 'disabled' : '') : ''}
    <section class="gig-detail-panel"><h2>Grunddaten</h2><dl class="gig-detail-grid">
      <div><dt>Datum</dt><dd>${html(date)}</dd></div><div><dt>Veranstaltungsort</dt><dd>${detailValue(gig.location)}</dd></div>
      <div><dt>Spielzeiten</dt><dd>${gigPlayTimeLabels(gig).map(label => `<span>${html(label)}</span>`).join('<br>') || '–'}</dd></div>
      <div><dt>Auftrittsadresse</dt><dd>${detailValue(gig.venueAddress)}</dd></div>
      ${Object.entries(planningFields).filter(([field]) => !['price', 'nextAction'].includes(field)).map(([field, label]) =>
        `<div><dt>${label}</dt><dd>${Object.hasOwn(planningEmailFields, field)
          ? splitPlanningEmails(details[field]).map(html).join('<br>') || '–'
          : detailValue(details[field])}</dd></div>`).join('')}
      <div><dt>Verhandelter Preis</dt><dd>${amountPair(details.price, priceTaxRate, 'gross')}</dd></div>
      <div><dt>Kosten Technik</dt><dd>${amountPair(details.technologyNet, technologyTaxRate, 'net')}</dd></div>
      <div><dt>Anlage steht</dt><dd>${details.systemInPlace ? 'Ja' : 'Nein'}</dd></div>
    </dl>${planningData ? button('Planungsdaten bearbeiten', 'gig-planning-edit') : ''}</section>
    ${planningData ? `<section class="gig-detail-panel gig-contracts-panel"><div class="panel-heading"><h2>Verträge</h2>
      ${button('Verträge zuordnen', 'gig-contracts-edit')}</div><dl class="gig-contract-grid">
      ${Object.entries(gigContractFields).map(([field, label]) => {
        const links = splitContractLinks(details[field]).filter(isContractLink);
        const folder = contractFolders?.[field];
        const key = gig.id + '/' + field;
        const busy = contractTransfers.has(key);
        const pending = pendingContractUploads.get(key);
        const disabled = busy ? 'disabled' : '';
        const canUpload = sandboxMode || (hosted && folder);
        const list = links.map((link, index) => {
          const fileName = details.contractFileNames?.[link] || `${sandboxMode ? 'Beispielvertrag' : 'Vertrag'} ${index + 1}`;
          return `<li>${sandboxMode ? `<span>${html(fileName)}</span>`
            : `<a href="${html(link)}" target="_blank" rel="noopener noreferrer">${html(fileName)}</a>`}
            ${button('×', 'gig-contract-remove', `class="contract-remove" data-contract-link="${html(link)}"
              aria-label="${html(fileName)} aus ${label} entfernen" ${disabled}`)}</li>`;
        });
        return `<div data-contract-field="${field}"><dt>${label}</dt><dd>
          <div class="contract-list">${list.length ? `<ul>${list.join('')}</ul>` : '<p>Kein Vertrag zugeordnet</p>'}</div>
          ${hosted && !sandboxMode && !folder ? '<div class="contract-connection">Kein Zielordner</div>' : ''}
          ${canUpload ? `<label class="contract-drop">
            <span>${busy ? 'Datei wird verarbeitet …' : 'Datei auswählen oder ablegen'}</span>
            <input type="file" data-contract-upload aria-label="Vertragsdatei auswählen: ${label}" ${disabled}>
          </label>` : ''}
          ${pending && canUpload && !busy ? button('Upload fortsetzen', 'gig-contract-resume',
            `title="${html(pending.name)}"`) : ''}
        </dd></div>`;
      }).join('')}
    </dl>${hosted && memberAdmin && !sandboxMode && (!contractFolders?.sentContracts || !contractFolders?.signedContracts)
      ? `<a href="${settingsHref('vertragsordner')}">Vertragsordner einrichten</a>` : ''}</section>` : ''}
    <section class="gig-detail-panel"><h2>Nächste Aktion</h2><p>${html(details.nextAction || nextGigAction[gig.status])}</p></section>
    ${planningData ? renderGigChecklist(gig, details) : ''}
    <section class="gig-detail-panel"><div class="panel-heading"><h2>Historie</h2>${planningData ? `<div class="actions">
      ${button('Alles aufklappen', 'gig-history-expand')}${button('Alles zuklappen', 'gig-history-collapse')}</div>` : ''}</div>
      ${planningData ? `<div class="actions gig-history-actions">${button('Textnotiz', 'gig-note', 'class="primary"')}${button('Sprachnotiz', 'gig-dictation')}</div>
      ${history.map(entry => `<details class="gig-history-entry" data-history-id="${html(entry.id)}"${collapsedHistory.has(entry.id) ? '' : ' open'}>
        <summary><strong>${html(historyTitle[entry.type] ?? entry.type)}</strong><small>${html(new Date(entry.createdAt).toLocaleString('de-DE'))} · ${html(entry.authorName)}</small></summary>
        <p>${html(entry.type === 'status' ? `${gigStatuses[entry.previousStatus] ?? 'Neu'} → ${gigStatuses[entry.status]}${entry.text ? '\n' + entry.text : ''}` : entry.text)}</p>
        ${['note', 'dictated'].includes(entry.type) ? button('Notiz bearbeiten', 'gig-note-edit') : ''}</details>`).join('') || '<p class="subtle">Es sind noch keine Historieneinträge vorhanden.</p>'}`
        : `<p role="status">${planningError ? 'Die Planungsdaten konnten nicht geladen werden.' : 'Planungsdaten werden geladen.'}</p>`}
    </section>
    <div class="actions">${button('Gig löschen', 'gig-delete', 'class="danger"')}</div>
    </section>`;
  if (focusedTask) app.querySelector(`[data-gig-task="${focusedTask}"]`)?.focus({ preventScroll: true });
  for (const zone of app.querySelectorAll('.contract-drop')) {
    const field = zone.closest('[data-contract-field]').dataset.contractField;
    const input = zone.querySelector('input');
    input.onchange = () => { if (input.files.length) void uploadGigContract(gig, field, input.files[0]); };
    zone.ondragover = event => {
      if (event.dataTransfer.types.includes('Files')) event.preventDefault();
    };
    zone.ondrop = event => {
      if (!event.dataTransfer.files.length) return;
      event.preventDefault();
      if (event.dataTransfer.files.length !== 1) { message('Bitte lege jeweils eine Vertragsdatei ab.'); return; }
      if (!input.disabled) void uploadGigContract(gig, field, event.dataTransfer.files[0]);
    };
  }
}

async function performContractChange(gig, field, work) {
  const configuring = !gig && currentSettingsSection === 'vertragsordner' && memberAdmin;
  if (!Object.hasOwn(gigContractFields, field) || (!configuring && (!gig || currentPage !== 'booking' || !areaAvailable('booking')))) return;
  const key = (gig?.id ?? 'settings') + '/' + field;
  if (contractTransfers.has(key)) return;
  const account = user;
  contractTransfers.add(key);
  if (configuring) render();
  else refreshGigBoard();
  try {
    const result = await work(account);
    if (result && account === user) message(result);
  } catch (error) {
    if (account !== user) return;
    if (error.cause === 401 && contractDriveSession?.account === account) contractDriveSession = undefined;
    if (error.cause === 'public-folder') message('Wähle einen Drive-Ordner, der nur für berechtigte Personen freigegeben ist.');
    else if (error.cause === 'contract-config') message('Hinterlege für die beiden Vertragsarten unterschiedliche Drive-Ordner.');
    else if (error.cause === 'folder' || error.cause === 403) message('Prüfe, ob dein Google-Konto Schreibzugriff auf den Vertragsordner hat.');
    else if (error.cause === 401) message('Die Google-Anmeldung ist abgelaufen. Wähle „Upload fortsetzen“.');
    else message(error.code ? 'Die Vertragszuordnung konnte nicht gespeichert werden.' : error.message);
  } finally {
    contractTransfers.delete(key);
    if (account === user) {
      if (currentSettingsSection === 'vertragsordner') render();
      else if (isGigPage()) refreshGigBoard();
    }
  }
}

async function contractDriveFor(account) {
  if (contractDriveSession?.account === account) return contractDriveSession.drive;
  let credentials;
  try { credentials = await cloud.authorizeContractDrive(); }
  catch { throw new Error('Google Drive konnte nicht verbunden werden.', { cause: 'drive-auth' }); }
  if (user !== account) throw new Error('Die Anmeldung hat sich geändert.');
  const drive = connectContractDrive(credentials);
  contractDriveSession = { account, drive };
  return drive;
}

function chooseContractFolder(field) {
  if (!hosted || !memberAdmin) return;
  const expected = contractFolders?.[field];
  void performContractChange(null, field, async account => {
    if (sandboxMode) {
      if (!await cloud.saveContractFolder(field, sandboxContractFolder(field), expected?.id)) {
        throw new Error('Der Zielordner wurde inzwischen geändert. Versuche es erneut.');
      }
      return 'Der Test-Zielordner wurde hinterlegt.';
    }
    const drive = await contractDriveFor(account);
    const folder = await drive.chooseFolder(gigContractFields[field]);
    if (!folder || user !== account) return;
    if (!await cloud.saveContractFolder(field, folder, expected?.id)) {
      throw new Error('Der Zielordner wurde inzwischen geändert. Versuche es erneut.');
    }
    return 'Der Zielordner ist zentral hinterlegt.';
  });
}

async function saveContractLink(gig, field, link, remove, fileName) {
  if (hosted) return cloud.updateGigContract(gig.id, field, link, remove, id(), fileName);
  const data = localPlanning(gig.id);
  const change = changeGigContract(data.details, field, link, remove, fileName);
  if (!change) return true;
  data.details = { ...data.details, [field]: change.value, contractFileNames: change.names, revision: (data.details.revision ?? 0) + 1 };
  localHistory(data, { type: 'details', text: change.text });
  saveLocalPlanning(gig.id, data);
  if (planningGigId === gig.id) planningData = data;
  return true;
}

async function uploadGigContract(gig, field, file) {
  await performContractChange(gig, field, async account => {
    const key = gig.id + '/' + field;
    pendingContractUploads.delete(key);
    let folder;
    let link;
    try {
      if (sandboxMode) link = `https://drive.google.com/file/d/example-${id()}/view`;
      else {
        const drive = await contractDriveFor(account);
        folder = (await cloud.readContractFolders())[field];
        if (!folder) throw new Error('Für diese Vertragsart ist kein Zielordner hinterlegt.', { cause: 'missing-folder' });
        try { await drive.checkFolder(folder.id); }
        catch (error) {
          if (![403, 404].includes(error.cause)) throw error;
          const chosen = await drive.chooseFolder(gigContractFields[field]);
          if (!chosen) throw new Error('Der Upload wurde unterbrochen.', { cause: 'drive-auth' });
          if (chosen.id !== folder.id) throw new Error(`Bitte wähle den zentral hinterlegten Ordner „${folder.name}“.`, { cause: 'wrong-folder' });
          if ((await cloud.readContractFolders())[field]?.id !== folder.id) throw new Error('Der Zielordner wurde inzwischen geändert.', { cause: 'wrong-folder' });
        }
        if (user !== account) return;
        link = await drive.upload(file, folder.id);
      }
    } catch (error) {
      if (user === account && [401, 'drive-auth', 'wrong-folder'].includes(error.cause)) pendingContractUploads.set(key, file);
      if (error.cause === 'drive-auth') throw new Error('Google Drive braucht eine Bestätigung. Wähle „Upload fortsetzen“.');
      if (error.cause) throw error;
      throw new Error('Die Datei konnte nicht nach Google Drive hochgeladen werden.');
    }
    if (user !== account) return;
    try {
      if (!await saveContractLink(gig, field, link, false, file.name)) throw new Error('Gig unavailable.');
    } catch {
      throw new Error(sandboxMode ? 'Der Testvertrag konnte nicht gespeichert werden.'
        : `Die Datei liegt in „${folder.name}“. Die Zuordnung ist fehlgeschlagen. Du kannst den Drive-Link unter „Verträge zuordnen“ einfügen. ${link}`);
    }
    return sandboxMode ? 'Testvertrag zugeordnet.' : 'Datei hochgeladen und dem Gig zugeordnet.';
  });
}

function restoreLocalGigs(records) {
  const original = localStorage.getItem(gigStorageKey);
  const stored = new Map(JSON.parse(original ?? '[]').map(gig => [gig.id, gig]));
  const planning = JSON.parse(localStorage.getItem(planningStorageKey) ?? '{}');
  for (const { gig, details, history } of records) {
    stored.set(gig.id, { ...gig, revision: (stored.get(gig.id)?.revision ?? 0) + 1 });
    planning[gig.id] = {
      details: { ...details, revision: (planning[gig.id]?.details.revision ?? 0) + 1 },
      history: history.map(entry => ({ ...entry, id: id() })),
    };
  }
  const restored = [...stored.values()];
  localStorage.setItem(gigStorageKey, JSON.stringify(restored));
  try { localStorage.setItem(planningStorageKey, JSON.stringify(planning)); }
  catch (error) {
    if (original === null) localStorage.removeItem(gigStorageKey);
    else localStorage.setItem(gigStorageKey, original);
    throw error;
  }
  gigs = restored;
}

function deleteLocalGig(gig) {
  const original = localStorage.getItem(gigStorageKey);
  const stored = JSON.parse(original ?? '[]');
  if (stored.find(item => item.id === gig.id)?.revision !== gig.revision) return 'changed';
  const next = stored.filter(item => item.id !== gig.id);
  const planning = JSON.parse(localStorage.getItem(planningStorageKey) ?? '{}');
  delete planning[gig.id];
  localStorage.setItem(gigStorageKey, JSON.stringify(next));
  try { localStorage.setItem(planningStorageKey, JSON.stringify(planning)); }
  catch (error) {
    localStorage.setItem(gigStorageKey, original);
    throw error;
  }
  gigs = next;
  return 'deleted';
}

function confirmGigDeletion(gig) {
  if (!areaAvailable('booking')) return;
  const account = user;
  const detail = 'Planungsdaten, Historie und Bandumfrage werden endgültig gelöscht.'
    + (hosted && !sandboxMode ? ' Verknüpfte Termine werden aus den Bandkalendern entfernt.' : '');
  confirmDeletion('Gig löschen', gig.title, detail, async () => {
    if (user !== account || !areaAvailable('booking')) return false;
    if (hosted && !sandboxMode && calendarConfig && !await connectGigCalendar()) {
      throw new Error('Verbinde den Google-Kalender, damit die verknüpften Termine gelöscht werden können.');
    }
    let result;
    try {
      result = hosted ? await cloud.deleteGig(gig.id, gig.revision, async (current, config, checkLease) => {
        if (!config && current.calendarSyncedRevision === undefined) return;
        if (!config || !calendarToken) {
          throw new Error('Verbinde die Bandkalender und versuche es erneut.', { cause: 'calendar-setup' });
        }
        try { await removeGigCalendarEvents(googleCalendar(calendarToken, checkLease), gig.id, config); }
        catch (error) {
          if (['unauthorized', 'forbidden'].includes(error.cause)) calendarToken = undefined;
          throw new Error('Die Kalendertermine konnten nicht vollständig entfernt werden. Prüfe den Kalenderzugriff und versuche es erneut.', { cause: 'calendar-delete' });
        }
      }) : deleteLocalGig(gig);
    } catch (error) {
      if (['calendar-setup', 'calendar-delete'].includes(error.cause)) throw error;
      throw new Error('Der Gig konnte nicht gelöscht werden. Bitte versuche es erneut.');
    }
    if (result === 'busy') throw new Error('Der Gig wird gerade abgeglichen oder gelöscht. Bitte versuche es gleich erneut.');
    if (result === 'changed') throw new Error('Der Gig wurde inzwischen geändert. Schließe die Abfrage und prüfe den aktuellen Stand.');
    if (result === 'too-large') throw new Error('Die Historie ist für das gemeinsame Löschen zu groß. Der Gig bleibt erhalten.');
    if (user !== account) return;
    location.hash = '#booking';
    message(result === 'missing' ? 'Der Gig ist bereits gelöscht.' : 'Der Gig wurde gelöscht.');
  });
  dialog.dataset.area = 'gigs';
}

function openGigBackup() {
  if (!areaAvailable('booking')) return;
  const account = user;
  let busy = false;
  const element = form('Gigs importieren oder sichern', `<p>Die JSON-Datei enthält vertrauliche Planungsdaten und die gesamte Historie. Bewahre sie geschützt auf.</p>
    <button type="button" id="gig-backup-export">Gigs als JSON sichern</button>
    <label>JSON-Sicherung<input name="file" type="file" accept=".json,application/json" required></label>
    <p>Gigs mit gleicher ID werden aus der Sicherung wiederhergestellt. Gigs außerhalb der Datei bleiben bestehen. Kalendertermine werden beim Import nicht geändert.</p>
    <p role="status" id="gig-backup-progress"></p>`, async values => {
    if (busy) return false;
    let records, backup;
    try { backup = JSON.parse(await values.get('file').text()); records = readGigBackup(backup); }
    catch { throw new Error('Diese Datei enthält keine gültige TO-Central-Gig-Sicherung.'); }
    if (!sandboxMode && backup.environment === 'test') throw new Error('Sicherungen aus der Testumgebung können nur in der Testumgebung geöffnet werden.');
    if (sandboxMode && backup.environment !== 'test') records = records.map((record, index) => ({
      gig: sandboxGig(record.gig, index),
      details: sandboxPlanning(record.details, index),
      history: record.history.map(sandboxHistory),
    }));
    if (!records.length) throw new Error('Die Sicherung enthält keine Gigs.');
    const existing = new Set(gigs.map(gig => gig.id));
    const replaced = records.filter(record => existing.has(record.gig.id)).length;
    if (!window.confirm(`${records.length} Gig(s) wiederherstellen? ${replaced} bestehende Gig(s) mit gleicher ID werden samt Historie ersetzt.`)) return false;
    busy = true;
    const progress = element.querySelector('#gig-backup-progress');
    const exportButton = element.querySelector('#gig-backup-export');
    exportButton.disabled = true;
    let completed = 0;
    try {
      if (hosted) {
        for (const record of records) {
          if (account !== user) throw new Error('Die Anmeldung hat sich geändert.');
          progress.textContent = `Wiederherstellung läuft (${completed} von ${records.length}).`;
          const result = await cloud.restoreGig(record);
          if (result !== true) throw new Error(result === 'calendar-busy' ? 'Für diesen Gig läuft ein Kalenderabgleich.' : 'Ein Gig wurde gleichzeitig geändert.');
          completed++;
        }
      } else {
        restoreLocalGigs(records);
        completed = records.length;
      }
      gigFilter = '';
      refreshGigBoard();
      message(`${completed} Gig(s) wiederhergestellt.`);
    } catch (error) {
      throw new Error(`Import nach ${completed} von ${records.length} Gig(s) angehalten. ${error.message}`);
    } finally {
      busy = false;
      exportButton.disabled = false;
    }
  }, 'Sicherung wiederherstellen');
  dialog.dataset.area = 'gigs';
  const control = element.querySelector('#gig-backup-export');
  control.onclick = async () => {
    if (busy) return;
    busy = true;
    control.disabled = true;
    const progress = element.querySelector('#gig-backup-progress');
    progress.textContent = 'Sicherung wird erstellt.';
    try {
      const records = hosted ? await cloud.exportGigs() : gigs.map(gig => ({ gig, ...localPlanning(gig.id) }));
      if (user !== account) return;
      const backup = createGigBackup(records);
      if (sandboxMode) backup.environment = 'test';
      download(JSON.stringify(backup, null, 2), 'application/json', `to-central-${fieldScope}gigs.json`);
      progress.textContent = 'JSON-Sicherung erstellt.';
    } catch { progress.textContent = 'Die Sicherung konnte nicht erstellt werden. Bitte versuche es erneut.'; }
    finally { busy = false; control.disabled = false; }
  };
}

function editGigPlanning(gig, contractsOnly = false) {
  if (!planningData) return;
  const account = user;
  const existing = planningData.details;
  const eventId = id();
  const contractFields = `<p>Ein Google-Drive-Link pro Zeile. Für einen eigenen Linknamen verwende <code>Dateiname | Link</code>.</p>
    ${Object.entries(gigContractFields).map(([field, label]) =>
      `<label>${label}<textarea name="${field}" rows="3">${html(splitContractLinks(existing[field]).map(link =>
        existing.contractFileNames?.[link] ? `${existing.contractFileNames[link]} | ${link}` : link).join('\n'))}</textarea></label>`).join('')}`;
  form(contractsOnly ? 'Verträge zuordnen' : 'Planungsdaten bearbeiten',
    contractsOnly ? contractFields : `${Object.entries(planningFields).filter(([field]) => field !== 'price')
    .map(([field, label]) => Object.hasOwn(planningEmailFields, field)
      ? `<label>${label}<textarea name="${field}" inputmode="email" maxlength="400" rows="1">${html(splitPlanningEmails(existing[field]).join('\n'))}</textarea>
          <small>Mehrere Adressen mit Komma oder je Zeile eingeben.</small></label>`
      : `<label>${label}<textarea name="${field}" maxlength="400" rows="2">${html(existing[field] ?? '')}</textarea></label>`).join('')}
    <label>Verhandelter Preis (brutto)<input name="price" inputmode="decimal" maxlength="400" value="${html(existing.price ?? '')}"></label>
    <label>Umsatzsteuer auf den verhandelten Preis (%)<input name="priceTaxRate" inputmode="decimal" required
      value="${html((existing.priceTaxRate ?? defaultGigTaxRates.priceTaxRate).toLocaleString('de-DE'))}"></label>
    <label>Kosten Technik (netto)<input name="technologyNet" inputmode="decimal" maxlength="400" value="${html(existing.technologyNet ?? '')}"></label>
    <label>Umsatzsteuer auf die Technikkosten (%)<input name="technologyTaxRate" inputmode="decimal" required
      value="${html((existing.technologyTaxRate ?? defaultGigTaxRates.technologyTaxRate).toLocaleString('de-DE'))}"></label>
    <label class="checkbox"><input type="checkbox" name="systemInPlace"${existing.systemInPlace ? ' checked' : ''}> Anlage steht</label>`, async values => {
    const input = { ...Object.fromEntries(values), systemInPlace: values.has('systemInPlace') };
    if (contractsOnly) {
      Object.assign(input, existing);
      input.contractFileNames = {};
      for (const field of Object.keys(gigContractFields)) {
        const rows = parseContractRows(values.get(field));
        input[field] = rows.map(row => row.link).join('\n');
        for (const { link, name } of rows) {
          if (name) input.contractFileNames[link] = name;
        }
      }
    }
    const { details, changes, error } = preparePlanning(input, existing);
    if (error === 'amount') throw new Error('Bitte gib einen gültigen Eurobetrag ein, zum Beispiel 1.250,50.');
    if (error === 'tax-rate') throw new Error('Bitte gib einen Steuersatz von 0 bis 100 % mit höchstens zwei Nachkommastellen ein.');
    if (error === 'email') throw new Error('Bitte prüfe die Kunden- und Rechnungs-E-Mail-Adressen.');
    if (error === 'contract-link') throw new Error('Prüfe die Drive-Links und die Dateinamen. Ein Dateiname darf bis zu 255 Zeichen lang sein.');
    if (error) throw new Error('Bitte prüfe die Länge der Angaben.');
    if (!changes.length) return;
    if (user !== account) return false;
    if (hosted) {
      if (!await cloud.saveGigPlanning(gig.id, details, existing.revision ?? 0, changes, eventId)) throw new Error('Die Daten wurden inzwischen geändert. Öffne das Formular erneut.');
    } else {
      const data = localPlanning(gig.id);
      if ((data.details.revision ?? 0) !== (existing.revision ?? 0)) throw new Error('Die Daten wurden inzwischen geändert. Öffne das Formular erneut.');
      data.details = details;
      localHistory(data, { type: 'details', text: changes.join('\n') });
      saveLocalPlanning(gig.id, data);
      planningData = data;
      refreshGigBoard();
    }
    message(contractsOnly ? 'Vertragszuordnung gespeichert.' : 'Planungsdaten gespeichert.');
  });
  dialog.dataset.area = 'gigs';
}

function editGigNote(gig, dictated = false, original) {
  const account = user;
  const eventId = id();
  const title = dictated ? 'Sprachnotiz' : 'Textnotiz';
  const element = form(original ? `${title} bearbeiten` : title, `<label>Notiz<textarea name="text" maxlength="5000" rows="6" required>${html(original?.text ?? '')}</textarea></label>
    ${dictated ? '<button type="button" id="start-dictation">Diktat starten</button><p class="subtle" id="dictation-status">Du kannst auch die Diktierfunktion deiner Tastatur nutzen.</p>' : ''}`, async values => {
    const text = values.get('text').trim();
    if (!text || text.length > 5000) throw new Error('Bitte gib einen gültigen Notiztext ein.');
    if (user !== account) return false;
    if (original?.text === text) return;
    const type = dictated ? 'dictated' : 'note';
    if (hosted) {
      if (original) {
        try {
          if (!await cloud.editGigNote(gig.id, gig.historyVersion, original, text)) {
            throw new Error('Die Notiz wurde inzwischen geändert. Öffne sie erneut.');
          }
        } catch (error) {
          throw new Error(error.code ? 'Die Notiz konnte nicht gespeichert werden. Prüfe deinen Zugriff und versuche es erneut.' : error.message);
        }
      } else await cloud.addGigNote(gig.id, eventId, type, text);
    }
    else {
      const data = localPlanning(gig.id);
      if (original) {
        const note = data.history.find(entry => entry.id === original.id);
        if (!note || note.text !== original.text || note.type !== original.type) {
          throw new Error('Die Notiz wurde inzwischen geändert. Öffne sie erneut.');
        }
        note.text = text;
      } else localHistory(data, { type, text });
      saveLocalPlanning(gig.id, data);
      planningData = data;
      refreshGigBoard();
    }
    message('Notiz gespeichert.');
  });
  dialog.dataset.area = 'gigs';
  if (dictated) element.querySelector('#start-dictation').onclick = () => startDictation(element);
}

function startDictation(element) {
  const SpeechRecognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const status = element.querySelector('#dictation-status');
  const control = element.querySelector('#start-dictation');
  if (!SpeechRecognition) { status.textContent = 'Dieser Browser unterstützt kein direktes Diktat. Nutze das Mikrofon deiner Tastatur.'; return; }
  if (activeDictation) { activeDictation.stop(); return; }
  const recognition = new SpeechRecognition();
  recognition.lang = 'de-DE';
  recognition.continuous = true;
  let failed = false;
  const submit = element.querySelector('[type=submit]');
  recognition.onresult = event => {
    if (!element.isConnected || activeDictation !== recognition) return;
    for (let index = event.resultIndex; index < event.results.length; index++) {
      if (!event.results[index].isFinal) continue;
      const field = element.elements.text;
      field.value = `${field.value}${field.value ? ' ' : ''}${event.results[index][0].transcript}`.slice(0, 5000);
    }
  };
  recognition.onerror = () => {
    failed = true;
    status.textContent = 'Diktat nicht verfügbar. Du kannst den Text eintippen oder die Tastatur verwenden.';
  };
  recognition.onend = () => {
    if (activeDictation === recognition) activeDictation = undefined;
    control.textContent = 'Diktat starten';
    submit.disabled = false;
    if (!failed) status.textContent = 'Diktat beendet. Du kannst den erkannten Text vor dem Speichern bearbeiten.';
  };
  try {
    recognition.start();
    activeDictation = recognition;
    submit.disabled = true;
    control.textContent = 'Diktat beenden';
    status.textContent = 'Diktat läuft. Prüfe den erkannten Text vor dem Speichern.';
  } catch { status.textContent = 'Diktat konnte nicht gestartet werden.'; }
}

dialog.addEventListener('close', () => {
  activeDictation?.abort();
  activeDictation = undefined;
});

app.addEventListener('toggle', event => {
  if (event.target.id === 'gig-previous-tasks') {
    previousGigTasksOpen = event.target.open;
    return;
  }
  if (!event.target.matches('.gig-history-entry')) return;
  const entry = event.target.dataset.historyId;
  if (event.target.open) collapsedHistory.delete(entry);
  else collapsedHistory.add(entry);
}, true);

function stopCalendar() {
  stopWatchingCalendarConfig?.();
  stopWatchingCalendarConfig = undefined;
  calendarConfig = undefined;
  calendarToken = undefined;
  calendarConnecting = false;
  calendarSyncs.clear();
}

function editCalendarSettings() {
  if (!hosted || sandboxMode || !memberAdmin || currentSettingsSection !== 'kalender') return;
  const account = user;
  form('Bandkalender einrichten', `
    <p>Trage die Kalender-IDs aus den Google-Kalendereinstellungen ein. Für den Abgleich braucht das verbundene Google-Konto Schreibrechte in beiden Kalendern.</p>
    <label>Kalender-ID für Törn On! Anfragen<input name="inquiries" maxlength="254" required value="${html(calendarConfig?.inquiries ?? '')}"></label>
    <label>Kalender-ID für Törn On! Gigs + Proben<input name="confirmed" maxlength="254" required value="${html(calendarConfig?.confirmed ?? '')}"></label>`, async values => {
    const inquiries = values.get('inquiries').trim();
    const confirmed = values.get('confirmed').trim();
    if (![inquiries, confirmed].every(value => /^[^\s/]+@[^\s/]+$/.test(value)) || inquiries === confirmed) {
      throw new Error('Bitte gib zwei unterschiedliche Kalender-IDs ein.');
    }
    if (user !== account || !memberAdmin) return false;
    try { await cloud.saveCalendarConfig({ inquiries, confirmed }); }
    catch { throw new Error('Die Kalendereinstellungen konnten nicht gespeichert werden.'); }
    message('Bandkalender gespeichert.');
  });
  dialog.dataset.area = 'gigs';
}

function isGigPage() {
  return currentPage === 'gigs' || currentPage === 'booking';
}

function refreshGigBoard() {
  if (isGigPage() && (!hosted || accessState === 'ready')) renderGigBoard();
}

async function connectGigCalendar() {
  if (calendarToken) return true;
  if (calendarConnecting || !calendarConfig) return false;
  const account = user;
  calendarConnecting = true;
  refreshGigBoard();
  try {
    const token = await cloud.authorizeCalendar();
    if (user !== account) return false;
    calendarToken = token;
    return true;
  } catch {
    if (user === account) message('Google-Kalender konnte nicht verbunden werden. Bitte prüfe die Freigabe und versuche es erneut.');
    return false;
  } finally {
    if (user === account) {
      calendarConnecting = false;
      refreshGigBoard();
    }
  }
}

async function syncGig(gigId) {
  if (!calendarToken || !calendarConfig || calendarSyncs.has(gigId)) return;
  const account = user;
  const config = calendarConfig;
  const lockToken = id();
  const started = Date.now();
  calendarSyncs.add(gigId);
  refreshGigBoard();
  let locked = false;
  try {
    const gig = await cloud.beginCalendarSync(gigId, lockToken);
    if (gig === 'busy') {
      message('Der Gig wird bereits mit Google-Kalender abgeglichen.');
      return;
    }
    if (!gig) return;
    locked = true;
    const calendar = googleCalendar(calendarToken, () => {
      if (user !== account || Date.now() - started > 75000) throw new Error('Calendar sync interrupted.');
    });
    await syncCalendarEvent(calendar, gig, config);
    if (!await cloud.finishCalendarSync(gigId, lockToken, true)) throw new Error('Calendar sync lease lost.');
    locked = false;
    if (user === account) message('Google-Kalender abgeglichen.');
  } catch (error) {
    if (user === account) {
      if (['unauthorized', 'forbidden'].includes(error.cause)) calendarToken = undefined;
      message(error.cause === 'forbidden'
        ? 'Kalenderabgleich ausstehend. Prüfe die Kalenderfreigaben und die Google Calendar API.'
        : 'Kalenderabgleich ausstehend. Bitte verbinde den Kalender bei Bedarf erneut und versuche es noch einmal.');
    }
  } finally {
    if (user === account) {
      if (locked) await cloud.finishCalendarSync(gigId, lockToken, false).catch(() => {});
      calendarSyncs.delete(gigId);
      refreshGigBoard();
    }
  }
}

function editGig(existing) {
  const account = user;
  const gigId = existing?.id ?? id();
  const draftTimes = new Map(Object.entries(existing?.playTimes ?? {}).filter(([, value]) => typeof value === 'string')
    .map(([day, value]) => [day, value.split('/')]));
  const element = form(existing ? 'Gig bearbeiten' : 'Neue Gig-Anfrage', `
    <label>Name<input name="title" maxlength="120" required value="${html(existing?.title ?? '')}"></label>
    <label>Beginn (optional)<input name="date" type="date" min="1000-01-01" max="9999-12-31" value="${html(existing?.date ?? '')}"></label>
    <label>Ende bei mehrtägigen Gigs (optional)<input name="endDate" type="date" min="1000-01-01" max="9999-12-31" value="${html(existing?.endDate ?? '')}"></label>
    <fieldset><legend>Spielzeiten (optional)</legend><div data-play-times></div></fieldset>
    <label>Veranstaltungsort (optional)<input name="location" maxlength="160" value="${html(existing?.location ?? '')}"></label>
    <label>Auftrittsadresse (optional)<textarea name="venueAddress" maxlength="400" rows="2">${html(existing?.venueAddress ?? '')}</textarea></label>
    ${existing ? `<label>Status<select name="status">${Object.entries(gigStatuses).map(([status, title]) =>
      `<option value="${status}"${status === existing.status ? ' selected' : ''}>${title}</option>`).join('')}</select></label>` : ''}
    <label>Bandinterne Notizen (optional)<textarea name="notes" maxlength="2000" rows="4">${html(existing?.notes ?? '')}</textarea></label>`, async values => {
    const playTimes = {};
    for (const day of gigPlayDays(values.get('date'), values.get('endDate'))) {
      const start = values.get(`play-start-${day}`);
      const end = values.get(`play-end-${day}`);
      if (start || end) playTimes[day] = `${start}/${end}`;
    }
    const { gig, error } = prepareGig({ ...Object.fromEntries(values), playTimes }, existing);
    if (error === 'date') throw new Error('Bitte gib ein gültiges Datum ein.');
    if (error === 'date-range') throw new Error('Für ein Enddatum brauchst du einen Beginn. Das Ende darf frühestens am Tag des Beginns liegen.');
    if (error === 'play-times') throw new Error('Gib für jede Spielzeit sowohl Beginn als auch Ende an.');
    if (error) throw new Error('Bitte prüfe Name, Status und Länge der Angaben.');
    const expectedRevision = existing?.revision ?? 0;
    if (hosted && (account !== user || accessState !== 'ready')) return false;

    let saved;
    try {
      if (hosted) {
        saved = await cloud.saveGig(gigId, gig, expectedRevision);
      } else {
        const current = JSON.parse(localStorage.getItem(gigStorageKey) ?? '[]');
        saved = (current.find(item => item.id === gigId)?.revision ?? 0) === expectedRevision;
        const next = saved ? [...current.filter(item => item.id !== gigId), { ...gig, id: gigId }] : current;
        if (saved) {
          localStorage.setItem(gigStorageKey, JSON.stringify(next));
          const event = statusHistory(gig, existing);
          if (event) {
            const data = localPlanning(gigId);
            localHistory(data, event);
            saveLocalPlanning(gigId, data);
            if (planningGigId === gigId) planningData = data;
          }
        }
        gigs = next;
      }
    } catch {
      throw new Error('Der Gig konnte nicht gespeichert werden. Bitte versuche es erneut.');
    }
    if (saved === 'calendar-busy') throw new Error('Der Kalenderabgleich läuft gerade. Bitte speichere danach erneut.');
    if (!saved) {
      if (!hosted) renderGigBoard();
      throw new Error('Der Gig wurde inzwischen geändert. Schließe das Formular und öffne die Karte erneut.');
    }
    if (account !== user) return false;
    if (gigFilter && gigFilter !== gig.status) gigFilter = '';
    render();
    message(existing ? 'Gig gespeichert.' : 'Gig-Anfrage angelegt.');
    if (hosted && calendarToken && calendarConfig && (gig.date || existing?.calendarSyncedRevision !== undefined)) {
      void syncGig(gigId);
    }
  });
  const schedule = element.querySelector('[data-play-times]');
  function renderPlayTimes() {
    for (const row of schedule.querySelectorAll('[data-play-day]')) {
      draftTimes.set(row.dataset.playDay, [...row.querySelectorAll('input')].map(input => input.value));
    }
    const days = gigPlayDays(element.elements.date.value, element.elements.endDate.value);
    schedule.innerHTML = days.length ? days.map((day, index) => {
      const [start = '', end = ''] = draftTimes.get(day) ?? [];
      return `<div class="gig-play-fields" data-play-day="${day}">
        <strong>Tag ${index + 1} · ${html(pollDateLabel(day))}</strong>
        <label>Von<input type="time" name="play-start-${day}" value="${html(start)}"></label>
        <label>Bis<input type="time" name="play-end-${day}" value="${html(end)}"></label>
      </div>`;
    }).join('') + '<small>Liegt das Ende vor dem Beginn, endet die Spielzeit am Folgetag.</small>'
      : '<p class="subtle">Wähle ein Auftrittsdatum oder einen Zeitraum von bis zu 366 Tagen.</p>';
  }
  element.elements.date.addEventListener('change', renderPlayTimes);
  element.elements.endDate.addEventListener('change', renderPlayTimes);
  renderPlayTimes();
  dialog.dataset.area = 'gigs';
}

function form(title, fields, onSubmit, submitLabel = 'Speichern') {
  delete dialog.dataset.area;
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  dialog.innerHTML = `<form><h2 id="dialog-title">${title}</h2><div class="fields">${fields}</div><div class="actions">
    <button class="primary" type="submit">${submitLabel}</button><button type="button" data-close>Schließen</button>
    </div><p role="alert"></p></form>`;
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  const element = dialog.querySelector('form');
  element.onsubmit = async event => {
    event.preventDefault();
    const submit = event.submitter ?? element.querySelector('[type=submit]');
    submit.disabled = true;
    try {
      if (await onSubmit(new FormData(element), event.submitter?.value) !== false && dialog.contains(element)) dialog.close();
    } catch (error) {
      element.querySelector('[role=alert]').textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  };
  if (!dialog.open) dialog.showModal();
  updateDialogViewport();
  return element;
}

function editSong(song) {
  const sets = activeSets();
  const showAssignment = song && plannerMode() === 'desktop';
  const gemaRow = ({ title = '', artist = '' } = {}) => `<div class="gema-row">
    <label>Titel<input name="gemaTitle" maxlength="200" value="${html(title)}"></label>
    <label>Interpret<input name="gemaArtist" maxlength="200" value="${html(artist)}"></label>
    <button type="button" data-gema-remove aria-label="Titel und Interpret entfernen">Entfernen</button>
  </div>`;
  const element = form(song ? 'Song bearbeiten' : 'Neuer Song', `
    <fieldset><legend>Song bearbeiten</legend>
    <label>Anzeigename für Setlisten<input name="title" required maxlength="200" value="${html(song?.title ?? '')}"></label>
    <label>Dauer in Minuten<input name="durationMinutes" type="number" min="0.01" step="0.01" required
      value="${song?.durationMinutes ?? defaultSongDuration}"></label>
    <label>Kommentar (optional)<textarea name="comment" rows="3" maxlength="300">${html(song?.comment ?? '')}</textarea></label>
    <label>Markierung<select name="marking">${markings(plan).map(item =>
      `<option value="${item.id}" ${item.id === markingId(song) ? 'selected' : ''}>${html(item.label)} (${item.name})</option>`).join('')}</select></label>
    <fieldset class="gema-fields"><legend>GEMA-Informationen (optional)</legend>
      <div data-gema-rows>${song?.gemaEntries?.length ? song.gemaEntries.map(gemaRow).join('') : gemaRow()}</div>
      <button type="button" data-gema-add>Titel und Interpret hinzufügen</button>
    </fieldset>
    </fieldset>
    ${showAssignment ? `<fieldset id="song-assignment"><legend>Set zuordnen</legend>
      ${sets.length ? `<label>Set<select name="target">${sets.map(set =>
        `<option value="${html(set.id)}">${html(set.title)}</option>`).join('')}</select></label>
      <button type="submit" value="assign" formnovalidate>Zu Set hinzufügen</button>` : '<p>Lege zuerst ein Set an.</p>'}
    </fieldset>` : ''}
  `, async (values, action) => {
    if (action === 'assign') {
      if (await change(placeSong(plan, { songId: song.id, targetSetId: values.get('target'), newId: id() }))) {
        message('Song zum Set hinzugefügt.');
      }
      return false;
    }
    const title = values.get('title').trim();
    if (!title) throw new Error('Bitte gib einen Anzeigenamen für die Setlisten ein.');
    const durationMinutes = Number(values.get('durationMinutes'));
    if (!validSongDuration(durationMinutes)) throw new Error('Bitte gib eine positive Dauer mit höchstens zwei Nachkommastellen ein.');
    const artists = values.getAll('gemaArtist');
    const gemaEntries = values.getAll('gemaTitle').map((name, index) => ({ title: name.trim(), artist: artists[index].trim() }))
      .filter(entry => entry.title || entry.artist);
    const comment = values.get('comment').trim();
    const updated = { id: song?.id ?? id(), title, durationMinutes, marking: values.get('marking'),
      ...(comment ? { comment } : {}), ...(gemaEntries.length ? { gemaEntries } : {}) };
    if (!await change({ ...plan, songs: song ? plan.songs.map(item => item.id === song.id ? updated : item) : [...plan.songs, updated] })) return false;
    if (song) {
      element.querySelector('[role=alert]').textContent = 'Song gespeichert.';
      return false;
    }
  });
  const gemaFields = element.querySelector('.gema-fields');
  const gemaRows = gemaFields.querySelector('[data-gema-rows]');
  const addGema = gemaFields.querySelector('[data-gema-add]');
  addGema.onclick = () => {
    gemaRows.insertAdjacentHTML('beforeend', gemaRow());
    gemaRows.lastElementChild.querySelector('input').focus();
  };
  gemaRows.onclick = event => {
    const remove = event.target.closest('[data-gema-remove]');
    if (!remove) return;
    remove.closest('.gema-row').remove();
    addGema.focus();
  };
  if (showAssignment) {
    const assignment = element.querySelector('#song-assignment');
    const save = element.querySelector('.actions [type=submit]');
    assignment.before(save);
    element.querySelector('fieldset').append(save);
  }
}

function editSet(set) {
  const ordered = setsOnBoard();
  const index = ordered.indexOf(set);
  const element = form(set ? 'Set-Optionen' : 'Neues Set',
    `<label>Name<input name="title" required maxlength="120" value="${html(set?.title ?? '')}"></label>
      ${set ? `<div class="actions">
        <button type="button" id="set-earlier" ${index <= 0 ? 'disabled' : ''}>Weiter nach vorne</button>
        <button type="button" id="set-later" ${index >= ordered.length - 1 ? 'disabled' : ''}>Weiter nach hinten</button>
        <button type="button" id="set-delete" class="danger"><span aria-hidden="true">🗑</span> Set löschen</button>
      </div>` : ''}`, async values => {
      const title = values.get('title').trim();
      if (!title) throw new Error('Bitte gib einen Namen ein.');
      if (set) {
        return change({ ...plan, sets: plan.sets.map(item => item === set ? { ...set, title } : item) });
      }
      const newSet = { id: id(), title, entries: [], createdAt: Date.now() };
      const previousOrder = boardOrder;
      const nextOrder = [newSet.id, ...boardOrder];
      boardOrder = nextOrder;
      const saved = await change(addSet(plan, newSet, selectedCollectionId));
      if (!saved && boardOrder === nextOrder) boardOrder = previousOrder;
      if (saved && plannerMode() === 'mobile') location.hash = mobileRouteFor('set', newSet.id);
      return saved;
    });
  if (set) {
    element.querySelector('#set-earlier').onclick = () => {
      moveSetOnBoard(set.id, ordered[index - 1].id);
      dialog.close();
    };
    element.querySelector('#set-later').onclick = () => {
      moveSetOnBoard(set.id, ordered[index + 1].id, true);
      dialog.close();
    };
    element.querySelector('#set-delete').onclick = () => confirmDeletion('Set löschen', set.title,
      'Das Set wird auch aus allen Sammlungen entfernt. Die Songs bleiben im Repertoire.',
      () => change(removeSet(plan, set.id)));
  }
}

function confirmDeletion(action, title, detail, onConfirm) {
  const confirmation = form(`${action}?`, `
    <p>Möchtest du <strong>${html(title)}</strong> löschen?</p>
    <p>${html(detail)}</p>`, onConfirm, action);
  confirmation.querySelector('[type=submit]').classList.replace('primary', 'danger');
  const cancel = confirmation.querySelector('[data-close]');
  cancel.textContent = 'Abbrechen';
  cancel.focus();
}

function editOverviewPosition(set) {
  const sets = activeSets();
  const current = sets.indexOf(set) + 1;
  form('Position in der Übersicht', `
    <p>${html(set.title)}</p>
    <label>Position<select name="position" aria-label="Position">${sets.map((_, index) =>
      `<option value="${index + 1}" ${index + 1 === current ? 'selected' : ''}>${index + 1}</option>`).join('')}</select></label>
  `, values => {
    boardOrder = setsOnBoard().map(set => set.id);
    return change(setOverviewPosition(plan, set.id, Number(values.get('position')), selectedCollectionId));
  });
}

function collectionRoute(collectionId) {
  return `planer/${encodeURIComponent(collectionId)}`;
}

function editCollection(collection) {
  const included = new Set(collection?.setIds ?? []);
  const element = form(collection ? 'Set-Sammlung bearbeiten' : 'Neue Set-Sammlung', `
    <label>Name<input name="title" required maxlength="120" value="${html(collection?.title ?? '')}"></label>
    <fieldset><legend>Bestehende Sets auswählen</legend>
      <p class="subtle">Ausgewählte Sets bleiben mit allen Sammlungen verknüpft, in denen sie verwendet werden.</p>
      ${plan.sets.map(set => `<label class="checkbox"><input type="checkbox" name="set" value="${html(set.id)}"
        ${included.has(set.id) ? 'checked' : ''}>${html(set.title)}</label>`).join('') || '<p>Es sind noch keine Sets vorhanden.</p>'}
    </fieldset>
    ${collection ? '<button type="button" id="collection-delete" class="danger"><span aria-hidden="true">🗑</span> Sammlung löschen</button>' : ''}`, values => {
    const title = values.get('title').trim();
    if (!title) throw new Error('Bitte gib einen Namen ein.');
    const nextId = collection?.id ?? id();
    return change(saveCollection(plan, { id: nextId, title, setIds: values.getAll('set') })).then(saved => {
      if (saved) location.hash = collectionRoute(nextId);
      return saved;
    });
  });
  if (collection) {
    element.querySelector('#collection-delete').onclick = () => confirmDeletion('Sammlung löschen', collection.title,
      'Die enthaltenen Sets bleiben unter „Alle Sets“ und in ihren anderen Sammlungen verfügbar.', async () => {
        const saved = await change({ ...plan, collections: plan.collections.filter(item => item.id !== collection.id) });
        if (saved) location.hash = 'planer';
        return saved;
      });
  }
}

function moveSong(songId, sourceSetId, entryId) {
  const sets = activeSets();
  if (!sets.length) return message('Lege zuerst ein Set an.');
  const song = plan.songs.find(song => song.id === songId);
  const element = form(entryId ? 'Song verschieben' : 'Song hinzufügen', `
    <p>${html(song.title)}</p>
    <label>Ziel-Set<select name="target">${sets.map(set =>
      `<option value="${html(set.id)}" ${set.id === sourceSetId ? 'selected' : ''}>${html(set.title)}</option>`).join('')}</select></label>
    <label>Position<select name="before"></select></label>
    ${entryId ? '<button type="button" id="remove-entry">Aus Set entfernen</button>' : ''}
  `, async values => {
    const targetSetId = values.get('target');
    const saved = await change(placeSong(plan, { songId, sourceSetId, entryId, targetSetId, beforeId: values.get('before'), newId: id() }));
    if (saved && !entryId) message('Song zum Set hinzugefügt.');
    return saved;
  },
  entryId ? 'Verschieben' : 'Hinzufügen');
  const target = element.elements.target;
  const updatePositions = () => {
    const entries = plan.sets.find(set => set.id === target.value).entries;
    element.elements.before.innerHTML = '<option value="">Ans Ende</option>' + entries.map((entry, index) =>
      entry.id === entryId ? '' : `<option value="${html(entry.id)}">Vor ${index + 1}. ${html(plan.songs.find(song => song.id === entry.songId).title)}</option>`).join('');
    if (target.value === sourceSetId) {
      element.elements.before.value = entries[entries.findIndex(entry => entry.id === entryId) + 1]?.id ?? '';
    }
  };
  target.onchange = updatePositions;
  updatePositions();
  if (entryId) element.querySelector('#remove-entry').onclick = async () => {
    if (await change({ ...plan, sets: plan.sets.map(set => set.id === sourceSetId
      ? { ...set, entries: set.entries.filter(entry => entry.id !== entryId) } : set) })) dialog.close();
  };
}

function openImport() {
  const element = form('Plan importieren oder sichern',
    `<p>Eine Plan-Datei ersetzt den ${hosted ? 'gemeinsamen Bandplan' : 'aktuellen Plan auf diesem Gerät'}. Sichere ihn bei Bedarf vorher.</p>` +
    '<label>Plan-Datei<input name="file" type="file" accept=".json,application/json" required></label>' +
    '<button type="button" id="backup">Plan als JSON sichern</button>', async values => {
      const current = plan;
      let imported, source;
      try {
        source = JSON.parse(await values.get('file').text());
        imported = readPlan(source);
      } catch {
        throw new Error('Diese Datei enthält keinen gültigen TO-Central-Plan.');
      }
      if (!sandboxMode && source.environment === 'test') throw new Error('Sicherungen aus der Testumgebung können nur in der Testumgebung geöffnet werden.');
      delete imported.environment;
      if (current !== plan) throw new Error('Der Plan wurde inzwischen geändert. Bitte versuche den Import erneut.');
      if (!await change(imported)) return false;
      message('Plan importiert.');
    }, 'Plan importieren');
  element.querySelector('#backup').onclick = () => download(JSON.stringify(sandboxMode ? { ...plan, environment: 'test' } : plan, null, 2), 'application/json', `to-central-${fieldScope}plan.json`);
}

let database;

async function sheetTransaction(mode, operate) {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(`to-central-${fieldScope}leadsheets`, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => {
    database = undefined;
    throw error;
  });
  const db = await database;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('files', mode);
    const result = operate(transaction.objectStore('files'));
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

function roleOptions() {
  return sheetRoles.map(role => `<option>${role}</option>`).join('');
}

async function attachSheet(song) {
  try {
    await loadSheets();
  } catch {
    return message('Die lokalen Lead-Sheets konnten nicht geladen werden.');
  }
  const element = form('Lead-Sheets verwalten', `<p>${html(song.title)}</p>
    <label>Besetzung<select name="role">${roleOptions()}</select></label>
    <label>PDF-Datei<input name="file" type="file" accept=".pdf,application/pdf" required></label>
    <p class="subtle" id="sheet-state"></p>
    <button type="button" id="remove-sheet">Zuordnung entfernen</button>`, async values => {
      const bytes = await values.get('file').arrayBuffer();
      try {
        if (!(await PDFLib.PDFDocument.load(bytes)).getPageCount()) throw new Error();
      } catch {
        throw new Error('Bitte wähle ein lesbares, unverschlüsseltes PDF.');
      }
      const key = JSON.stringify([plan.id, song.id, values.get('role')]);
      try {
        await sheetTransaction('readwrite', store => store.put(bytes, key));
      } catch {
        throw new Error('Das PDF konnte auf diesem Gerät nicht gespeichert werden.');
      }
      sheets.set(key, bytes);
      message('Lead-Sheet gespeichert.');
    });
  const keyForRole = () => JSON.stringify([plan.id, song.id, element.elements.role.value]);
  const remove = element.querySelector('#remove-sheet');
  const update = () => {
    const exists = sheets.has(keyForRole());
    remove.disabled = !exists;
    element.querySelector('#sheet-state').textContent = exists
      ? 'Für diese Besetzung liegt ein lokales PDF vor. Beim Speichern wird es ersetzt.'
      : 'Für diese Besetzung ist noch kein PDF zugeordnet.';
  };
  element.elements.role.onchange = update;
  remove.onclick = async () => {
    const key = keyForRole();
    remove.disabled = true;
    try {
      await sheetTransaction('readwrite', store => store.delete(key));
      sheets.delete(key);
      message('Lead-Sheet-Zuordnung entfernt.');
    } catch {
      element.querySelector('[role=alert]').textContent = 'Die Zuordnung konnte nicht entfernt werden.';
    }
    update();
  };
  update();
}

async function loadSheets() {
  const records = await sheetTransaction('readonly', store => ({
    keys: store.getAllKeys(), values: store.getAll(),
  }));
  sheets.clear();
  records.keys.result.forEach((key, index) => sheets.set(key, records.values.result[index]));
}

async function openExport() {
  try {
    await loadSheets();
  } catch {
    return message('Die lokalen Lead-Sheets konnten nicht geladen werden.');
  }
  const element = form('Lead-Sheets als PDF', `
    <label>Besetzung<select name="role">${roleOptions()}</select></label>
    <fieldset><legend>Sets auswählen</legend>
      <button type="button" id="all-sets">Alle auswählen</button>
      ${plan.sets.map(set => `<label class="checkbox"><input type="checkbox" name="set" value="${html(set.id)}">${html(set.title)}</label>`).join('')}
    </fieldset><div id="sheet-summary"></div>`, async values => {
      const selected = exportRows(plan, new Set(values.getAll('set')), values.get('role'), sheets);
      const rows = selected.flatMap(set => set.rows);
      const available = rows.filter(row => row.sheet);
      if (!available.length) throw new Error('Für die Auswahl ist kein Lead-Sheet verfügbar.');
      const missing = rows.length - available.length;
      if (missing && !values.has('allow-missing')) throw new Error('Bestätige den Export ohne die fehlenden PDFs.');
      const result = await PDFLib.PDFDocument.create();
      for (const row of available) {
        const source = await PDFLib.PDFDocument.load(row.sheet);
        for (const page of await result.copyPages(source, source.getPageIndices())) result.addPage(page);
      }
      download(await result.save(), 'application/pdf', `Lead-Sheets-${values.get('role')}.pdf`);
      message(`PDF mit ${result.getPageCount()} Seiten erstellt.`);
    }, 'PDF herunterladen');
  const summary = element.querySelector('#sheet-summary');
  const updateSummary = () => {
    const values = new FormData(element);
    const selected = exportRows(plan, new Set(values.getAll('set')), values.get('role'), sheets);
    const rows = selected.flatMap(set => set.rows);
    summary.innerHTML = selected.map(set => `<details open><summary>${html(set.title)}</summary><ol>${set.rows.map(row =>
      `<li>${html(row.title)} · ${row.source ? `<abbr title="${row.source}">${abbreviations[row.source]}</abbr> <span class="subtle">(${row.source})</span>` : '<span class="review">Lead-Sheet fehlt</span>'}</li>`).join('')}</ol></details>`).join('');
    if (rows.some(row => !row.sheet)) summary.insertAdjacentHTML('beforeend',
      '<label class="checkbox"><input type="checkbox" name="allow-missing" required> Ohne fehlende Lead-Sheets exportieren</label>');
    element.querySelector('[type=submit]').disabled = !rows.some(row => row.sheet);
  };
  element.onchange = event => {
    if (event.target.name !== 'allow-missing') updateSummary();
  };
  element.querySelector('#all-sets').onclick = () => {
    for (const checkbox of element.querySelectorAll('[name=set]')) checkbox.checked = true;
    updateSummary();
  };
  updateSummary();
}

document.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'sandbox-refresh') {
    openSandboxRefresh();
    return;
  }
  if (action === 'reload-app') {
    if (saving) message('Der Bandplan wird noch gespeichert. Bitte warte kurz.');
    else location.reload();
    return;
  }
  if (action === 'install-app') {
    void installApp();
    return;
  }
  if (action !== 'login' && action !== 'logout') return;
  const control = event.target.closest('[data-action]');
  control.disabled = true;
  const operation = action === 'login' ? cloud.signIn()
    : Promise.resolve(presenceSession?.leave()).then(() => cloud.signOut());
  operation.catch(() => message('Die Anmeldung konnte nicht geändert werden. Bitte versuche es erneut.'))
    .finally(() => { control.disabled = false; });
});

app.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (!control) return;
  const row = control.closest('[data-song]');
  const set = plan.sets.find(set => set.id === control.closest('[data-set]')?.dataset.set);
  control.closest('details.mobile-options')?.removeAttribute('open');
  if (editActions.has(control.dataset.action) && !requireEditor()) return;
  switch (control.dataset.action) {
    case 'gig-retry': gigError = false; renderGigBoard(); break;
    case 'gig-calendar-settings': editCalendarSettings(); break;
    case 'gig-calendar-connect': void connectGigCalendar(); break;
    case 'gig-calendar-sync': {
      const gigId = control.closest('[data-gig-id]')?.dataset.gigId;
      if (gigId) void connectGigCalendar().then(connected => { if (connected) return syncGig(gigId); });
      break;
    }
    case 'gig-new': editGig(); break;
    case 'gig-backup': openGigBackup(); break;
    case 'gig-delete': {
      const gig = gigs?.find(item => item.id === control.closest('[data-gig-id]')?.dataset.gigId);
      if (gig && currentPage === 'booking') confirmGigDeletion(gig);
      break;
    }
    case 'poll-participants': void editPollParticipants(); break;
    case 'poll-create': void startGigPoll(); break;
    case 'poll-vote': void editPollVote(control.closest('[data-poll-day]')?.dataset.pollDay); break;
    case 'poll-replacement': editPollReplacement(control.closest('[data-voter]')?.dataset.voter,
      control.closest('[data-poll-day]')?.dataset.pollDay); break;
    case 'poll-comment': editPollComment(); break;
    case 'poll-reasons': void showPollReasons(); break;
    case 'gig-edit': {
      const gig = gigs?.find(item => item.id === control.closest('[data-gig-id]')?.dataset.gigId);
      if (gig) editGig(gig);
      break;
    }
    case 'gig-contract-configure':
      if (currentSettingsSection === 'vertragsordner' && memberAdmin) {
        chooseContractFolder(control.closest('[data-contract-field]')?.dataset.contractField);
      }
      break;
    case 'gig-contract-resume':
    case 'gig-contract-remove': {
      const gig = gigs?.find(item => item.id === control.closest('[data-gig-id]')?.dataset.gigId);
      const field = control.closest('[data-contract-field]')?.dataset.contractField;
      if (!gig || !Object.hasOwn(gigContractFields, field) || currentPage !== 'booking' || !areaAvailable('booking')) break;
      if (control.dataset.action === 'gig-contract-resume') {
        const file = pendingContractUploads.get(gig.id + '/' + field);
        if (file) void uploadGigContract(gig, field, file);
      }
      else if (window.confirm('Vertrag aus diesem Gig entfernen? Eine Datei in Google Drive bleibt dort erhalten.')) {
        void performContractChange(gig, field, async () => {
          if (!await saveContractLink(gig, field, control.dataset.contractLink, true)) {
            throw new Error('Die Vertragszuordnung konnte nicht entfernt werden.');
          }
          return 'Vertrag vom Gig entfernt.';
        });
      }
      break;
    }
    case 'gig-planning-edit':
    case 'gig-contracts-edit':
    case 'gig-note':
    case 'gig-note-edit':
    case 'gig-dictation': {
      const gig = gigs?.find(item => item.id === control.closest('[data-gig-id]')?.dataset.gigId);
      if (!gig || currentPage !== 'booking') break;
      if (['gig-planning-edit', 'gig-contracts-edit'].includes(control.dataset.action)) {
        editGigPlanning(gig, control.dataset.action === 'gig-contracts-edit');
      }
      else if (control.dataset.action === 'gig-note-edit') {
        const entryId = control.closest('[data-history-id]')?.dataset.historyId;
        const note = planningData?.history.find(entry => entry.id === entryId);
        if (note && ['note', 'dictated'].includes(note.type)) editGigNote(gig, note.type === 'dictated', note);
      } else editGigNote(gig, control.dataset.action === 'gig-dictation');
      break;
    }
    case 'gig-history-expand':
    case 'gig-history-collapse':
      for (const entry of app.querySelectorAll('.gig-history-entry')) entry.open = control.dataset.action === 'gig-history-expand';
      break;
    case 'claim-editor':
      if (editorUid !== user?.uid) {
        void presenceSession?.takeOver().catch(() => message('Die Bearbeitung konnte nicht übernommen werden.'));
      }
      break;
    case 'members-refresh': void refreshMembers(); break;
    case 'member-add': editMembership(); break;
    case 'own-alias': editOwnAlias(); break;
    case 'markings': editMarkings(); break;
    case 'member-enable':
    case 'member-disable':
      editMembership(control.closest('[data-member-email]').dataset.memberEmail, control.dataset.action === 'member-enable');
      break;
    case 'member-alias': {
      const email = control.closest('[data-member-email]').dataset.memberEmail;
      editMembership(email, true, true);
      break;
    }
    case 'member-role': editMemberRole(control.closest('[data-member-email]').dataset.memberEmail); break;
    case 'access-matrix': editAccessMatrix(); break;
    case 'preview': preview = !preview; render(); app.querySelector('[data-action=preview]').focus(); break;
    case 'toggle-planner-mode':
      plannerModePreference = plannerMode() === 'mobile' ? 'desktop' : 'mobile';
      try {
        localStorage.setItem(plannerModeKey, plannerModePreference);
      } catch {
        // Keep the selected layout for this session.
      }
      render();
      app.querySelector('[data-action=toggle-planner-mode]')?.focus();
      break;
    case 'undo':
      if (previous && (!hosted || undoRevision === revision)) void change(previous, { undo: true });
      break;
    case 'overview-pdf':
      control.disabled = true;
      makeOverviewPdf(PDFLib, { ...plan, sets: activeSets() }, activeCollection()?.title)
        .then(bytes => download(bytes, 'application/pdf', 'Setuebersicht.pdf'))
        .catch(() => message('Die Setübersicht konnte nicht exportiert werden.'))
        .finally(() => { control.disabled = false; });
      break;
    case 'import': openImport(); break;
    case 'export': void openExport(); break;
    case 'attach': void attachSheet(plan.songs.find(song => song.id === row?.dataset.song)); break;
    case 'song': editSong(plan.songs.find(song => song.id === row?.dataset.song)); break;
    case 'set': editSet(set); break;
    case 'collection-new': editCollection(); break;
    case 'collection-edit': editCollection(activeCollection()); break;
    case 'position': editOverviewPosition(set); break;
    case 'collapse':
      if (collapsedSets.has(set.id)) collapsedSets.delete(set.id);
      else collapsedSets.add(set.id);
      render();
      [...app.querySelectorAll('[data-set]')].find(card => card.dataset.set === set.id)?.querySelector('[data-action=collapse]').focus();
      break;
    case 'sort-asc':
    case 'sort-desc':
      sortDirection = control.dataset.action === 'sort-asc' ? 1 : -1;
      if (plannerMode() === 'mobile') {
        renderMobileSongs();
        control.textContent = sortDirection === 1 ? 'A–Z ↓' : 'Z–A ↑';
        control.dataset.action = sortDirection === 1 ? 'sort-desc' : 'sort-asc';
        break;
      }
      renderRepertoire();
      app.querySelector('[data-action=sort-asc]').setAttribute('aria-pressed', sortDirection === 1);
      app.querySelector('[data-action=sort-desc]').setAttribute('aria-pressed', sortDirection === -1);
      break;
    case 'move': moveSong(row.dataset.song, set.id, row.dataset.entry); break;
    case 'mobile-add': moveSong(row.dataset.song); break;
    case 'mobile-picker': location.hash = mobileRouteFor('add', set.id); break;
    case 'mobile-pick-song':
      void change(placeSong(plan, { songId: row.dataset.song, targetSetId: set.id, newId: id() }))
        .then(saved => { if (saved) message('Song zum Set hinzugefügt.'); });
      break;
    case 'mobile-reorder':
      mobileReordering = !mobileReordering;
      render();
      app.querySelector('[data-action=mobile-reorder]')?.focus({ preventScroll: true });
      break;
    case 'mobile-up':
    case 'mobile-down': {
      const index = set.entries.findIndex(entry => entry.id === row.dataset.entry);
      const beforeId = set.entries[index + (control.dataset.action === 'mobile-up' ? -1 : 2)]?.id;
      void change(placeSong(plan, { sourceSetId: set.id, entryId: row.dataset.entry, targetSetId: set.id, beforeId }));
      break;
    }
  }
});

app.addEventListener('input', event => {
  if (event.target.type !== 'search') return;
  if (event.target.id === 'mobile-song-search') {
    mobileQuery = event.target.value;
    renderMobileSongs();
    return;
  }
  query = event.target.value;
  if (app.querySelector('.lead-library')) renderLeadRepertoire();
  else renderRepertoire();
});

function clearDrop() {
  app.querySelector('.drop-target')?.classList.remove('drop-target');
}

function stopSetScroll() {
  cancelAnimationFrame(setScrollFrame);
  setScrollFrame = undefined;
  setScrollSpeed = 0;
}

function scrollSetFrame() {
  if (!dragged?.setId || !setScrollSpeed) return stopSetScroll();
  window.scrollBy({ top: setScrollSpeed, behavior: 'instant' });
  setScrollFrame = requestAnimationFrame(scrollSetFrame);
}

document.addEventListener('dragover', event => {
  if (!dragged?.setId) return;
  const edge = 72;
  const distanceFromBottom = window.innerHeight - event.clientY;
  if (event.clientY < edge) setScrollSpeed = -Math.ceil((edge - event.clientY) / 4);
  else if (distanceFromBottom < edge) setScrollSpeed = Math.ceil((edge - distanceFromBottom) / 4);
  else return stopSetScroll();
  if (setScrollFrame === undefined) setScrollFrame = requestAnimationFrame(scrollSetFrame);
});
document.addEventListener('dragleave', event => {
  if (!event.relatedTarget && (event.clientX <= 0 || event.clientY <= 0
    || event.clientX >= window.innerWidth || event.clientY >= window.innerHeight)) stopSetScroll();
});
window.addEventListener('blur', stopSetScroll);

app.addEventListener('dragstart', event => {
  const handle = event.target.closest('[data-set-handle]');
  const row = event.target.closest('[data-song]');
  if ((handle || row) && !requireEditor()) {
    event.preventDefault();
    return;
  }
  if (handle) {
    dragged = { setId: handle.closest('[data-set]').dataset.set };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', dragged.setId);
    return;
  }
  if (!row) return;
  dragged = { songId: row.dataset.song, entryId: row.dataset.entry, sourceSetId: row.closest('[data-set]')?.dataset.set };
  event.dataTransfer.effectAllowed = dragged.entryId ? 'move' : 'copy';
  event.dataTransfer.setData('text/plain', dragged.songId);
});
app.addEventListener('dragover', event => {
  const target = event.target.closest(dragged?.setId ? '[data-set]' : '[data-drop]');
  if (!dragged || !target) return clearDrop();
  event.preventDefault();
  event.dataTransfer.dropEffect = dragged.entryId || dragged.setId ? 'move' : 'copy';
  clearDrop();
  target.classList.add('drop-target');
});
app.addEventListener('drop', event => {
  const target = event.target.closest(dragged?.setId ? '[data-set]' : '[data-drop]');
  if (!dragged || !target) return;
  event.preventDefault();
  const targetSetId = target.closest('[data-set]').dataset.set;
  if (dragged.setId) {
    const order = setsOnBoard().map(set => set.id);
    moveSetOnBoard(dragged.setId, targetSetId, order.indexOf(dragged.setId) < order.indexOf(targetSetId));
  } else {
    const next = placeSong(plan, { ...dragged, targetSetId, beforeId: target.dataset.entry, newId: id() });
    if (next !== plan) {
      collapsedSets.delete(targetSetId);
      change(next);
    }
  }
  dragged = undefined;
  stopSetScroll();
  clearDrop();
});
document.addEventListener('dragend', () => { dragged = undefined; stopSetScroll(); clearDrop(); });
app.addEventListener('change', event => {
  if (event.target.matches('input[data-gig-task]')) {
    void saveGigTask(event.target);
    return;
  }
  if (event.target.id === 'gig-filter') {
    gigFilter = event.target.value;
    renderGigBoard();
    app.querySelector('#gig-filter')?.focus({ preventScroll: true });
    return;
  }
  if (event.target.id !== 'collection') return;
  const collectionId = event.target.value;
  const view = plannerMode() === 'mobile' ? new URLSearchParams(location.hash.split('?')[1]).get('view') : null;
  location.hash = mobileRouteFor(view, undefined, collectionId);
});
window.addEventListener('hashchange', () => {
  const restoreCollectionFocus = document.activeElement?.id === 'collection';
  mobileQuery = '';
  mobileReordering = false;
  render();
  if (plannerMode() === 'mobile') window.scrollTo(0, 0);
  if (restoreCollectionFocus) app.querySelector('#collection')?.focus({ preventScroll: true });
  if (!sandboxMode && memberAdmin && isMembersSettingsRoute()) void refreshMembers();
});
narrowScreen.addEventListener('change', () => {
  if (!plannerModePreference) render();
});
render();
if (hosted) void startHostedPlan();
