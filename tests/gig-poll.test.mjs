import assert from 'node:assert/strict';
import test from 'node:test';
import { changePoll, createPoll, pollReminderText, pollShareText } from '../public/gig-poll.mjs';

const gig = { title: 'Stadtfest Gütersloh', date: '2027-06-21' };
const participants = { 'alice@example.test': 'Alice', 'bob@example.test': 'Bob', 'clara@example.test': 'Clara' };

test('one yes and two individually assigned substitutes cover the band', () => {
  let poll = createPoll(gig, participants);
  poll = { ...poll, ...changePoll(poll, 'alice@example.test', 'vote', 'yes') };
  poll = { ...poll, ...changePoll(poll, 'bob@example.test', 'vote', 'no') };
  assert.deepEqual(poll.pending, ['bob@example.test', 'clara@example.test']);
  poll = { ...poll, ...changePoll(poll, 'bob@example.test', 'replacement', 'Marie') };
  poll = { ...poll, ...changePoll(poll, 'clara@example.test', 'replacement', 'Peter') };
  assert.deepEqual(poll.pending, []);
  assert.equal(poll.replacements['bob@example.test'], 'Marie');
  assert.equal(poll.replacements['clara@example.test'], 'Peter');
});

test('removing a substitute reopens the slot and nonparticipants cannot vote', () => {
  const first = createPoll(gig, participants);
  const assigned = { ...first, ...changePoll(first, 'bob@example.test', 'replacement', 'Marie') };
  const reopened = changePoll(assigned, 'bob@example.test', 'replacement', ' ');
  assert.deepEqual(reopened.pending, first.pending);
  assert.equal(reopened.replacements['bob@example.test'], undefined);
  assert.equal(changePoll(first, 'unknown@example.test', 'vote', 'yes'), undefined);
  assert.equal(changePoll({ ...first, completedAt: 1 }, 'alice@example.test', 'vote', 'yes'), undefined);
});

test('the WhatsApp invitation includes the gig, date and direct link', () => {
  const link = 'https://to-zentrale.web.app/#umfrage?gig=test';
  assert.equal(pollShareText(gig, link), `Es gibt eine neue Umfrage für „Stadtfest Gütersloh“ am 21.06.2027. Hier abstimmen: ${link}`);
  assert.match(pollShareText({ ...gig, date: '' }, link), /Datum offen/);
});
test('the reminder names only participants without a vote or substitute', () => {
  const poll = {
    title: 'Weihnacht 2027', date: '2026-12-24',
    participants: { zoe: 'Zoë', ann: 'Anne', bob: 'Bob', clara: 'Clara', dan: 'Daniel' },
    votes: { bob: 'yes', clara: 'no' },
    replacements: { dan: 'Erik' },
  };
  const link = 'https://to-zentrale.web.app/#umfrage?gig=summer';
  assert.equal(pollReminderText(poll, link), `Anne, Zoë, bitte noch abstimmen!\nWeihnacht 2027 am 24.12.2026\n${link}`);
  assert.match(pollReminderText({ ...poll, date: '' }, link), /Weihnacht 2027 \(Datum offen\)/);
  assert.equal(pollReminderText({ ...poll, votes: { ...poll.votes, zoe: 'yes', ann: 'no' } }, link), '');
});
