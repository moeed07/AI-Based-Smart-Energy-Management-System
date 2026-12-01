// =====================================================================
// team.js — holographic ID cards for the two-person team.
// Portraits: frontend/assets/team/moeed.webp and rafay.webp (made by
// tools/prepare_hero_layers.py from references/moeed.jpg, rafay.jpg).
// Until they exist a drawn holo portrait stands in.
// =====================================================================
export const TEAM = [
  { name: "Abdul Moeed", code: "AM", id: "EM-01", role: "Developer", photo: "assets/team/moeed.webp", beard: "full" },
  { name: "Abdul Rafay", code: "AR", id: "EM-02", role: "Developer", photo: "assets/team/rafay.webp", beard: "italian" },
];

// a stylised holographic bust (head + shoulders) used until the portrait exists
const holoBust = (beard, i) => `
  <svg viewBox="0 0 200 240" aria-hidden="true">
    <defs>
      <linearGradient id="hb${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c4b5fd"/><stop offset="1" stop-color="#22d3ee" stop-opacity=".2"/></linearGradient>
      <pattern id="hp${i}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="url(#hb${i})"/></pattern>
    </defs>
    <path d="M30 240 Q34 170 100 160 Q166 170 170 240Z" fill="url(#hp${i})" opacity=".55"/>
    <ellipse cx="100" cy="96" rx="44" ry="54" fill="url(#hp${i})" opacity=".75"/>
    <path d="M56 84 Q60 40 100 38 Q142 40 144 84 Q130 62 100 62 Q72 62 56 84Z" fill="#a78bfa" opacity=".8"/>
    ${beard === "full"
      ? '<path d="M60 104 Q64 150 100 154 Q136 150 140 104 Q128 128 100 130 Q72 128 60 104Z" fill="#7c3aed" opacity=".85"/>'
      : '<path d="M84 124 Q100 156 116 124 Q110 134 100 134 Q90 134 84 124Z" fill="#7c3aed" opacity=".9"/><path d="M82 116 Q100 108 118 116 Q100 120 82 116Z" fill="#7c3aed"/>'}
    <circle cx="100" cy="96" r="70" fill="none" stroke="#22d3ee" stroke-opacity=".35" stroke-dasharray="3 6"/>
  </svg>`;

export function renderTeam(el) {
  el.innerHTML = TEAM.map((m, i) => `
    <article class="member" data-tilt>
      <span class="member__border" aria-hidden="true"></span>
      <div class="member__inner">
        <div class="idc__photo">
          <div class="idc__fallback">${holoBust(m.beard, i)}</div>
          <img src="${m.photo}" alt="Portrait of ${m.name}" loading="lazy" onload="this.previousElementSibling?.remove()" onerror="this.remove()" />
          <span class="idc__scan" aria-hidden="true"></span>
          <span class="idc__corner idc__corner--tl" aria-hidden="true"></span><span class="idc__corner idc__corner--br" aria-hidden="true"></span>
        </div>
        <div class="idc__body">
          <div class="idc__top"><span>${m.id} · 0${i + 1}/0${TEAM.length}</span><span class="idc__badge">ACCESS GRANTED</span></div>
          <h3 class="member__name">${m.name}</h3>
          <p class="member__role">${m.role}</p>
          <dl class="idc__meta">
            <div><dt>Project</dt><dd>EnergyMind</dd></div>
            <div><dt>Course</dt><dd>DSA</dd></div>
            <div><dt>Engine</dt><dd>C++ · 6 DS</dd></div>
            <div><dt>Interface</dt><dd>Web · 3D</dd></div>
          </dl>
          <div class="idc__bar" aria-hidden="true"></div>
        </div>
      </div>
    </article>`).join("");
}
