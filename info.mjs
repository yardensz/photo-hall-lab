// Information popovers (progressive disclosure) and math rendering. No physics here.
import { textSci } from './format.mjs';

const tx = (t, display = false) => `<span class="tex" data-tex="${t.replace(/"/g, '&quot;')}"${display ? ' data-display="true"' : ''}></span>`;

// Renders every .tex element below root with the locally hosted KaTeX (falls back to the TeX source).
export function renderMath(root = document) {
  for (const el of root.querySelectorAll('.tex[data-tex]')) {
    if (el.dataset.done === el.dataset.tex) continue;
    if (window.katex) window.katex.render(el.dataset.tex, el, { throwOnError: false, displayMode: el.dataset.display === 'true' });
    else el.textContent = el.dataset.tex;
    el.dataset.done = el.dataset.tex;
  }
}

const pct = (x) => (x * 100).toFixed(6);

export const INFO = {
  mode: {
    title: 'Simulation modes and assumptions',
    html: () => `<p><b>Research-informed simulation</b> locks the literature material values (Musiienko et al., 2024): ${tx('p_0=4.6\\times10^{14}\\,\\mathrm{cm^{-3}}')}, ${tx('\\mu_n=1568')} and ${tx('\\mu_p=328\\ \\mathrm{cm^2/(V\\,s)}')}, thickness 150&nbsp;µm. It is a simplified model, not an experimental replay.</p>
      <p><b>Assumed, illustrative:</b> ${tx('\\tau=0.15\\,\\mu\\mathrm{s}')}, ${tx('I=1\\,\\mathrm{mA}')}, ${tx('n_0=0')} (negligible dark electrons). The paper reports injection-dependent lifetimes; a constant ${tx('\\tau')} is an assumption. The experiment used a fixed 0.6&nbsp;T AC amplitude; here B is varied.</p>
      <p><b>Free simulation</b> unlocks hypothetical parameters within model bounds. Each mode keeps its own settings; Reset restores the active mode's defaults.</p>
      <p>Everything shown is <b>calculated</b>, not measured.</p>`,
  },
  schematic: {
    title: 'Reading the Hall plate',
    html: () => `<p>Top view of the plate. Conventional current flows in +x; for B = +z (out of the page) both carrier types are deflected toward −y. The voltmeter convention is fixed: ${tx('V_H=V(-y)-V(+y)')}.</p>
      <p><b>Contact badges</b> show the actual potential of each transverse contact: the higher one is marked + (warm), the lower − (cool); equal potential is marked =. The meter's own + and − terminals never change.</p>
      <p><b>Carriers</b> are an illustrative ensemble, not counts or trajectories. Each photon creates an electron–hole pair (amber ring) that later recombines, so n and p both rise by Δ and holes stay the majority. Drift speed ∝ mobility (electrons ≈ 4.78× faster than holes at the reference values; slowed for display; none at I = 0). Force arrows scale with ${tx('\\mu|B|')} and flip with B polarity.</p>`,
  },
  inject: {
    title: 'Relative optical injection',
    html: () => `<p>${tx('r=\\Delta/p_0')} is the excess carrier density relative to the dark hole density. The slider sets the resulting excess density, <b>not</b> optical power (no calibrated absorption model).</p>
      <p>Light adds equal electron and hole densities: ${tx('n=n_0+\\Delta')}, ${tx('p=p_0+\\Delta')}, with steady state ${tx('\\Delta=G\\tau')}.</p>`,
  },
  bfield: {
    title: 'Magnetic field',
    html: (c) => `<p>Weak-field teaching model: ${tx('\\mu_{\\max}B\\ll1')}. The page keeps ${tx('\\mu_{\\max}B\\le0.1')} (currently ${c.s.weakField.toFixed(3)}); this is a conservative range, not an exact error bound.</p>
      <p>B = 0 gives ${tx('V_H\\equiv0')} but leaves ${tx('R_H')} unchanged. Reversing B flips ${tx('V_H')}, not ${tx('R_H')}.</p>
      <p>The reference experiment used a fixed 0.6&nbsp;T AC amplitude; varying B here is part of the simplified model.</p>`,
  },
  vh: {
    title: 'Hall voltage',
    html: () => `<p>${tx('V_H=\\dfrac{R_H\\,I\\,B}{t}=V(-y)-V(+y)')}, positive for a hole-only sample at +I and +B.</p>
      <p>The sign of ${tx('V_H')} depends on B polarity; the sign of ${tx('R_H')} does not. Calculated model output, not a measurement.</p>`,
  },
  ratio: {
    title: 'Majority carrier and p/n',
    html: () => `<p>Photo-generation raises n and p by the same Δ, so ${tx('p-n=p_0-n_0')} stays constant and ${tx('p>n')} throughout: the sample never becomes n-type.</p>
      <p>The Hall sign still reverses because the numerator weights each carrier by mobility <em>squared</em>, so a small electron population with ${tx('\\mu_n>\\mu_p')} can outweigh the holes. Dark, ${tx('n_0=0')}: ${tx('p/n\\to\\infty')} (a model approximation).</p>`,
  },
  rh: {
    title: 'Hall coefficient',
    html: () => `<p>${tx('R_H=\\dfrac{p\\mu_p^{2}-n\\mu_n^{2}}{q\\,(p\\mu_p+n\\mu_n)^{2}}')} in cm³/C. It depends on the carrier densities and mobilities, not on B or I, so reversing B or setting B = 0 leaves it unchanged. ${tx('R_H=0')} marks the analytical reversal.</p>`,
  },
  sigma: {
    title: 'Conductivity',
    html: () => `<p>${tx('\\sigma=q\\,(n\\mu_n+p\\mu_p)')} in S/cm. It grows with generation because both populations grow; it stays positive and its sign has nothing to do with the Hall sign.</p>`,
  },
  gen: {
    title: 'Generation rate and reversal threshold',
    html: (c) => {
      const th = c.th;
      const tau = c.raw.tauUs;
      const tail = th.exists && th.inRange
        ? `<p>Here ${tx('r^{*}=' + pct(th.rStar) + '\\%')}, ${tx('\\Delta^{*}\\approx ' + textSci(th.deltaStar, 4).replace('×10^', '\\times10^{') + '}\\,\\mathrm{cm^{-3}}')}, and for the assumed ${tx('\\tau=' + tau.toFixed(2) + '\\,\\mu\\mathrm{s}')}: ${tx('G^{*}\\approx ' + textSci(th.deltaStar / (tau * 1e-6), 4).replace('×10^', '\\times10^{') + '}\\,\\mathrm{cm^{-3}s^{-1}}')}. This is a calculated value, not a measured threshold.</p>`
        : `<p>${th.exists ? 'The crossing lies beyond the displayed 20 % range.' : th.reason}</p>`;
      return `<p>${tx('G=\\Delta/\\tau')} is the effective, volume-averaged pair-generation rate. The upper axis of the main graph converts r to G for the assumed lifetime.</p>
        <p>Reversal when ${tx('p\\mu_p^{2}=n\\mu_n^{2}')}: ${tx('\\Delta^{*}=\\dfrac{p_0\\mu_p^{2}-n_0\\mu_n^{2}}{\\mu_n^{2}-\\mu_p^{2}}')}; for ${tx('n_0=0')}, ${tx('r^{*}=\\dfrac{\\mu_p^{2}}{\\mu_n^{2}-\\mu_p^{2}}')}. It needs ${tx('\\mu_n>\\mu_p')}.</p>${tail}`;
    },
  },
  gcarriers: {
    title: 'Carrier densities',
    html: () => `<p>Electron and hole densities versus injection. Both rise by Δ, so the curves are parallel and ${tx('p-n')} is constant. Holes remain the majority at every r.</p>`,
  },
  gsigma: {
    title: 'Conductivity graph',
    html: () => `<p>${tx('\\sigma=q(n\\mu_n+p\\mu_p)')} increases monotonically with generation: optical generation adds mobile carriers.</p>`,
  },
  gnum: {
    title: 'Hall numerator contributions',
    html: () => `<p>The Hall coefficient's numerator is ${tx('p\\mu_p^{2}-n\\mu_n^{2}')}. The bars show the signed hole term ${tx('+p\\mu_p^{2}')}, electron term ${tx('-n\\mu_n^{2}')} and their net, on one common scale. The net passes through zero at the reversal, where the two terms are equal in magnitude.</p>`,
  },
  values: {
    title: 'Secondary values',
    html: (c) => `<p>Hall coefficient, conductivity, densities and generation rate for the current settings. Weak-field parameter ${tx('\\mu_{\\max}B')} = ${c.s.weakField.toFixed(3)} (limit 0.1).</p>`,
  },
};

// ---- popover controller -------------------------------------------------------
export function initInfo(getCtx) {
  const pop = document.getElementById('popover');
  const title = pop.querySelector('.pop-title');
  const body = pop.querySelector('.pop-body');
  let current = null;
  let pinned = false;
  let timer = null;

  function place(btn) {
    pop.style.visibility = 'hidden';
    pop.hidden = false;
    const r = btn.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const m = 8;
    let left = Math.min(Math.max(r.left + r.width / 2 - w / 2, m), window.innerWidth - w - m);
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - m) top = r.top - h - 6;
    top = Math.min(Math.max(top, m), Math.max(m, window.innerHeight - h - m));
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    pop.style.visibility = '';
  }
  function open(btn, pin) {
    const info = INFO[btn.dataset.info];
    if (!info) return;
    if (current && current !== btn) current.setAttribute('aria-expanded', 'false');
    current = btn;
    pinned = pin || (pinned && current === btn);
    title.textContent = info.title;
    body.innerHTML = info.html(getCtx());
    renderMath(body);
    pop.setAttribute('aria-label', info.title);
    btn.setAttribute('aria-expanded', 'true');
    place(btn);
  }
  function close(returnFocus = false) {
    clearTimeout(timer);
    if (current) {
      current.setAttribute('aria-expanded', 'false');
      if (returnFocus) current.focus();
    }
    pop.hidden = true;
    current = null;
    pinned = false;
  }
  for (const btn of document.querySelectorAll('button.info')) {
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'popover');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (current === btn && pinned) close();
      else { pinned = true; open(btn, true); }
    });
    btn.addEventListener('mouseenter', () => { clearTimeout(timer); if (!pinned) open(btn, false); });
    btn.addEventListener('mouseleave', () => { timer = setTimeout(() => { if (!pinned) close(); }, 220); });
  }
  pop.addEventListener('mouseenter', () => clearTimeout(timer));
  pop.addEventListener('mouseleave', () => { timer = setTimeout(() => { if (!pinned) close(); }, 220); });
  document.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); close(true); } }, true);
  window.addEventListener('resize', () => { if (current) place(current); });
  return { refresh: () => { if (current && !pop.hidden) { body.innerHTML = INFO[current.dataset.info].html(getCtx()); renderMath(body); place(current); } }, close };
}
