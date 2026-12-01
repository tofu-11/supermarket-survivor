// Profile storage. Static seed values + browser localStorage for now.
// The MS SQL Server backend will replace this module later (same interface).
export type Gender = 'male' | 'female';
export interface Profile {
  id: string;
  name: string;
  gender: Gender;
  color: string; // uniform color
  hat: boolean;
  bestSeconds: number;
  bestPesos: number;
  runs: number;
}

export const COLORS = ['#2f5fb3', '#c0392b', '#2e8b57', '#8e44ad', '#d98e04', '#2b2f3a'];

const KEY = 'supermarket-survivor.profiles.v1';

const SEED: Profile[] = [
  { id: 'seed-1', name: 'Mang Rey', gender: 'male', color: '#2f5fb3', hat: true, bestSeconds: 0, bestPesos: 0, runs: 0 },
  { id: 'seed-2', name: 'Ate Joy', gender: 'female', color: '#8e44ad', hat: false, bestSeconds: 0, bestPesos: 0, runs: 0 },
];

export function loadProfiles(): Profile[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Profile[];
  } catch { /* ignore */ }
  saveProfiles(SEED);
  return SEED.map((p) => ({ ...p }));
}

export function saveProfiles(list: Profile[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

export function createProfile(p: Omit<Profile, 'id' | 'bestSeconds' | 'bestPesos' | 'runs'>): Profile {
  const list = loadProfiles();
  const prof: Profile = { ...p, id: 'p-' + Date.now().toString(36), bestSeconds: 0, bestPesos: 0, runs: 0 };
  list.push(prof);
  saveProfiles(list);
  return prof;
}

export function deleteProfile(id: string): void {
  saveProfiles(loadProfiles().filter((p) => p.id !== id));
}

export function recordRun(id: string, seconds: number, pesos: number): void {
  const list = loadProfiles();
  const p = list.find((x) => x.id === id);
  if (!p) return;
  p.runs += 1;
  p.bestSeconds = Math.max(p.bestSeconds, Math.floor(seconds));
  p.bestPesos = Math.max(p.bestPesos, pesos);
  saveProfiles(list);
}
