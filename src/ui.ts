import { COLORS, Gender, Profile, createProfile, deleteProfile, loadProfiles } from './profiles';
import { drawGuard, makeCanvas } from './art';

export function renderMenu(root: HTMLElement, onPlay: (p: Profile) => void): void {
  let selected: string | null = localStorage.getItem('supermarket-survivor.last') ;
  let creating = false;
  let draft = { name: '', gender: 'male' as Gender, color: COLORS[0], hat: true };

  const preview = (canvas: HTMLCanvasElement, p: { gender: Gender; color: string; hat: boolean }) => {
    canvas.width = 16; canvas.height = 16;
    const g = canvas.getContext('2d')!; g.clearRect(0, 0, 16, 16); drawGuard(g, p, 0);
  };
  void makeCanvas;

  const render = () => {
    const profiles = loadProfiles();
    if (!profiles.find((p) => p.id === selected)) selected = profiles[0]?.id ?? null;
    const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
    root.innerHTML = `
      <h1>SUPERMARKET SURVIVOR</h1>
      <div class="sub">It's closing time. You're the night guard. Then the produce wakes up.<span class="badge">DEMO - PROFILES SAVED IN THIS BROWSER</span></div>
      <h2>CHOOSE A GUARD</h2>
      <div class="profiles">${profiles.map((p) => `
        <div class="card ${p.id === selected ? 'sel' : ''}" data-id="${p.id}">
          <button class="del" data-del="${p.id}" title="Delete">x</button>
          <canvas data-prev="${p.id}"></canvas>
          <div class="nm">${p.name.replace(/[<>&]/g, '')}</div>
          <div class="st">${p.runs ? `best ${fmt(p.bestSeconds)} / P${p.bestPesos}` : 'no runs yet'}</div>
        </div>`).join('')}
        <div class="card" id="newbtn" style="display:flex;align-items:center;justify-content:center;min-height:150px;font-size:18px">+ New guard</div>
      </div>
      <div class="row"><button class="btn" id="play" ${selected ? '' : 'disabled'}>START SHIFT</button></div>
      ${creating ? `
      <h2>NEW GUARD</h2>
      <div class="creator">
        <canvas id="cprev"></canvas>
        <div>
          <label>NAME</label><input type="text" id="cname" maxlength="14" value="${draft.name.replace(/"/g, '')}" placeholder="Guard name" />
          <label>GENDER</label>
          <span class="tog ${draft.gender === 'male' ? 'sel' : ''}" data-g="male">Male</span><span class="tog ${draft.gender === 'female' ? 'sel' : ''}" data-g="female">Female</span>
          <label>UNIFORM COLOR</label>
          ${COLORS.map((c) => `<span class="sw ${c === draft.color ? 'sel' : ''}" data-c="${c}" style="background:${c}"></span>`).join('')}
          <label>HAT</label>
          <span class="tog ${draft.hat ? 'sel' : ''}" data-h="1">Cap</span><span class="tog ${!draft.hat ? 'sel' : ''}" data-h="0">No hat</span>
          <div class="row"><button class="btn" id="csave">SAVE GUARD</button><button class="btn alt" id="ccancel">CANCEL</button></div>
        </div>
      </div>` : ''}
      <div class="help">
        <b>HOW TO PLAY</b><br>
        Move with WASD / arrow keys (or drag on touch). You shoot the nearest enemy automatically.<br>
        SPACE / SHIFT dashes (3s cooldown, brief invulnerability).<br>
        Grab pesos on the floor. Every 10, then 15, 20, 25... pesos you pick a buff: a new weapon or an upgrade. Buffs last the whole run.<br>
        Enemies get stronger and higher-tier the longer you survive.
      </div>`;
    profiles.forEach((p) => { const c = root.querySelector<HTMLCanvasElement>(`canvas[data-prev="${p.id}"]`); if (c) preview(c, p); });
    const cp = root.querySelector<HTMLCanvasElement>('#cprev'); if (cp) preview(cp, draft);

    root.querySelectorAll<HTMLElement>('.card[data-id]').forEach((el) => el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).dataset.del) return;
      selected = el.dataset.id!; render();
    }));
    root.querySelectorAll<HTMLElement>('[data-del]').forEach((el) => el.addEventListener('click', () => {
      if (confirm('Delete this guard?')) { deleteProfile(el.dataset.del!); render(); }
    }));
    root.querySelector('#newbtn')?.addEventListener('click', () => { creating = true; render(); });
    root.querySelector('#play')?.addEventListener('click', () => {
      const p = loadProfiles().find((x) => x.id === selected); if (!p) return;
      localStorage.setItem('supermarket-survivor.last', p.id); onPlay(p);
    });
    if (creating) {
      const nameEl = root.querySelector<HTMLInputElement>('#cname')!;
      nameEl.addEventListener('input', () => { draft.name = nameEl.value; });
      root.querySelectorAll<HTMLElement>('[data-g]').forEach((el) => el.addEventListener('click', () => { draft.gender = el.dataset.g as Gender; render(); }));
      root.querySelectorAll<HTMLElement>('[data-c]').forEach((el) => el.addEventListener('click', () => { draft.color = el.dataset.c!; render(); }));
      root.querySelectorAll<HTMLElement>('[data-h]').forEach((el) => el.addEventListener('click', () => { draft.hat = el.dataset.h === '1'; render(); }));
      root.querySelector('#ccancel')!.addEventListener('click', () => { creating = false; render(); });
      root.querySelector('#csave')!.addEventListener('click', () => {
        const name = draft.name.trim() || 'Guard';
        const p = createProfile({ name, gender: draft.gender, color: draft.color, hat: draft.hat });
        selected = p.id; creating = false; draft = { name: '', gender: 'male', color: COLORS[0], hat: true }; render();
      });
    }
  };
  render();
}
