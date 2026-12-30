import { readPlan } from './planner.mjs';
import { validContractFolders } from './gig-contracts.mjs';
import { validBookingSplit, validFinanceBalance } from './finances.mjs';

const format = 'to-central-production';
export const backupTimestampFields = ['createdAt', 'completedAt', 'pollCreatedAt'];
const validPath = /^(plans\/band|gigSettings\/(calendars|pollParticipants|contractFolders)|finance\/(categories|balance|\d{4}-(0[1-9]|1[0-2]))|(gigs|gigPlanning|gigPolls|rehearsalPolls)\/[^/]+|gigPlanning\/[^/]+\/history\/[^/]+|gigPolls\/[^/]+\/reasons\/[^/]+)$/;

export function readProductionBackup(value) {
  if (value?.format !== format || value.version !== 1 || !Array.isArray(value.documents)) {
    throw new Error('Unsupported production backup.');
  }
  const documents = new Map();
  for (const { path, data } of value.documents) {
    if (typeof path !== 'string' || !validPath.test(path) || path.split('/').some(part => part === '.' || part === '..')
      || documents.has(path) || !data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Invalid production backup document.');
    }
    if (path === 'plans/band') readPlan(JSON.parse(data.plan));
    if (path === 'gigSettings/contractFolders' && !validContractFolders(data)) throw new Error('Invalid contract folders.');
    if (path.startsWith('finance/') && (!data.entries || typeof data.entries !== 'object'
      || Array.isArray(data.entries) || Object.keys(data).length !== 1)) throw new Error('Invalid finance document.');
    if (path === 'finance/balance' && !validFinanceBalance(data.entries)) throw new Error('Invalid finance balance.');
    if (/^finance\/\d/.test(path) && Object.values(data.entries).some(row =>
      (row?.parts !== undefined && !validBookingSplit(row.cents, row.parts))
      || (row?.comment !== undefined && (typeof row.comment !== 'string' || row.comment.length > 1000)))) {
      throw new Error('Invalid finance booking details.');
    }
    if (path.startsWith('gigs/') && ('historyVersion' in data || 'calendarSync' in data)) throw new Error('Invalid gig runtime state.');
    for (const field of backupTimestampFields) {
      if (data[field] != null && (!Number.isFinite(data[field])
        || data[field] < -62135596800000 || data[field] >= 253402300800000)) throw new Error('Invalid backup timestamp.');
    }
    documents.set(path, data);
  }
  for (const path of documents.keys()) {
    const [area, id, child] = path.split('/');
    if (['gigPlanning', 'gigPolls'].includes(area) && (!documents.has('gigs/' + id)
      || (child === 'reasons' && !documents.has('gigPolls/' + id)))) throw new Error('Missing backup parent.');
  }
  return documents;
}

export function createProductionBackup(documents) {
  return { format, version: 1, documents: [...documents].map(([path, data]) => ({ path, data })) };
}
