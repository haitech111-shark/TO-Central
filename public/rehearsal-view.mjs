import { monthRange, rehearsalDateResult, rehearsalDays, rehearsalShareText } from './rehearsal-polls.mjs';
import { gigDateRangeLabel, pollDateLabel } from './gig-poll.mjs';
import { googleCalendar } from './google-calendar.mjs';
import { scheduleRehearsal } from './rehearsal-calendar.mjs';

const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const monthFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const voteDateFormat = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC',
});

export function createRehearsalView({ cloud, account, organizer, sandbox, html }) {
  const email = account.email?.toLowerCase();
  let polls;
  let gigPolls;
  let gigPollError = false;
  let status = '';
  let target;
  let route;
  let draft;
  let selectedVote;
  let expectedVote;
  let previewDate = '';
  let shareComment = '';
  let calendarToken;
  const scheduled = new Set();
  let busy = false;
  let failure = false;
  const stop = cloud.watchRehearsalPolls(organizer, records => {
    polls = records.sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
    if (target) draw();
  }, () => {
    failure = true;
    if (target) draw();
  });
  const stopGigs = organizer ? cloud.watchGigPollList(records => {
    gigPolls = records.sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
    if (target && !route) draw();
  }, () => {
    gigPollError = true;
    if (target && !route) draw();
  }) : undefined;

  function draw() {
    if (route === 'neu' && organizer) drawEditor();
    else if (route) drawPoll(polls?.find(poll => poll.id === route));
    else drawList();
  }

  function page(title, body) {
    target.innerHTML = `<section class="gig-workspace rehearsal-page">
      ${route ? '<a href="#umfragen">‹ Umfragen</a>' : ''}
      <header><div><h1>${html(title)}</h1></div></header>
      <p role="status">${html(status)}</p>${body}</section>`;
  }

  function drawList() {
    page('Umfragen', `${organizer ? '<a class="mobile-finish" href="#umfragen?probe=neu">Probenumfrage erstellen</a>' : ''}
      <section class="gig-detail-panel"><h2>Probenumfragen</h2>
      ${failure ? '<p>Die Umfragen konnten nicht geladen werden.</p>' : !polls ? '<p>Umfragen werden geladen …</p>'
        : polls.length ? `<ul class="poll-participants">${polls.map(poll => `<li><div><a href="#umfragen?probe=${encodeURIComponent(poll.id)}">
          ${html(poll.title)}</a><p>${html(pollDateLabel(poll.start))}–${html(pollDateLabel(poll.end))}</p></div>
          <span>${Object.keys(poll.votes).length} von ${poll.voters.length} Antworten</span></li>`).join('')}</ul>`
        : '<p>Es gibt noch keine Probenumfragen für dieses Konto.</p>'}
      </section>${organizer ? `<section class="gig-detail-panel"><h2>Gig-Umfragen</h2>
        ${gigPollError ? '<p>Gig-Umfragen konnten nicht geladen werden.</p>' : !gigPolls ? '<p>Gig-Umfragen werden geladen …</p>'
          : gigPolls.length ? `<ul class="poll-participants">${gigPolls.map(poll => `<li><div>
            <a href="#umfrage?gig=${encodeURIComponent(poll.id)}">${html(poll.title)}</a>
            <p>${html(gigDateRangeLabel(poll))}</p></div></li>`).join('')}</ul>` : '<p>Es gibt noch keine Gig-Umfragen.</p>'}
        </section>` : ''}`);
  }

  function refreshDays() {
    const range = draft.mode === 'month' ? monthRange(draft.month) : draft;
    draft.days = range ? rehearsalDays(range.start, range.end) : [];
    draft.selected = new Set(draft.days.filter(day => day.defaultSelected).map(day => day.date));
  }

  function calendar() {
    const months = new Map();
    for (const day of draft.days) {
      const month = day.date.slice(0, 7);
      if (!months.has(month)) months.set(month, []);
      months.get(month).push(day);
    }
    return [...months].map(([month, days]) => `<fieldset class="rehearsal-month">
      <legend>${html(monthFormat.format(new Date(month + '-01T00:00:00Z')))}</legend>
      <div class="rehearsal-calendar">${weekdays.map(day => `<span aria-hidden="true">${day}</span>`).join('')}
      ${Array.from({ length: days[0].weekday }, () => '<span aria-hidden="true"></span>').join('')}
      ${days.map(({ date }) => `<label class="rehearsal-day"><span>${Number(date.slice(-2))}</span>
        <input type="checkbox" name="day" value="${date}" aria-label="${pollDateLabel(date)}"${draft.selected.has(date) ? ' checked' : ''}>
        </label>`).join('')}</div></fieldset>`).join('');
  }

  function drawEditor() {
    page('Probenumfrage erstellen', `<form class="gig-detail-panel">
      <label>Name der Probenumfrage<input name="title" maxlength="120" required value="${html(draft.title)}"></label>
      <label>Zeitraum auswählen<select name="mode">
        <option value="month"${draft.mode === 'month' ? ' selected' : ''}>Ganzer Monat</option>
        <option value="range"${draft.mode === 'range' ? ' selected' : ''}>Eigener Zeitraum</option>
      </select></label>
      ${draft.mode === 'month' ? `<label>Monat<input name="month" type="month" placeholder="JJJJ-MM" required value="${html(draft.month)}"></label>`
        : `<label>Von<input name="start" type="date" required value="${html(draft.start)}"></label>
          <label>Bis<input name="end" type="date" required value="${html(draft.end)}"></label>`}
      <p>Wähle die Tage aus, die ihr abfragen wollt. Montag bis Freitag sind vorausgewählt.</p>
      ${calendar() || '<p>Wähle einen gültigen Zeitraum von höchstens 366 Tagen.</p>'}
      <button class="primary" type="submit"${busy || !draft.days.length ? ' disabled' : ''}>Umfrage starten</button></form>`);
    const form = target.querySelector('form');
    form.elements.title.oninput = () => { draft.title = form.elements.title.value; };
    form.onchange = event => {
      const control = event.target;
      if (control.name === 'day') {
        if (control.checked) draft.selected.add(control.value);
        else draft.selected.delete(control.value);
      } else if (['mode', 'month', 'start', 'end'].includes(control.name)) {
        draft[control.name] = control.value;
        refreshDays();
        draw();
        target.querySelector(`[name="${control.name}"]`)?.focus({ preventScroll: true });
      }
    };
    form.onsubmit = event => {
      event.preventDefault();
      const range = draft.mode === 'month' ? monthRange(draft.month) : draft;
      if (!draft.selected.size) { status = 'Wähle mindestens einen Tag aus.'; draw(); return; }
      void perform(async () => {
        if (!await cloud.createRehearsalPoll({ ...range, title: draft.title, selected: draft.selected })) {
          throw new Error('Prüfe die Angaben und ob Umfrageteilnehmende konfiguriert sind.');
        }
        location.hash = '#umfragen';
        return 'Die Probenumfrage wurde gestartet.';
      }, 'Die Probenumfrage konnte nicht gestartet werden.');
    };
  }

  function drawPoll(poll) {
    if (!poll) {
      page('Probenumfrage', `<p>${polls || failure ? 'Diese Umfrage ist nicht verfügbar.' : 'Umfrage wird geladen …'}</p>`);
      return;
    }
    const canVote = poll.voters.includes(email);
    if (canVote && !selectedVote) {
      expectedVote = poll.votes[email];
      selectedVote = new Set(expectedVote);
    }
    const showPreview = sandbox && organizer;
    page(poll.title, `${organizer ? `<section class="gig-detail-panel">
      <div class="actions">
        <button type="button" data-rename-poll${busy ? ' disabled' : ''}>Umbenennen</button>
        <button type="button" class="danger" data-delete-poll${busy ? ' disabled' : ''}>Probenumfrage löschen</button>
      </div>
      <label>Kommentar zur WhatsApp-Nachricht (optional)
        <textarea name="shareComment" rows="2" maxlength="1000">${html(shareComment)}</textarea></label>
      <div class="actions" data-rehearsal-share></div></section>` : ''}
      <form class="gig-detail-panel">
      <p>${canVote ? 'Setze ein Häkchen bei den Tagen, an denen du Zeit hast.' : 'Verfügbarkeit der Teilnehmenden'}</p>
      ${showPreview ? `<label>Zusagen simulieren
        <select name="previewDate">
          <option value="">Ohne Simulation</option>
          ${poll.dates.map(date => `<option value="${html(date)}"${previewDate === date ? ' selected' : ''}>${html(voteDate(date))}</option>`).join('')}
        </select>
        <small>Für den gewählten Tag zeigt die Vorschau Zusagen der übrigen Teilnehmenden. Die Vorschau wird nicht gespeichert.</small>
      </label>` : ''}
      <ul class="rehearsal-results">${poll.dates.map(date => {
        const simulated = showPreview && date === previewDate;
        const votes = simulated ? { ...poll.votes } : poll.votes;
        if (simulated) {
          for (const voter of poll.voters) {
            if (voter !== email) votes[voter] = [date];
          }
        }
        const { names, unanimous } = rehearsalDateResult({ ...poll, votes }, date);
        const dateLabel = html(voteDate(date));
        return `<li><div>${canVote ? `<label class="checkbox"><input type="checkbox" name="date" value="${html(date)}"
          ${selectedVote.has(date) ? 'checked' : ''}${busy ? ' disabled' : ''}> ${dateLabel}</label>`
          : `<strong>${dateLabel}</strong>`}
          ${unanimous ? '<span class="rehearsal-unanimous" title="Alle haben Zeit" aria-label="Alle haben Zeit">✓</span>' : ''}</div>
          <p>${names.length ? html(names.join(', ')) : 'Noch keine Zusagen'}${simulated ? ' <small>(Vorschau)</small>' : ''}</p>
          ${organizer && unanimous ? rehearsalCalendarAction(poll, date) : ''}</li>`;
      }).join('')}</ul>
      ${canVote ? `<button class="primary" type="submit"${busy ? ' disabled' : ''}>Antwort speichern</button>` : ''}</form>`);
    if (organizer) {
      bindSharing(poll);
      target.querySelector('[data-rename-poll]').onclick = () => {
        const title = window.prompt('Name der Probenumfrage', poll.title)?.trim();
        if (!title || title === poll.title) return;
        if (title.length > 120) {
          status = 'Der Name darf höchstens 120 Zeichen lang sein.';
          draw();
          return;
        }
        void perform(async () => {
          if (!await cloud.renameRehearsalPoll(poll.id, title, poll.title)) {
            throw new Error('Die Umfrage wurde inzwischen geändert. Prüfe den aktuellen Namen und versuche es erneut.');
          }
          return 'Der Name wurde gespeichert.';
        }, 'Der Name konnte nicht gespeichert werden.');
      };
      target.querySelector('[data-delete-poll]').onclick = () => {
        if (!window.confirm(`„${poll.title}“ samt allen Antworten endgültig löschen?`)) return;
        void perform(async () => {
          await cloud.deleteRehearsalPoll(poll.id);
          location.hash = '#umfragen';
          return 'Die Probenumfrage wurde gelöscht.';
        }, 'Die Probenumfrage konnte nicht gelöscht werden.');
      };
      for (const action of target.querySelectorAll('[data-schedule-rehearsal]')) {
        action.onclick = () => scheduleDate(poll, action.dataset.scheduleRehearsal);
      }
    }
    const form = target.querySelector('form');
    form.onchange = event => {
      const control = event.target;
      if (control.name === 'previewDate') {
        previewDate = control.value;
        draw();
        target.querySelector('[name="previewDate"]')?.focus({ preventScroll: true });
        return;
      }
      if (control.name !== 'date') return;
      if (control.checked) selectedVote.add(control.value);
      else selectedVote.delete(control.value);
    };
    form.onsubmit = event => {
      event.preventDefault();
      if (!canVote) return;
      void perform(async () => {
        const answer = poll.dates.filter(date => selectedVote.has(date));
        if (!await cloud.saveRehearsalVote(poll.id, answer, expectedVote)) {
          selectedVote = undefined;
          throw new Error('Die Antwort wurde inzwischen geändert. Prüfe deine Auswahl erneut.');
        }
        expectedVote = answer;
        return 'Deine Antwort wurde gespeichert.';
      }, 'Die Antwort konnte nicht gespeichert werden.');
    };
  }

  function rehearsalCalendarAction(poll, date) {
    if (scheduled.has(poll.id + '/' + date)) {
      return `<p class="poll-success">${sandbox ? 'Übernahme simuliert' : 'Im Kalender „Törn On! Gigs + Proben“'}</p>`;
    }
    return `<button type="button" class="rehearsal-calendar-action" data-schedule-rehearsal="${html(date)}"
      aria-label="${sandbox ? 'Kalenderübernahme simulieren' : 'In Kalender übernehmen'}: ${html(voteDate(date))}"
      ${busy ? 'disabled' : ''}>${sandbox ? 'Kalenderübernahme simulieren' : 'In Kalender übernehmen'}</button>`;
  }

  function scheduleDate(poll, date) {
    const key = poll.id + '/' + date;
    void perform(async () => {
      if (sandbox) {
        scheduled.add(key);
        return `„Probe TO“ am ${voteDate(date)} würde als Ganztagstermin in „Törn On! Gigs + Proben“ eingetragen.`;
      }
      if (!calendarToken) {
        try { calendarToken = await cloud.authorizeCalendar(); }
        catch { throw new Error('Google-Kalender konnte nicht verbunden werden. Prüfe die Freigabe und versuche es erneut.'); }
      }
      const [current, config] = await Promise.all([cloud.readRehearsalPoll(poll.id), cloud.readCalendarConfig()]);
      if (!config?.confirmed) throw new Error('Richte zuerst in der Gigplanung den Kalender „Törn On! Gigs + Proben“ ein.');
      if (!current?.dates.includes(date) || !rehearsalDateResult(current, date).unanimous) {
        throw new Error('Für diesen Tag haben inzwischen nicht mehr alle zugesagt.');
      }
      try {
        const calendar = googleCalendar(calendarToken, () => {
          if (!target || route !== poll.id || !location.hash.startsWith('#umfragen')) throw new Error('Calendar request interrupted.');
        });
        const result = await scheduleRehearsal(calendar, config.confirmed, current, date);
        scheduled.add(key);
        return result === 'existing' ? 'Die Probe steht bereits im Kalender.' : 'Die Probe wurde in „Törn On! Gigs + Proben“ eingetragen.';
      } catch (error) {
        if (['unauthorized', 'forbidden'].includes(error.cause)) {
          calendarToken = undefined;
          throw new Error('Du brauchst Schreibzugriff auf „Törn On! Gigs + Proben“. Prüfe die Kalenderfreigabe und versuche es erneut.');
        }
        throw new Error('Die Probe konnte nicht in den Kalender übernommen werden. Bitte versuche es erneut.');
      }
    }, 'Die Probe konnte nicht in den Kalender übernommen werden.');
  }

  function bindSharing(poll) {
    const url = new URL(`#umfragen?probe=${encodeURIComponent(poll.id)}`, location.href).href;
    const comment = target.querySelector('[name="shareComment"]');
    const sharing = target.querySelector('[data-rehearsal-share]');
    function renderShare() {
      const actions = [
        ['In WhatsApp teilen', 'WhatsApp-Vorschau', rehearsalShareText(poll, url, shareComment)],
        ['Erinnerung per WhatsApp teilen', 'Erinnerungsvorschau', rehearsalShareText(poll, url, shareComment, true)],
      ];
      const expanded = new Set([...sharing.querySelectorAll('details[open]')].map(item => item.dataset.preview));
      sharing.innerHTML = actions.filter(([, , text]) => text).map(([label, preview, text]) => sandbox
        ? `<details class="sandbox-share-preview" data-preview="${html(preview)}"${expanded.has(preview) ? ' open' : ''}>
            <summary>${html(preview)}</summary><p>${html(text)}</p></details>`
        : `<a class="mobile-finish" href="https://wa.me/?text=${html(encodeURIComponent(text))}"
            target="_blank" rel="noopener noreferrer">${html(label)}</a>`).join('');
    }
    comment.oninput = () => {
      shareComment = comment.value;
      renderShare();
    };
    renderShare();
  }

  async function perform(work, message) {
    if (busy) return;
    const activeRoute = route;
    busy = true;
    status = '';
    draw();
    try { status = await work(); }
    catch (error) { status = error.code ? message : error.message || message; }
    finally {
      busy = false;
      if (target && route === activeRoute && location.hash.startsWith('#umfragen')) draw();
    }
  }

  return {
    account, organizer, close() { target = undefined; stop(); stopGigs?.(); },
    render(container, nextRoute) {
      target = container;
      if (nextRoute !== route) {
        route = nextRoute;
        selectedVote = undefined;
        previewDate = '';
        shareComment = '';
        if (route === 'neu') {
          const today = new Date();
          const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
          draft = { mode: 'month', month, title: 'Probenumfrage', ...monthRange(month) };
          refreshDays();
        }
      }
      draw();
    },
  };
}

function voteDate(date) {
  return voteDateFormat.format(new Date(date + 'T00:00:00Z'));
}
