import { gigStatuses, manualGigTasks, planningFields, prepareGig } from './gigs.mjs';
import { defaultGigTaxRates, euroCents, validGigTaxRate } from './gig-finances.mjs';
import { gigContractFields, isContractLink, splitContractLinks, validContractFileNames } from './gig-contracts.mjs';

const format = 'to-central-gigs';
const eventTypes = new Set(['status', 'gig', 'note', 'dictated', 'details', 'task']);
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(value);
const validText = (value, max) => typeof value === 'string' && value.length <= max;

function readHistory(entry) {
  if (!eventTypes.has(entry?.type) || !validText(entry.authorName, 120)
    || !validText(entry.author ?? '', 128) || !Number.isFinite(entry.createdAt)
    || entry.createdAt < -62135596800000 || entry.createdAt >= 253402300800000) throw new Error('Invalid history entry.');
  const { type, authorName, createdAt, author = '' } = entry;
  const result = { type, author, authorName, createdAt };
  if (type === 'status' || type === 'gig') {
    if (!Object.hasOwn(gigStatuses, entry.status) || (entry.previousStatus !== '' && !Object.hasOwn(gigStatuses, entry.previousStatus))
      || !Number.isSafeInteger(entry.revision) || entry.revision < 1) throw new Error('Invalid history status.');
    Object.assign(result, { status: entry.status, previousStatus: entry.previousStatus, revision: entry.revision });
  }
  if (entry.text !== undefined) {
    if (!validText(entry.text, 6000)) throw new Error('Invalid history text.');
    result.text = entry.text;
  } else if (type !== 'status') throw new Error('Missing history text.');
  return result;
}

export function readGigBackup(value) {
  if (value?.format !== format || value.version !== 1 || !Array.isArray(value.gigs)) throw new Error('Unsupported gig backup.');
  const ids = new Set();
  return value.gigs.map(record => {
    const source = record?.gig;
    if (!validId(source?.id) || ids.has(source.id) || !Object.hasOwn(gigStatuses, source.status)
      || !record.details || typeof record.details !== 'object' || Array.isArray(record.details) || !Array.isArray(record.history)) {
      throw new Error('Invalid gig backup entry.');
    }
    ids.add(source.id);
    const { id, title, notes, date, endDate = '', location, status, venueAddress = '', playTimes } = source;
    if (![title, notes, date, endDate, location, venueAddress].every(field => typeof field === 'string')) throw new Error('Invalid gig fields.');
    const validated = prepareGig({ title, notes, date, endDate, location, status, venueAddress, playTimes }, { revision: 0 });
    if (validated.error) throw new Error('Invalid gig fields.');
    const details = Object.fromEntries(Object.keys(planningFields).map(field => {
      const fieldValue = record.details[field] ?? '';
      if (!validText(fieldValue, 400)) throw new Error('Invalid planning details.');
      return [field, fieldValue];
    }));
    const { technologyNet, systemInPlace } = record.details;
    for (const field of Object.keys(gigContractFields)) {
      const value = record.details[field];
      if (value === undefined) continue;
      if (!validText(value, 4000) || splitContractLinks(value).some(link => !isContractLink(link))) {
        throw new Error('Invalid contract link.');
      }
      details[field] = value;
    }
    if (record.details.contractFileNames !== undefined) {
      if (!validContractFileNames(record.details.contractFileNames, details)) throw new Error('Invalid contract file names.');
      details.contractFileNames = record.details.contractFileNames;
    }
    if (technologyNet !== undefined) {
      if (!validText(technologyNet, 400) || (technologyNet && euroCents(technologyNet) === undefined)) {
        throw new Error('Invalid technology cost.');
      }
      details.technologyNet = technologyNet;
    }
    if (systemInPlace !== undefined) {
      if (typeof systemInPlace !== 'boolean') throw new Error('Invalid sound system status.');
      details.systemInPlace = systemInPlace;
    }
    for (const field of Object.keys(defaultGigTaxRates)) {
      if (record.details[field] === undefined) continue;
      if (!validGigTaxRate(record.details[field])) throw new Error('Invalid tax rate.');
      details[field] = record.details[field];
    }
    if (record.details.completedTasks !== undefined) {
      const tasks = record.details.completedTasks;
      if (!Array.isArray(tasks) || new Set(tasks).size !== tasks.length || !tasks.every(task => manualGigTasks.includes(task))) {
        throw new Error('Invalid checklist.');
      }
      details.completedTasks = tasks;
    }
    const { revision, ...gig } = validated.gig;
    if (source.pollAcceptedDate !== undefined) {
      const marker = source.pollAcceptedDate;
      if (typeof marker !== 'string' || (marker && !/^\d{4}-\d{2}-\d{2}$/.test(marker))) throw new Error('Invalid poll date.');
      gig.pollAcceptedDate = marker;
    }
    if (source.pollAcceptedEndDate !== undefined) {
      const marker = source.pollAcceptedEndDate;
      if (typeof marker !== 'string' || (marker && !/^\d{4}-\d{2}-\d{2}$/.test(marker))) throw new Error('Invalid poll end date.');
      gig.pollAcceptedEndDate = marker;
    }
    return { gig: { id, ...gig }, details, history: record.history.map(readHistory) };
  });
}

export function createGigBackup(gigs) {
  return { format, version: 1, gigs: readGigBackup({ format, version: 1, gigs }) };
}
