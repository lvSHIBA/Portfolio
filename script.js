const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.classList.add("js");

// 1. Nom : la largeur et le poids des lettres suivent le curseur
(() => {
  const nom = document.getElementById("nom");
  if (!nom) return;
  nom.querySelectorAll("span").forEach(span => {
    const texte = span.textContent.trim();
    span.textContent = "";
    [...texte].forEach(c => {
      const i = document.createElement("i");
      i.textContent = c;
      span.appendChild(i);
    });
  });
  const lettres = [...nom.querySelectorAll("i")];
  const RAYON = 300;
  if (reduce) return;
  addEventListener("pointermove", e => {
    lettres.forEach(l => {
      const r = l.getBoundingClientRect();
      const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      const k = Math.max(0, 1 - d / RAYON);
      l.style.fontVariationSettings = `"wdth" ${60 + k * 70}, "wght" ${600 + k * 300}`;
    });
  });
})();

// 2. Le nom du header apparaît lettre par lettre quand celui de l'accueil a quitté l'écran
(() => {
  const nom = document.getElementById("nom");
  const logo = document.querySelector(".logo");
  const entete = document.querySelector(".entete");
  if (!nom || !logo || !entete) return;

  const texte = logo.textContent.trim();
  logo.textContent = "";
  const lettres = document.createElement("span");
  lettres.setAttribute("aria-hidden", "true");
  [...texte].forEach((c, n) => {
    const i = document.createElement("i");
    i.textContent = c === " " ? "\u00a0" : c;
    i.style.setProperty("--n", n);
    lettres.appendChild(i);
  });
  logo.appendChild(lettres);

  let obs;
  function observer() {
    if (obs) obs.disconnect();
    // le nom de l'accueil est considéré comme parti quand il passe sous le header
    obs = new IntersectionObserver(([e]) => {
      entete.classList.toggle("nom-visible", !e.isIntersecting);
    }, { rootMargin: `-${entete.offsetHeight}px 0px 0px 0px` });
    obs.observe(nom);
  }
  observer();

  // Décalage qui place le menu au centre du header tant que le nom est caché
  const nav = entete.querySelector("nav");
  const ligne = entete.querySelector(".entete-ligne");
  function centrer() {
    if (!nav || !ligne) return;
    const st = getComputedStyle(ligne);
    const largeur = ligne.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
    entete.style.setProperty("--decalage", Math.max(0, (largeur - nav.offsetWidth) / 2) + "px");
  }
  centrer();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(centrer);
  addEventListener("resize", () => { observer(); centrer(); });
})();

// 3. Fond ASCII : les caractères s'épaississent autour du curseur
(() => {
  const zone = document.getElementById("accueil");
  const cv = document.getElementById("fond");
  if (!zone || !cv) { console.error("#accueil ou #fond introuvable"); return; }

  const ctx = cv.getContext("2d");
  const RAMPE = " .,:;-=+*#%@";   // du plus léger au plus dense
  const TAILLE = 15;               // taille des caractères, en pixels CSS
  const RAYON = 150;               // zone d'influence du curseur, en pixels CSS
  const NIVEAUX = 10;              // nombre de transparences utilisées
  const HORS = -99999;
  const VITESSE_MOTIF = 0.45;       // vitesse de la dérive du motif de base (0 = fixe)
  const FPS = 30;                   // images par seconde du fond, pour ménager l'ordinateur
  const VITESSE_ZONE = 0.07;       // vitesse d'agrandissement ou de réduction de la zone (0 à 1)
  let W = 0, H = 0, dpr = 1, cw = 9, ch = 18, raf = 0, rayon = 0, rayonCible = 0, temps = 0, dernier = 0;
  const m = { x: HORS, y: HORS };
  const cible = { x: HORS, y: HORS };

  function dessiner() {
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    ctx.font = `${TAILLE * dpr}px ui-monospace, Menlo, Consolas, "Courier New", monospace`;
    ctx.textBaseline = "top";
    const s = Math.max(rayon, 1) * dpr;
    const cols = Math.ceil(W / cw), rows = Math.ceil(H / ch);
    let dernier = -1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw, y = r * ch;
        const base = (Math.sin(c * 0.21 + r * 0.13 + temps * VITESSE_MOTIF) + Math.sin(r * 0.27 - c * 0.09 - temps * VITESSE_MOTIF * 0.7) + 2) / 4 * 0.42;
        const dx = x - m.x, dy = y - m.y;
        const infl = rayon < 1 ? 0 : Math.exp(-(dx * dx + dy * dy) / (2 * s * s));
        const v = Math.min(1, base + infl * 0.95);
        const idx = Math.floor(v * (RAMPE.length - 1));
        if (idx === 0) continue;
        const niveau = Math.min(NIVEAUX - 1, Math.floor(v * v * NIVEAUX));
        if (niveau !== dernier) {
          ctx.fillStyle = `rgba(150,180,255,${0.1 + 0.5 * niveau / (NIVEAUX - 1)})`;
          dernier = niveau;
        }
        ctx.fillText(RAMPE[idx], x, y);
      }
    }
  }

  function taille() {
    dpr = window.devicePixelRatio || 1;
    const r = zone.getBoundingClientRect();
    W = cv.width = Math.round(r.width * dpr);
    H = cv.height = Math.round(r.height * dpr);
    ctx.font = `${TAILLE * dpr}px ui-monospace, Menlo, Consolas, "Courier New", monospace`;
    cw = ctx.measureText("M").width;
    ch = TAILLE * dpr * 1.2;
    dessiner();
  }

  // Boucle continue : le motif dérive doucement. Elle s'arrête quand l'accueil
  // n'est pas visible ou que l'onglet est caché, et repart ensuite.
  function boucle(t) {
    raf = 0;
    if (!visible || document.hidden) return;
    const dt = t - dernier;
    if (dt >= 1000 / FPS - 2) {
      dernier = t;
      temps = t / 1000;
      const k = Math.min(1, dt / 16.7);                   // lissage identique quelle que soit la cadence
      const f = 1 - Math.pow(1 - 0.15, k);
      m.x += (cible.x - m.x) * f;
      m.y += (cible.y - m.y) * f;
      rayon += (rayonCible - rayon) * (1 - Math.pow(1 - VITESSE_ZONE, k));
      if (Math.abs(rayonCible - rayon) < 0.5) rayon = rayonCible;
      dessiner();
    }
    raf = requestAnimationFrame(boucle);
  }

  new ResizeObserver(taille).observe(zone);
  taille();

  // Le suivi écoute toute la fenêtre. Quand le curseur disparaît ou revient,
  // la zone d'interaction se réduit ou s'agrandit en douceur.
  let visible = true, vu = false, clientX = 0, clientY = 0;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) { m.x = cible.x; m.y = cible.y; rayon = rayonCible; dessiner(); if (!reduce) lancer(); }
  }).observe(zone);

  function lancer() { if (!raf) raf = requestAnimationFrame(boucle); }

  function placer() {
    const r = zone.getBoundingClientRect();
    cible.x = (clientX - r.left) * dpr;
    cible.y = (clientY - r.top) * dpr;
    rayonCible = RAYON;
    if (!vu) { m.x = cible.x; m.y = cible.y; vu = true; }   // retour du curseur : pas de saut de position
    if (!visible) { m.x = cible.x; m.y = cible.y; rayon = rayonCible; return; }
    lancer();
  }

  if (!reduce) {
    lancer();
    document.addEventListener("visibilitychange", lancer);
    addEventListener("pointermove", e => { clientX = e.clientX; clientY = e.clientY; placer(); });
    addEventListener("scroll", () => { if (vu) placer(); }, { passive: true });
    document.documentElement.addEventListener("mouseleave", () => {
      vu = false;
      rayonCible = 0;                      // la zone se referme à la dernière position connue
      if (visible) lancer(); else rayon = 0;
    });
  }
})();
