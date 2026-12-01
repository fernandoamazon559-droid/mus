// Mus de Bolsillo: juego + salas online (Firebase). Un jugador (el anfitrión) ejecuta la partida
// y cada invitado recibe solo lo que debe ver: su propia mano y la mesa.

// ==LOGIC==
const SUITS=['oros','copas','espadas','bastos'];
const NUMS=[1,2,3,4,5,6,7,10,11,12];
// Modalidad: 8 reyes (los 3 cuentan como reyes y los 2 como ases) o 4 reyes (cada carta es lo que es).
let REYES=8;
const rk=c=>REYES===8?(c.n===3?12:c.n===2?1:c.n):c.n;
const val=c=>{const r=rk(c);return r>=10?10:r;};
const teamOf=s=>s%2;
function newDeck(){const d=[];for(const s of SUITS)for(const n of NUMS)d.push({n,s});return d;}
function shuffle(a,rnd=Math.random){for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const total=h=>h.reduce((s,c)=>s+val(c),0);
function grandeKey(h){return h.map(rk).sort((a,b)=>b-a).reduce((k,x)=>k*13+x,0);}
function chicaKey(h){return -h.map(rk).sort((a,b)=>a-b).reduce((k,x)=>k*13+x,0);}
function paresInfo(h){
  const c={};h.forEach(x=>{const r=rk(x);c[r]=(c[r]||0)+1;});
  const e=Object.entries(c).map(([r,n])=>({r:+r,n})).sort((a,b)=>b.n-a.n||b.r-a.r);
  if(e[0].n===4)return{type:'duplex',pts:3,key:3000+e[0].r*13+e[0].r};
  if(e[0].n===3)return{type:'medias',pts:2,key:2000+e[0].r};
  if(e[0].n===2&&e[1]&&e[1].n===2){const hi=Math.max(e[0].r,e[1].r),lo=Math.min(e[0].r,e[1].r);return{type:'duplex',pts:3,key:3000+hi*13+lo};}
  if(e[0].n===2)return{type:'pares',pts:1,key:1000+e[0].r};
  return null;
}
const JUEGO_ORDER=[31,32,40,37,36,35,34,33];
function juegoInfo(h){const t=total(h);const i=JUEGO_ORDER.indexOf(t);return i<0?null:{total:t,key:100-i,pts:t===31?3:2};}
function lanceKey(l,h){
  if(l==='grande')return grandeKey(h);
  if(l==='chica')return chicaKey(h);
  if(l==='pares'){const p=paresInfo(h);return p?p.key:null;}
  if(l==='juego'){const j=juegoInfo(h);return j?j.key:null;}
  if(l==='punto')return total(h);
  return null;
}
// only: asientos que han dicho «tengo» (en pares y juego). Quien dijo «no tengo» no cuenta aunque tenga.
function lanceWinner(l,hands,mano,only){
  let best=null,seat=-1;
  for(let i=0;i<4;i++){const s=(mano+i)%4;if(only&&!only.includes(s))continue;const k=lanceKey(l,hands[s]);if(k===null)continue;if(best===null||k>best){best=k;seat=s;}}
  return seat;
}
function lancePoints(l,hands,team,accepted,only){
  if(l==='pares'||l==='juego'){
    let p=0;
    for(let s=0;s<4;s++){if(teamOf(s)!==team||(only&&!only.includes(s)))continue;const i=l==='pares'?paresInfo(hands[s]):juegoInfo(hands[s]);if(i)p+=i.pts;}
    return p+accepted;
  }
  return accepted>0?accepted:1;
}
function estimate(l,myHand,seat,mano,n=120){
  const known=new Set(myHand.map(c=>c.s+c.n));
  const pool=newDeck().filter(c=>!known.has(c.s+c.n));
  let win=0,cnt=0;
  for(let t=0;t<n;t++){
    const p=shuffle(pool.slice());const hands=[];hands[seat]=myHand;let k=0;
    for(let s=0;s<4;s++){if(s===seat)continue;hands[s]=p.slice(k*4,k*4+4);k++;}
    const w=lanceWinner(l,hands,mano);if(w<0)continue;cnt++;if(teamOf(w)===teamOf(seat))win++;
  }
  return cnt?win/cnt:0.5;
}
function aiWantsMus(h,round){
  const pr=paresInfo(h),j=juegoInfo(h);
  const kings=h.filter(c=>rk(c)===12).length;
  let cut=0;
  if(j&&j.total<=32)cut=0.95;
  else if(pr&&pr.type==='duplex')cut=0.95;
  else if(kings>=3)cut=0.9;
  else if(pr&&pr.type==='medias')cut=0.55;
  else if(kings===2||pr||j)cut=0.2;
  else cut=0.03;
  cut=Math.min(0.95,cut+0.12*round);
  return Math.random()>=cut;
}
function aiDiscard(h){
  const cnt={};h.forEach(c=>{const r=rk(c);cnt[r]=(cnt[r]||0)+1;});
  const aces=cnt[1]||0;
  const idx=[];
  h.forEach((c,i)=>{const r=rk(c);if(cnt[r]>=2||r===12||(r===1&&aces>=2))return;idx.push(i);});
  if(!idx.length){let w=0;h.forEach((c,i)=>{if(rk(c)<rk(h[w]))w=i;});idx.push(w);}
  return idx;
}
// ==END==

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const FAKE = params.has("fake");
const FAST = params.has("fast");
const AUTO_FULL_MS = FAST ? 1200 : 3000;      // sala completa: empieza sola
const AUTO_IDLE_MS = FAST ? 4000 : 30000;     // sala abierta con 2+ personas: empieza sola
const T_DECIDE = FAST ? 2500 : 15000;       // tiempo por decisión
const T_DISCARD = FAST ? 4000 : 25000;      // tiempo para descartar
const T_NEXT = FAST ? 3000 : 15000;         // cuenta atrás al acabar la mano (se ven todas las cartas)
const CATCH = 0.12;                          // probabilidad de que un rival pille una seña
const SIGNS = [
  ["r3", "Tengo 3 reyes"], ["r2", "Tengo 2 reyes"], ["a3", "Tengo 3 ases"], ["a2", "Tengo 2 ases"],
  ["par", "Tengo pareja"], ["med", "Tengo medias"], ["dup", "Tengo dúplex"],
  ["j31", "Tengo 31"], ["j32", "Tengo 32"], ["jue", "Tengo juego"], ["cie", "Voy ciego"],
  ["mus", "Quiero mus"], ["nom", "Corta el mus"], ["env", "Envida fuerte"], ["fre", "Frena, no apuestes"],
];
const SIGN_TXT = Object.fromEntries(SIGNS);
const ABORT = { abort: true };
const SEATN = ["Tú", "Rival der.", "Compañero", "Rival izq."];
const LN = { grande: "Grande", chica: "Chica", pares: "Pares", juego: "Juego", punto: "Punto" };
const SUIT_SVG = {
  oros: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="var(--su)"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="rgba(60,35,0,.55)" stroke-width="1.4"/><circle cx="12" cy="12" r="2.2" fill="rgba(60,35,0,.55)"/></svg>',
  copas: '<svg viewBox="0 0 24 24"><path d="M4 3h16c0 7-3 11-8 11S4 10 4 3z" fill="var(--su)"/><rect x="10.8" y="13.5" width="2.4" height="6" fill="var(--su)"/><rect x="6.5" y="19.5" width="11" height="2.5" rx="1" fill="var(--su)"/></svg>',
  espadas: '<svg viewBox="0 0 24 24"><path d="M12 1l3.2 4.5V16H8.8V5.5z" fill="var(--su)"/><rect x="5" y="16" width="14" height="2.6" rx="1" fill="var(--su)"/><rect x="10.7" y="18.5" width="2.6" height="4.5" fill="var(--su)"/></svg>',
  bastos: '<svg viewBox="0 0 24 24"><g transform="rotate(35 12 12)"><rect x="9.6" y="1" width="4.8" height="22" rx="2.4" fill="var(--su)"/><circle cx="9.4" cy="7" r="2" fill="var(--su)"/><circle cx="14.6" cy="15" r="2" fill="var(--su)"/></g></svg>',
};
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cleanName = (v) => String(v || "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 14);
let TOKEN = 0, PID = 0, DEALSEQ = 0;
const EPOCH0 = Date.now();
let MODE = "solo";           // solo | host | guest
let ONL = null;              // sala actual
let NETIO = null;            // capa de red
let LASTV = null, SEL = new Set(), SELID = "", ANSWERED = "", PICK = false, LASTDEAL = -1, LASTBUBSIG = "";
let MYNAME = "Jugador";
let PREF_REYES = 8;          // modalidad elegida en la pantalla de inicio
const normReyes = (v) => (+v === 4 ? 4 : 8);
const reyesTxt = (r) => `${r} reyes`;
const UNTIL = {}, SIGNEXP = {};
let AMT = 2, AMTID = "";
let SIGN_CD = 0;

const sleep = (ms) => { const t = TOKEN; return new Promise((res, rej) => setTimeout(() => (t === TOKEN ? res() : rej(ABORT)), ms)); };
const think = () => sleep(550 + Math.random() * 450);
const G = {};
function resetG(humans) {
  Object.assign(G, { scores: [0, 0], mano: Math.floor(Math.random() * 4), hands: [[], [], [], []], deck: [], discards: [], lance: "", bub: {}, lastBub: -1, stake: "", reveal: false, prompts: {}, status: "", speak: -1, recap: [], results: [], over: false, winner: -1, final: false, lobby: false, humans: humans || [0], remoteSel: {}, remoteAmt: {}, signs: [], timed: false, next: null, tally: {}, tallyPunto: false, chats: [], decl: {} });
}
resetG();
const isHuman = (s) => G.humans.includes(s);
const norm = (o) => { const out = {}; if (!o) return out; for (const k of Object.keys(o)) if (o[k] != null) out[k] = o[k]; return out; };
const seatsOf = (l) => norm(l && l.seats);

/* ---------- vista: lo que ve cada jugador ---------- */
const tn = (team, me) => (teamOf(me) === team ? "Nosotros" : "Ellos");
const fill = (s, me) => String(s || "").replace(/%T([01])%/g, (_, t) => tn(+t, me));
function namesFor() {
  const names = ["", "", "", ""];
  if (!ONL) return names;
  const seats = seatsOf(ONL.lobby);
  for (let s = 0; s < 4; s++) names[s] = G.humans.includes(s) || G.lobby ? (seats[s] ? seats[s].name : "") : "IA";
  return names;
}
function lobbyView(me) {
  const l = ONL && ONL.lobby ? ONL.lobby : { state: "lobby", seats: {} };
  const seats = seatsOf(l);
  const searching = l.state === "open";
  const rows = [0, 2, 1, 3].map((r) => {
    const s = (me + r) % 4;
    return { label: SEATN[r], team: teamOf(s) === teamOf(me) ? "us" : "them", name: seats[s] ? seats[s].name : searching ? "buscando…" : "libre", empty: !seats[s] };
  });
  const humans = Object.keys(seats).length;
  const buttons = [];
  let text;
  if (ONL && ONL.role === "host") {
    if (searching) {
      text = humans >= 4 ? "¡Sala completa! Empezando…" : "Buscando jugadores. Si no aparece nadie, puedes empezar ya con la IA.";
      buttons.push({ id: "start", label: "Empezar con IA" }, { id: "unsearch", label: "Dejar de buscar", kind: "alt" });
    } else if (ONL.kind === "friends") {
      text = humans >= 4 ? "¡Mesa completa! Empezando…" : `Mesa privada. Invita a tus amigos (${humans} de 4). Los huecos libres los juega la IA.`;
      if (humans < 4) buttons.push({ id: "share", label: "Invitar por WhatsApp" });
      buttons.push({ id: "start", label: humans >= 4 ? "Empezar" : "Empezar con IA", kind: humans < 4 ? "alt" : "" });
    } else {
      text = humans > 1 ? "Ya estáis. Busca rivales o empezad con la IA en los huecos libres." : "Invita a tu compañero para que entre.";
      if (humans < 2) buttons.push({ id: "share", label: "Invitar por WhatsApp" });
      if (humans <= 2) buttons.push({ id: "search", label: "Buscar rivales", kind: humans < 2 ? "alt" : "" });
      buttons.push({ id: "start", label: "Empezar con IA", kind: "alt" });
    }
    buttons.push({ id: "leave", label: "Salir", kind: "alt" });
  } else {
    text = searching ? "El anfitrión está buscando jugadores…" : "Esperando a que el anfitrión empiece…";
    if (!searching && humans < 4) buttons.push({ id: "share", label: "Invitar por WhatsApp", kind: "alt" });
    buttons.push({ id: "leave", label: "Salir", kind: "alt" });
  }
  return { code: ONL ? ONL.code.toUpperCase() : "", rows, text, buttons, reyes: normReyes(l.reyes || REYES) };
}
function makeView(me) {
  const pr = G.prompts[me] || null;
  const others = Object.keys(G.prompts).some((k) => +k !== me);
  let status = "";
  if (!pr) {
    if (others) status = "Esperando a otro jugador…";
    else if (G.speak >= 0 && G.speak !== me) status = `Habla ${SEATN[(G.speak - me + 4) % 4].toLowerCase()}…`;
    else if (G.status && G.status !== "mus") status = fill(G.status, me);
  }
  return {
    me, scores: G.scores, mano: G.mano, lance: G.lance, mus: G.status === "mus", bub: G.bub, lastBub: G.lastBub, stake: fill(G.stake, me), reveal: G.reveal,
    recap: G.recap.slice(-5).map((r) => ({ t: fill(r.t, me), team: r.team })), deck: G.deck.length, status,
    prompt: pr ? { id: pr.id, text: pr.text, options: pr.options, discard: pr.discard, amount: pr.amount, total: pr.total || 0, left: pr.total ? Math.max(0, pr.deadline - Date.now()) : 0 } : null,
    canSign: !!ONL && !G.lobby && !G.final && G.humans.includes(me) && G.humans.includes((me + 2) % 4),
    signs: G.signs.filter((s) => s.to.includes(me) && Date.now() - s.t < 15000).slice(-2).map((s) => ({ id: s.id, who: s.who, text: s.text, caught: s.caught && s.to[0] !== me, ttl: 15000 - (Date.now() - s.t) })),
    final: G.final, winner: G.winner, deal: DEALSEQ, online: ONL ? ONL.code : "", names: namesFor(), reyes: REYES,
    lobby: G.lobby ? lobbyView(me) : null,
    tally: G.next ? { t: G.tally, punto: G.tallyPunto } : null,
    chats: G.chats.filter((c) => Date.now() - c.t < CHAT_MS).map((c) => ({ id: c.id, seat: c.seat, text: c.text, ttl: CHAT_MS - (Date.now() - c.t) })),
    canChat: !G.lobby && !G.final && G.humans.includes(me),
    next: G.next ? { id: G.next.id, total: G.next.total, left: Math.max(0, G.next.at - Date.now()) } : null,
    hands: G.hands.map((h, s) => (s === me || G.reveal ? h : h.map(() => null))),
  };
}
function blankView(msg, me) {
  return { me: me === undefined ? 2 : me, scores: [0, 0], mano: 0, lance: "", mus: false, bub: {}, lastBub: -1, stake: "", reveal: false, recap: [], deck: 0, status: msg, prompt: null, final: false, winner: -1, deal: -1, online: ONL ? ONL.code : "", names: ["", "", "", ""], reyes: REYES, lobby: null, canSign: false, signs: [], hands: [[], [], [], []] };
}

/* ---------- dibujo ---------- */
/* Carta de baraja española dibujada en SVG (dibujo propio): marco con las «pintas»
   (oros sin cortes, copas 1, espadas 2, bastos 3), número grande en las esquinas,
   tantos símbolos como el número y figuras para sota, caballo y rey. */
const SUIT_INNER = Object.fromEntries(Object.entries(SUIT_SVG).map(([k, v]) => [k, v.replace(/^<svg[^>]*>|<\/svg>$/g, "")]));
const PIPS = {
  1: [[50, 76]], 2: [[50, 46], [50, 106]], 3: [[50, 38], [50, 76], [50, 114]],
  4: [[33, 46], [67, 46], [33, 106], [67, 106]], 5: [[33, 44], [67, 44], [50, 76], [33, 108], [67, 108]],
  6: [[34, 40], [66, 40], [34, 74], [66, 74], [34, 108], [66, 108]], 7: [[34, 40], [66, 40], [50, 57], [34, 74], [66, 74], [34, 108], [66, 108]],
};
const pip = (s, x, y, size) => `<g transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})">${SUIT_INNER[s]}</g>`;
function figureSVG(n, s) {
  const skin = "#f1c48f", line = "#4a2f15";
  let f = "";
  if (n === 11) { // caballo: caballo marrón con jinete
    f += `<ellipse cx="54" cy="104" rx="26" ry="13" fill="#9a6532" stroke="${line}" stroke-width="1.2"/>`;
    f += `<path d="M30 100 C22 92 20 80 26 72 L34 76 C30 84 32 92 38 98 Z" fill="#9a6532" stroke="${line}" stroke-width="1.2"/>`;
    f += `<path d="M38 114v16M48 116v15M62 116v15M72 112v16" stroke="${line}" stroke-width="3" stroke-linecap="round"/>`;
    f += `<path d="M80 100 q8 6 4 18" stroke="${line}" stroke-width="3" fill="none"/>`;
    f += `<path d="M44 98 L58 98 L56 70 L46 70 Z" fill="var(--su)" stroke="${line}" stroke-width="1"/>`;
    f += `<circle cx="51" cy="61" r="8" fill="${skin}" stroke="${line}" stroke-width="1"/>`;
    f += `<path d="M42 57 q9 -10 18 0 z" fill="${line}"/>`;
    f += pip(s, 68, 72, 20);
  } else {
    f += `<path d="M34 132 L66 132 L61 74 L39 74 Z" fill="var(--su)" stroke="${line}" stroke-width="1.2"/>`;
    f += `<path d="M39 74 L61 74 L58 92 L42 92 Z" fill="#fff" opacity=".35"/>`;
    f += `<rect x="45" y="132" width="4" height="8" fill="${line}"/><rect x="51" y="132" width="4" height="8" fill="${line}"/>`;
    f += `<circle cx="50" cy="62" r="10" fill="${skin}" stroke="${line}" stroke-width="1"/>`;
    if (n === 12) { // rey: corona y barba
      f += `<path d="M38 54 L40 40 L45 48 L50 38 L55 48 L60 40 L62 54 Z" fill="#e8b53a" stroke="${line}" stroke-width="1"/>`;
      f += `<path d="M41 64 q9 14 18 0 q-2 9 -9 10 q-7 -1 -9 -10z" fill="#8a5a2b"/>`;
    } else { // sota: gorro
      f += `<path d="M39 58 q11 -16 22 0 q-11 -4 -22 0z" fill="${line}"/><circle cx="62" cy="52" r="2.5" fill="#e8b53a"/>`;
    }
    f += pip(s, 70, 92, 22);
  }
  return f;
}
function cardSVG(n, s) {
  const gaps = { oros: 0, copas: 1, espadas: 2, bastos: 3 }[s];
  let g = "";
  for (let i = 0; i < gaps; i++) { const x = 50 - (gaps - 1) * 7 + i * 14 - 3; g += `<rect x="${x}" y="5" width="6" height="4" fill="var(--card)"/><rect x="${x}" y="141" width="6" height="4" fill="var(--card)"/>`; }
  const body = n >= 10 ? `<g transform="translate(47 52) scale(.74) translate(-50 -52)">${figureSVG(n, s)}</g>` : (PIPS[n] || []).map(([x, y]) => pip(s, x, y, n === 1 ? 46 : n <= 3 ? 30 : n <= 5 ? 24 : 22)).join("");
  return `<svg class="face" viewBox="0 0 100 150" aria-hidden="true"><rect x="6.5" y="6.5" width="87" height="137" rx="6" fill="none" stroke="var(--su)" stroke-width="2.5"/>${g}${body}` +
    `<text x="14" y="30" class="cn">${n}</text><text x="86" y="120" class="cn" transform="rotate(180 86 120)" text-anchor="start">${n}</text></svg>`;
}
function cardHTML(c, o = {}) {
  const n = +c.n, s = SUITS.includes(c.s) ? c.s : "oros";
  const fig = { 10: "Sota", 11: "Caballo", 12: "Rey" }[n];
  const sub = REYES !== 8 ? "" : n === 3 ? "como rey" : n === 2 ? "como as" : "";
  if (!o.mini) return `<div class="card big ${s}${o.sel ? " sel" : ""}"${o.i !== undefined ? ` data-i="${o.i}"` : ""} aria-label="${n} de ${s}">${cardSVG(n, s)}${sub ? `<span class="tag3">${sub}</span>` : ""}</div>`;
  return `<div class="card ${s}${o.mini ? " mini" : ""}${o.sel ? " sel" : ""}"${o.i !== undefined ? ` data-i="${o.i}"` : ""}><span class="n">${n}</span><span class="mid">${SUIT_SVG[s]}<span class="lab">${fig || sub}</span></span><span class="n b">${n}</span></div>`;
}
function handInfo(h) {
  const p = paresInfo(h), j = juegoInfo(h);
  const pn = p ? { pares: "pareja", medias: "medias", duplex: "dúplex" }[p.type] : "sin pares";
  return `${pn} · ${j ? "juego " + j.total : "punto " + total(h)}`;
}
function seatHTML(V, r, pick, anim, bubNew) {
  const s = (V.me + r) % 4, cls = teamOf(s) === teamOf(V.me) ? "us" : "them";
  const bt = V.bub && V.bub[s];
  const bub = bt ? `<span class="bub${bubNew && V.lastBub === s ? " new" : ""}">${esc(bt)}</span>` : "";
  const nmv = V.names && V.names[s] && r !== 0 ? `<span class="who">${esc(V.names[s])}</span>` : "";
  const now = Date.now();
  const ch = (V.chats || []).filter((c) => c.seat === s && (CHATEXP[c.id] || (CHATEXP[c.id] = now + c.ttl)) > now).slice(-1)[0];
  const chat = ch ? `<span class="chatb">${esc(ch.text)}</span>` : "";
  const nm = `<div class="nm">${SEATN[r]}${nmv}${V.mano === s ? '<i class="mano" title="Mano">M</i>' : ""}${bub}${chat}</div>`;
  const h = V.hands[s] || [];
  if (r === 0) {
    const own = h.filter(Boolean);
    const cards = own.map((c, i) => cardHTML(c, { i, sel: pick && SEL.has(i) })).join("");
    return `<div class="seat s0 ${cls}">${nm}<div class="hand${pick ? " pick" : ""}${anim ? " deal" : ""}">${cards}</div></div>`;
  }
  const minis = h.map((c) => (c ? cardHTML(c, { mini: true }) : '<div class="card back mini"></div>')).join("");
  const hid = h.length && h.every((c) => !c);
  return `<div class="seat s${r} ${cls}">${nm}<div class="minis${hid ? " hid" : ""}">${minis}</div></div>`;
}
function buttonsHTML(list) {
  return '<div class="btns">' + list.map((o) => {
    const kind = o.kind === "alt" || o.kind === "danger" ? o.kind : "";
    return `<button class="btn ${kind}" data-id="${esc(o.id)}"${o.disabled ? " disabled" : ""}>${esc(o.label)}</button>`;
  }).join("") + "</div>";
}
function paint(V) {
  LASTV = V;
  if (V.reyes) setReyes(V.reyes);
  const me = (+V.me) & 3, mine = teamOf(me);
  $("s0").textContent = V.scores[mine]; $("s1").textContent = V.scores[1 - mine];
  $("t0").style.width = Math.min(100, V.scores[mine] / 40 * 100) + "%"; $("t1").style.width = Math.min(100, V.scores[1 - mine] / 40 * 100) + "%";
  $("sub").textContent = (V.online ? "sala " + String(V.online).toUpperCase() : "a 40 piedras") + "\n" + reyesTxt(REYES);
  const seq = ["grande", "chica", "pares", "juego"];
  const cur = V.lance === "punto" ? "juego" : V.lance;
  const ci = seq.indexOf(cur);
  $("lances").innerHTML = seq.map((l, i) => {
    const name = l === "juego" && V.lance === "punto" ? "Punto" : LN[l];
    const st = V.lance === "recuento" ? "done" : ci < 0 ? "" : i < ci ? "done" : i === ci ? "on" : "";
    return `<div class="pill p-${l} ${st}">${name}</div>`;
  }).join("");
  const pr = V.prompt && V.prompt.id !== ANSWERED ? V.prompt : null;
  if (pr && pr.id !== SELID) { SELID = pr.id; SEL = new Set(); }
  PICK = !!(pr && pr.discard);
  if (pr && pr.amount && pr.id !== AMTID) { AMTID = pr.id; AMT = pr.amount.def; }
  let h = "";
  if (V.lobby) {
    const L = V.lobby;
    $("table").innerHTML = `<div class="lobbybox"><div class="c-deck">Código de sala</div><div class="code">${esc(L.code)}</div><div class="c-deck">Se juega con ${esc(reyesTxt(L.reyes))}</div>${L.rows.map((r) => `<div class="lrow ${r.team}"><span>${esc(r.label)}</span><b class="${r.empty ? "empty" : ""}">${esc(r.name)}</b></div>`).join("")}</div>`;
    h = `<p class="say">${esc(L.text)}</p>` + buttonsHTML(L.buttons);
  } else {
    const own = (V.hands[me] || []).filter(Boolean);
    const anim = V.deal !== LASTDEAL && own.length > 0; if (anim) LASTDEAL = V.deal;
    const bsig = V.lastBub + ":" + (V.bub && V.bub[V.lastBub]); const bubNew = bsig !== LASTBUBSIG; LASTBUBSIG = bsig;
    const title = V.lance === "recuento" ? "Recuento" : V.lance ? LN[V.lance] : V.mus ? "Mus" : "&nbsp;";
    const now = Date.now();
    const signs = (V.signs || []).filter((s) => { if (!SIGNEXP[s.id]) SIGNEXP[s.id] = now + s.ttl; return SIGNEXP[s.id] > now; })
      .map((s) => `<div class="sign${s.caught ? " caught" : ""}">${s.caught ? "Seña pillada · " : ""}${esc(s.who)}: ${esc(s.text)}</div>`).join("");
    const T = V.tally && V.tally.t;
    const board = T ? `<div class="tally"><div class="tr th"><span></span><b class="us">Nosotros</b><b class="them">Ellos</b></div>${["grande", "chica", "pares", "juego"].map((l) => { const v = T[l] || [0, 0]; return `<div class="tr l-${l}"><span>${l === "juego" && V.tally.punto ? "Punto" : LN[l]}</span><b>${v[mine]}</b><b>${v[1 - mine]}</b></div>`; }).join("")}</div>` : "";
    const center = board ? `<div class="center">${board}</div>` : `<div class="center">${signs ? `<div class="signbox">${signs}</div>` : ""}<div class="c-lance l-${esc(V.lance === "punto" ? "juego" : V.lance)}">${title}</div><div class="c-stake">${esc(V.stake)}</div>${V.recap && V.recap.length ? `<ul class="recap">${V.recap.map((r) => `<li class="${r.team === mine ? "us" : "them"}">${esc(r.t)}</li>`).join("")}</ul>` : ""}<div class="c-deck">Mazo ${+V.deck}</div></div>`;
    const fabs = (V.canChat || V.canSign) ? `<div class="fabs">${V.canChat ? '<button class="fab chat" id="chatBtn" aria-label="Hablar"><svg viewBox="0 0 24 24"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>Hablar</button>' : ""}${V.canSign ? '<button class="fab sig" id="signBtn" aria-label="Señas"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="8.5" cy="10" r="1.4" fill="#e0a93f"/><circle cx="15.5" cy="10" r="1.4" fill="#e0a93f"/><path d="M8 14.5q4 3 8 0" stroke="#e0a93f" stroke-width="1.6" fill="none"/></svg>Señas</button>' : ""}</div>` : "";
    $("table").innerHTML = fabs + seatHTML(V, 2, PICK, false, bubNew) + seatHTML(V, 3, PICK, false, bubNew) + center + seatHTML(V, 1, PICK, false, bubNew) + seatHTML(V, 0, PICK, anim, bubNew);
    const said = V.prompt && V.prompt.id === ANSWERED;
    h = `<p class="say">${pr ? esc(pr.text) : said ? "Enviado. Esperando…" : esc(V.status) || "&nbsp;"}</p>`;
    if (V.next) {
      const nk = "n" + V.next.id; if (!UNTIL[nk]) UNTIL[nk] = Date.now() + V.next.left;
      h = `<p class="say">Fin de la mano. Mirad las cartas: la siguiente empieza sola.</p><div class="timer" id="ntimer"><i id="nbar" style="width:${Math.max(0, UNTIL[nk] - Date.now()) / V.next.total * 100}%"></i><span id="nnum">Siguiente mano en ${Math.ceil(Math.max(0, UNTIL[nk] - Date.now()) / 1000)} s</span></div>`;
    }
    if (pr && pr.total > 0) { if (!UNTIL[pr.id]) UNTIL[pr.id] = Date.now() + pr.left; h += '<div class="timer" id="timer"><i id="tbar"></i><span id="tnum"></span></div>'; }
    if (pr && pr.amount) h += `<div class="stepper"><button data-step="-5">−5</button><button data-step="-1">−</button><b>${AMT}</b><button data-step="1">+</button><button data-step="5">+5</button></div>`;
    if (pr) h += buttonsHTML(pr.options.map((o) => {
      const go = pr.discard && o.id === "go";
      const am = pr.amount && o.id === "go";
      return { id: o.id, kind: o.kind, label: go ? (SEL.size ? `Descartar ${SEL.size}` : "Elige cartas") : am ? `${o.label} ${AMT}` : o.label, disabled: go && !SEL.size };
    }));
  }
  $("dock").innerHTML = h;
  const ov = $("over");
  if (V.final) {
    $("overTitle").textContent = V.winner === mine ? "¡Ganáis la partida!" : "Ganan ellos";
    $("overText").textContent = `Marcador final: Nosotros ${V.scores[mine]} · Ellos ${V.scores[1 - mine]}.`;
    $("again").hidden = MODE === "guest";
    $("again").textContent = MODE === "host" ? "Revancha" : "Nueva partida";
    ov.hidden = false;
  } else ov.hidden = true;
}
function render() {
  if (MODE === "guest") return;
  paint(makeView(0));
  scheduleBroadcast();
}
function say(s, t) { G.bub[s] = t; G.lastBub = s; render(); }
function note(t, team) { G.recap.push({ t, team }); render(); }
function ask(seat, text, options, discard, amount) {
  const id = `${EPOCH0}.${++PID}`;
  const ms = G.timed ? (discard ? T_DISCARD : options.some((o) => o.id === "next") ? T_NEXT : T_DECIDE) : 0;
  return new Promise((res, rej) => {
    G.prompts[seat] = { id, text, options, discard: !!discard, amount: amount || null, res, rej, total: ms, deadline: Date.now() + ms, timer: ms ? setTimeout(() => timeoutAnswer(seat, id), ms) : 0 };
    G.speak = -1; render();
  });
}
function finishPrompt(seat) {
  const p = G.prompts[seat]; if (!p) return null;
  clearTimeout(p.timer); delete G.prompts[seat]; return p;
}
function timeoutAnswer(seat, id) {
  const p = G.prompts[seat]; if (!p || p.id !== id) return;
  finishPrompt(seat);
  if (p.discard && seat !== 0) G.remoteSel[seat] = [];
  note(`Sin tiempo: ${namesFor()[seat] || SEATN[seat]}`);
  p.res(defaultChoice(p));
}
function abortAll() {
  TOKEN++;
  for (const k of Object.keys(G.prompts)) { const p = G.prompts[k]; clearTimeout(p.timer); delete G.prompts[k]; p.rej(ABORT); }
}

/* ---------- entrada del jugador ---------- */
$("dock").addEventListener("click", (e) => {
  const st = e.target.closest("button[data-step]");
  if (st && LASTV && LASTV.prompt && LASTV.prompt.amount) {
    const a = LASTV.prompt.amount;
    AMT = Math.max(a.min, Math.min(a.max, AMT + (+st.dataset.step)));
    paint(LASTV); return;
  }
  const b = e.target.closest("button[data-id]"); if (!b || b.disabled) return;
  const id = b.dataset.id;
  if (LASTV && LASTV.lobby) return lobbyButton(id);
  if (MODE === "guest") {
    const pr = LASTV && LASTV.prompt; if (!pr || pr.id === ANSWERED || !ONL) return;
    ANSWERED = pr.id;
    NETIO.putAnswer(ONL.code, ONL.seat, { id: pr.id, choice: id, sel: [...SEL], amt: AMT, t: Date.now() }).catch(() => {});
    paint(LASTV); return;
  }
  const p = finishPrompt(0); if (!p) return;
  render(); p.res(id);
});
$("table").addEventListener("click", (e) => {
  if (e.target.closest("#signBtn")) return openSigns();
  if (e.target.closest("#chatBtn")) return openChat();
  const c = e.target.closest(".hand.pick .card"); if (!c || !PICK) return;
  const i = +c.dataset.i; SEL.has(i) ? SEL.delete(i) : SEL.add(i);
  if (MODE === "guest") paint(LASTV); else render();
});

/* ---------- partida (la ejecuta el anfitrión o tú solo) ---------- */
function addPts(team, pts, lance) {
  if (lance) { const k = lance === "punto" ? "juego" : lance; G.tally[k] = G.tally[k] || [0, 0]; G.tally[k][team] += pts; if (lance === "punto") G.tallyPunto = true; }
  G.scores[team] += pts; if (G.scores[team] >= 40) { G.scores[team] = 40; G.over = true; G.winner = team; } }
const sortHand = (h) => h.sort((a, b) => rk(b) - rk(a) || b.n - a.n || a.s.localeCompare(b.s));
const order = () => [0, 1, 2, 3].map((i) => (G.mano + i) % 4);
function draw(n) {
  const out = [];
  while (out.length < n) {
    if (!G.deck.length) G.deck = shuffle(G.discards.splice(0));
    if (!G.deck.length) break;
    out.push(G.deck.pop());
  }
  return out;
}
function deal() {
  G.deck = shuffle(newDeck()); G.discards = []; G.hands = [[], [], [], []];
  for (let r = 0; r < 4; r++) for (const s of order()) G.hands[s].push(G.deck.pop());
  G.hands.forEach(sortHand);
  G.bub = {}; G.lastBub = -1; G.stake = ""; G.reveal = false; G.recap = []; G.results = []; G.tally = {}; G.tallyPunto = false; G.decl = {}; G.lance = ""; G.status = "mus"; DEALSEQ++;
  render();
}
async function musPhase() {
  let round = 0;
  while (true) {
    G.bub = {}; G.status = "mus"; render();
    for (const s of order()) {
      let a;
      if (isHuman(s)) a = await ask(s, "¿Mus?", [{ id: "mus", label: "Mus" }, { id: "nomus", label: "No hay mus", kind: "alt" }]);
      else { G.speak = s; render(); await think(); G.speak = -1; a = aiWantsMus(G.hands[s], round) ? "mus" : "nomus"; }
      if (a === "nomus") { say(s, "¡No hay mus!"); await sleep(900); G.bub = {}; G.status = ""; return; }
      say(s, "Mus");
    }
    // Solo se descarta cuando los cuatro han dicho mus.
    G.status = "¡Mus de todos! Ahora se descarta."; render();
    await sleep(900);
    G.bub = {}; G.status = "";
    const plans = {};
    for (const s of [0, 1, 2, 3]) if (!isHuman(s)) plans[s] = aiDiscard(G.hands[s]);
    await Promise.all(G.humans.slice().map(async (s) => {
      await ask(s, "Toca las cartas que quieres tirar.", [{ id: "go", label: "Descartar" }], true);
      plans[s] = s === 0 ? [...SEL] : G.remoteSel[s] || [];
      if (s === 0) SEL = new Set();
    }));
    for (const s of [0, 1, 2, 3]) if (!plans[s]) plans[s] = aiDiscard(G.hands[s]);
    for (const s of order()) {
      const idx = new Set(plans[s]);
      const keep = G.hands[s].filter((_, i) => !idx.has(i));
      const gone = G.hands[s].filter((_, i) => idx.has(i));
      const fresh = draw(gone.length);
      G.discards.push(...gone);
      G.hands[s] = sortHand(keep.concat(fresh));
      G.bub[s] = "Descarto " + gone.length;
    }
    G.lastBub = -1; render();
    await sleep(1100);
    round++;
  }
}
async function askAmount(s, text, min, max, def, verb) {
  const choice = await ask(s, text, [{ id: "go", label: verb }, { id: "back", label: "Atrás", kind: "alt" }], false, { min, max, def });
  let amt = def;
  if (choice === "go") amt = s === 0 ? AMT : (G.remoteAmt[s] != null ? G.remoteAmt[s] : def);
  return { choice, amt: Math.max(min, Math.min(max, amt)) };
}
async function decide(s, lname, ctx) {
  if (isHuman(s)) {
    while (true) {
      if (!isHuman(s)) return ctx.kind === "open" ? "paso" : "no";
      if (ctx.kind === "open") {
        const a = await ask(s, `Tu turno en ${LN[lname]}. ¿Qué haces?`, [{ id: "paso", label: "Paso" }, { id: "envido", label: "Envidar…" }, { id: "ordago", label: "Órdago", kind: "danger" }]);
        if (a !== "envido") return a;
        const r = await askAmount(s, "¿Cuántos envidas?", 2, 30, 2, "Envidar");
        if (r.choice === "go") return "e" + r.amt;
        continue;
      }
      const opts = [{ id: "quiero", label: "Quiero" }, { id: "no", label: "No quiero", kind: "alt" }];
      const canRaise = ctx.raises < 4 && !ctx.ordago && ctx.offer < 40;
      if (canRaise) opts.push({ id: "subir", label: "Subir…" });
      if (!ctx.ordago) opts.push({ id: "ordago", label: "Órdago", kind: "danger" });
      const a = await ask(s, ctx.ordago ? `¡Ellos lanzan un órdago en ${LN[lname]}! Si aceptas, se decide la partida.` : `Ellos piden ${ctx.offer} en ${LN[lname]}. Si no quieres, se llevan ${ctx.conceded}.`, opts);
      if (a !== "subir") return a;
      const r = await askAmount(s, `¿A cuánto subes? Ahora piden ${ctx.offer}.`, ctx.offer + 1, 40, Math.min(40, ctx.offer + 2), "Subir a");
      if (r.choice === "go") return "r" + r.amt;
    }
  }
  G.speak = s; render();
  await think();
  G.speak = -1;
  const p = estimate(lname, G.hands[s], s, G.mano);
  const r = Math.random();
  if (ctx.kind === "open") {
    if (p > 0.95 && r < 0.12) return "ordago";
    if (p > 0.85 && r < 0.8) return "e" + [3, 4, 5][Math.floor(Math.random() * 3)];
    if (p > 0.68) return r < 0.75 ? "e" + (Math.random() < 0.6 ? 2 : 3) : "paso";
    if (p > 0.55) return r < 0.35 ? "e2" : "paso";
    if (p > 0.33 && p < 0.5 && r < 0.07) return "e2";
    return "paso";
  }
  if (ctx.ordago) return p > 0.72 ? "quiero" : "no";
  if (p > 0.85 && ctx.raises < 4 && ctx.offer < 38 && r < 0.5) return "r" + Math.min(40, ctx.offer + 2 + Math.floor(Math.random() * 3));
  if (p > 0.94 && r < 0.1) return "ordago";
  const need = 0.40 + 0.03 * ctx.offer;
  if (p > need) return "quiero";
  if (p > need - 0.08 && r < 0.3) return "quiero";
  return "no";
}
function pickResponder(teamSeats, lname, from) {
  const ord = teamSeats.slice().sort((a, b) => ((a - from + 4) % 4) - ((b - from + 4) % 4));
  const h = ord.find(isHuman);
  if (h !== undefined) return h;
  if (ord.length === 1) return ord[0];
  return ord.map((s) => [estimate(lname, G.hands[s], s, G.mano, 60), s]).sort((a, b) => b[0] - a[0])[0][1];
}
async function betting(lname, eligible) {
  const teams = [eligible.filter((s) => teamOf(s) === 0), eligible.filter((s) => teamOf(s) === 1)];
  let asker = null, askerSeat = 0, offer = 0, conceded = 1, raises = 0, ordago = false;
  for (const s of eligible) {
    const a = await decide(s, lname, { kind: "open" });
    if (a === "paso") { say(s, "Paso"); continue; }
    asker = teamOf(s); askerSeat = s;
    if (a === "ordago") { ordago = true; say(s, "¡Órdago!"); }
    else { offer = Math.max(2, Math.min(40, parseInt(String(a).slice(1), 10) || 2)); say(s, `Envido ${offer}`); }
    break;
  }
  if (asker === null) { G.stake = ""; return { accepted: 0 }; }
  while (true) {
    G.stake = ordago ? `¡Órdago de %T${asker}%!` : `%T${asker}% piden ${offer}`; render();
    const resp = pickResponder(teams[1 - asker], lname, askerSeat);
    const a = await decide(resp, lname, { kind: "resp", offer, conceded, raises, ordago });
    if (a === "no") { say(resp, "No quiero"); await sleep(600); return { folded: true, team: asker, pts: conceded }; }
    if (a === "quiero") { say(resp, "¡Quiero!"); await sleep(600); return ordago ? { ordago: true } : { accepted: offer }; }
    if (String(a)[0] === "r") {
      const n = Math.max(offer + 1, Math.min(40, parseInt(String(a).slice(1), 10) || offer + 2));
      say(resp, `Subo a ${n}`); conceded = offer; offer = n; raises++; asker = 1 - asker; askerSeat = resp; continue;
    }
    say(resp, "¡Órdago!"); conceded = offer; ordago = true; asker = 1 - asker; askerSeat = resp;
  }
}
async function playLance(name) {
  G.lance = name; G.bub = {}; G.stake = ""; G.status = ""; render();
  let lname = name, eligible = order();
  if (name === "pares" || name === "juego") {
    // Cada persona dice si tiene o no (puede mentir para tirarse un farol). La IA dice la verdad.
    const has = [];
    for (const s of eligible) {
      const truth = lanceKey(name, G.hands[s]) !== null;
      let yes = truth;
      if (isHuman(s)) {
        G.speak = s;
        const pr = ask(s, `${LN[name]}: ¿tienes ${name === "pares" ? "pares" : "juego"}?`, [{ id: "tengo", label: "Tengo" }, { id: "notengo", label: "No tengo", kind: "alt" }]);
        if (G.prompts[s]) G.prompts[s].def = truth ? "tengo" : "notengo";
        yes = (await pr) === "tengo";
      } else { G.speak = s; render(); await think(); }
      if (yes) has.push(s);
      say(s, yes ? "Tengo" : "No tengo"); await sleep(350);
    }
    G.speak = -1;
    G.decl[name] = has.slice();
    if (name === "juego" && !has.length) { lname = "punto"; G.lance = "punto"; G.bub = {}; note("Nadie tiene juego: se juega al punto"); await sleep(700); }
    else if (!has.length) { note("Nadie tiene pares"); G.results.push({ lance: name, status: "none" }); await sleep(700); return; }
    else eligible = has;
  }
  if (new Set(eligible.map(teamOf)).size < 2) {
    note(`${LN[lname]}: solo apuesta una pareja`); G.results.push({ lance: lname, status: "solo" }); await sleep(700); return;
  }
  const out = await betting(lname, eligible);
  G.stake = "";
  if (out.folded) {
    addPts(out.team, out.pts, lname); G.results.push({ lance: lname, status: "folded" });
    note(`${LN[lname]}: no quiero · %T${out.team}% +${out.pts}`, out.team); await sleep(900);
  } else if (out.ordago) {
    G.reveal = true; render(); await sleep(900);
    const wi = lanceWinner(lname, G.hands, G.mano, G.decl[lname]);
    const w = wi >= 0 ? teamOf(wi) : teamOf(G.mano);
    G.scores[w] = 40; G.over = true; G.winner = w;
    note(`¡Órdago aceptado! Gana %T${w}%`, w); await sleep(900);
  } else {
    G.results.push({ lance: lname, status: "played", accepted: out.accepted });
    await sleep(out.accepted ? 600 : 300);
  }
}
async function recuento() {
  G.reveal = true; G.lance = "recuento"; G.stake = ""; G.bub = {}; G.status = ""; render();
  await sleep(900);
  for (const r of G.results) {
    if (r.status === "folded" || r.status === "none") continue;
    const only = G.decl[r.lance];
    const wi = lanceWinner(r.lance, G.hands, G.mano, only);
    if (wi < 0) { note(`${LN[r.lance]}: nadie lo tenía de verdad`); await sleep(800); continue; }
    const team = teamOf(wi);
    const pts = lancePoints(r.lance, G.hands, team, r.accepted || 0, only);
    addPts(team, pts, r.lance); note(`${LN[r.lance]}: %T${team}% +${pts}`, team);
    await sleep(1000);
    if (G.over) return;
  }
}
async function playHand() {
  deal();
  await musPhase();
  for (const l of ["grande", "chica", "pares", "juego"]) {
    await playLance(l);
    if (G.over) return;
  }
  await recuento();
  if (G.over) return;
  // Fin de la mano: todos ven las cartas de todos durante una cuenta atrás y pasan a la vez a la siguiente.
  G.next = { at: Date.now() + T_NEXT, total: T_NEXT, id: DEALSEQ }; G.status = ""; render();
  if (MODE === "solo") {
    const skip = ask(0, "Fin de la mano.", [{ id: "next", label: "Seguir ya" }]);
    await Promise.race([sleep(T_NEXT), skip]);
    finishPrompt(0);
  } else await sleep(T_NEXT);
  G.next = null;
  G.mano = (G.mano + 1) % 4;
}
async function run() {
  try {
    while (!G.over) await playHand();
    G.lance = "recuento"; G.reveal = true; G.final = true; render();
  } catch (e) { if (e !== ABORT) throw e; }
}

/* ---------- online ---------- */
const homeMsg = (t) => { $("homeMsg").textContent = t || ""; };
const genCode = () => { const a = "abcdefghjkmnpqrstuvwxyz23456789"; let s = ""; for (let i = 0; i < 4; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
async function ensureNet(msgFn) {
  const say = msgFn || homeMsg;
  if (NETIO) return NETIO;
  try {
    const mod = await import(FAKE ? "./net-fake.js" : "./net-firebase.js");
    const n = await mod.default();
    await n.init();
    NETIO = n; return n;
  } catch (e) {
    console.error(e);
    say(String(e && e.message) === "NOT_CONFIGURED" ? "El modo online aún no está configurado (falta Firebase). Mira el README." : "No se pudo conectar con el servidor online. Revisa tu conexión.");
    return null;
  }
}
function showHome(msg) {
  if (!MYNAME) { showWelcome(); return; }
  $("helloName").textContent = MYNAME;
  $("welcome").hidden = true; $("home").hidden = false; $("help").hidden = true; $("over").hidden = true;
  homeMsg(msg || "");
}
function hideHome() { $("home").hidden = true; }
function stopOnline() {
  if (!ONL) return null;
  const o = ONL; ONL = null;
  clearTimeout(o.bt); clearTimeout(o.auto);
  o.unsubs.forEach((u) => { try { u(); } catch (e) {} });
  (o.cancels || []).forEach((c) => { try { c(); } catch (e) {} });
  MODE = "solo";
  return o;
}
async function leaveOnline(removeRoom) {
  const o = stopOnline(); if (!o || !NETIO) return;
  try {
    if (o.role === "host") { if (removeRoom !== false) await NETIO.removeRoom(o.code); }
    else await NETIO.freeSeat(o.code, o.seat);
  } catch (e) {}
}
async function toHome(msg) {
  abortAll(); await leaveOnline(); setReyes(PREF_REYES); resetG([0]); LASTV = null; showHome(msg);
}
async function playAI() {
  abortAll(); await leaveOnline(); setReyes(PREF_REYES); resetG([0]); MODE = "solo";
  hideHome(); $("over").hidden = true; $("help").hidden = true;
  run();
}
function startHost(code, openNow, kind) {
  abortAll();
  MODE = "host";
  ONL = { role: "host", kind: kind || "pair", code, seat: 0, lobby: null, unsubs: [], cancels: [], last: {}, bt: 0, auto: 0, merging: false, searching: false, lastSign: {}, signT: {}, chatT: {}, signInit: false };
  ONL.cancels.push(NETIO.onHostDisconnect(code));
  ONL.unsubs.push(NETIO.watchLobby(code, onHostLobby), NETIO.watchAnswers(code, onAnswers));
  resetG([0]); G.lobby = true;
  hideHome(); $("over").hidden = true; $("help").hidden = true;
  render();
  if (openNow) startSearch();
}
// kind: "pair" (tú y tu compañero buscáis rivales) o "friends" (mesa privada para 4 amigos).
async function createRoomAs(kind) {
  const n = await ensureNet(); if (!n) return;
  const code = genCode();
  try { await n.createRoom(code, MYNAME, PREF_REYES); } catch (e) { console.error(e); homeMsg("No se pudo crear la sala. Inténtalo de nuevo."); return; }
  await leaveOnline(); setReyes(PREF_REYES); startHost(code, false, kind);
}
const createPair = () => createRoomAs("pair");
const createFriends = () => createRoomAs("friends");
function inviteLink() { return location.origin + location.pathname + "?sala=" + (ONL ? ONL.code : ""); }
async function shareInvite() {
  if (!ONL) return;
  const url = inviteLink();
  const txt = `¡Vente a jugar al mus conmigo! (${reyesTxt(REYES)}) Entra aquí: ${url}`;
  if (navigator.share) { try { await navigator.share({ title: "Mus", text: txt }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
  window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank");
}
async function quickMatch() {
  const n = await ensureNet(); if (!n) return;
  homeMsg("Buscando partida…");
  try {
    const open = await n.getOpen();
    // Solo salas que juegan con la misma modalidad (8 o 4 reyes) que ha elegido este jugador.
    const cands = Object.keys(open).filter((c) => normReyes(open[c].reyes) === PREF_REYES && Date.now() - (open[c].t || 0) < 15 * 60 * 1000).sort((a, b) => (open[a].t || 0) - (open[b].t || 0));
    for (const c of cands) {
      const l = await n.getLobby(c);
      if (!l || l.state !== "open" || normReyes(l.reyes) !== PREF_REYES) continue;
      const seats = seatsOf(l);
      for (const s of [2, 1, 3]) {
        if (seats[s]) continue;
        const ok = await n.claimSeat(c, s, { uid: n.uid, name: MYNAME, by: n.uid });
        if (ok) { await leaveOnline(); setReyes(PREF_REYES); joinAsGuest(c, s); return; }
      }
    }
    const code = genCode();
    await n.createRoom(code, MYNAME, PREF_REYES);
    await leaveOnline(); setReyes(PREF_REYES); startHost(code, true);
  } catch (e) { console.error(e); homeMsg("No se pudo buscar partida. Inténtalo de nuevo."); }
}
async function joinByCode() {
  const code = $("hCode").value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (code.length < 3) { homeMsg("Escribe el código de la sala."); return; }
  const n = await ensureNet(); if (!n) return;
  try {
    const l = await n.getLobby(code);
    if (!l) { homeMsg("No existe ninguna sala con ese código."); return; }
    if (l.state !== "lobby" && l.state !== "open") { homeMsg("Esa partida ya ha empezado."); return; }
    const seats = seatsOf(l);
    for (const s of [2, 1, 3]) {
      if (seats[s]) continue;
      // Con código se juega con la modalidad que eligió quien creó la sala.
      if (await n.claimSeat(code, s, { uid: n.uid, name: MYNAME, by: n.uid })) { await leaveOnline(); setReyes(normReyes(l.reyes)); joinAsGuest(code, s); return; }
    }
    homeMsg("La sala está completa.");
  } catch (e) { console.error(e); homeMsg("No se pudo entrar en la sala."); }
}
function joinAsGuest(code, seat) {
  abortAll();
  MODE = "guest"; SEL = new Set(); SELID = ""; ANSWERED = ""; resetG([0]); G.lobby = true;
  ONL = { role: "guest", code, seat, lobby: null, unsubs: [], cancels: [], playing: false, following: false };
  ONL.cancels.push(NETIO.onSeatDisconnect(code, seat));
  ONL.unsubs.push(NETIO.watchLobby(code, onGuestLobby), NETIO.watchView(code, seat, onGuestView));
  hideHome(); $("over").hidden = true; $("help").hidden = true;
  paint(blankView("Conectando…", seat));
}
function onGuestLobby(l) {
  if (!ONL || ONL.role !== "guest") return;
  ONL.lobby = l;
  if (l) setReyes(normReyes(l.reyes));
  if (l && l.redirect && l.redirect.to && !ONL.following) { ONL.following = true; followTo(l.redirect.to); return; }
  if (!l || l.state === "ended") { toHome("La sala se ha cerrado."); return; }
  const seats = seatsOf(l);
  if (!seats[ONL.seat] && !ONL.following) { toHome("Has salido de la sala."); return; }
  if (!ONL.playing) { G.lobby = true; paint(makeLobbyOnly(ONL.seat)); }
}
function makeLobbyOnly(me) { const v = blankView("", me); v.lobby = lobbyView(me); v.online = ONL.code; return v; }
function onGuestView(str) {
  if (!ONL || ONL.role !== "guest" || !str) return;
  let d; try { d = JSON.parse(str); } catch (e) { return; }
  if (!d || !d.v || typeof d.v !== "object") return;
  ONL.playing = true;
  try { paint(d.v); } catch (e) { console.error(e); }
}
async function followTo(code) {
  const old = ONL; if (!old) return;
  try {
    const l = await NETIO.getLobby(code);
    const seat = Object.entries(seatsOf(l)).find(([, v]) => v.uid === NETIO.uid);
    if (!seat) { toHome("No se pudo entrar en la partida."); return; }
    stopOnline(); MODE = "solo";
    joinAsGuest(code, +seat[0]);
  } catch (e) { toHome("No se pudo entrar en la partida."); }
}

/* --- lado anfitrión --- */
function scheduleBroadcast() {
  if (!ONL || ONL.role !== "host" || ONL.bt || G.lobby) return;
  ONL.bt = setTimeout(() => { if (ONL) ONL.bt = 0; sendViews(); }, 120);
}
function sendViews() {
  if (!ONL || ONL.role !== "host" || G.lobby) return;
  for (const s of G.humans) {
    if (s === 0) continue;
    const str = JSON.stringify({ v: makeView(s) });
    if (ONL.last[s] === str) continue;
    ONL.last[s] = str;
    NETIO.putView(ONL.code, s, str).catch(() => {});
  }
}
function onAnswers(map) {
  if (!ONL || ONL.role !== "host") return;
  const m = norm(map);
  const first = !ONL.signInit; ONL.signInit = true;
  for (const k of Object.keys(m)) {
    const seat = +k, d = m[k];
    if (!d) continue;
    if (d.sign && d.sign.id && ONL.lastSign[seat] !== d.sign.id) {
      ONL.lastSign[seat] = d.sign.id;
      if (!first) { const k = String(d.sign.k); if (/^c\d+$/.test(k)) handleChat(seat, +k.slice(1)); else handleSign(seat, k); }
    }
    const p = G.prompts[seat];
    if (!p || d.id !== p.id || !p.options.some((o) => o.id === d.choice)) continue;
    finishPrompt(seat);
    G.remoteSel[seat] = Array.isArray(d.sel) ? [...new Set(d.sel.map(Number).filter((i) => i >= 0 && i < 4))] : [];
    if (p.amount) G.remoteAmt[seat] = Math.max(p.amount.min, Math.min(p.amount.max, Math.round(Number(d.amt)) || p.amount.def));
    render(); p.res(d.choice);
  }
}
function handleSign(seat, key) {
  const txt = SIGN_TXT[key];
  if (!txt || !ONL || G.lobby || !G.humans.includes(seat)) return;
  const partner = (seat + 2) % 4;
  if (!G.humans.includes(partner)) return;
  const now = Date.now();
  if (now - (ONL.signT[seat] || 0) < 2500) return;
  ONL.signT[seat] = now;
  const to = [partner]; let caught = false;
  if (Math.random() < CATCH) {
    const riv = [(seat + 1) % 4, (seat + 3) % 4].filter((s) => G.humans.includes(s));
    if (riv.length) { to.push(riv[Math.floor(Math.random() * riv.length)]); caught = true; }
  }
  const names = namesFor();
  G.signs.push({ id: `${now}.${seat}`, who: names[seat] || SEATN[seat], to, t: now, text: txt, caught });
  if (G.signs.length > 12) G.signs.shift();
  render();
}
function onHostLobby(l) {
  if (!ONL || ONL.role !== "host") return;
  ONL.lobby = l;
  const seats = seatsOf(l);
  if (G.lobby) {
    render();
    clearTimeout(ONL.auto);
    const n = Object.keys(seats).length;
    if (ONL.kind === "friends" && n >= 4) ONL.auto = setTimeout(startOnlineGame, AUTO_FULL_MS);
    if (ONL.searching) {
      NETIO.setOpen(ONL.code, { t: ONL.openT, free: 4 - n, reyes: REYES }).catch(() => {});
      if (n >= 4) ONL.auto = setTimeout(startOnlineGame, AUTO_FULL_MS);
      else if (n >= 2) ONL.auto = setTimeout(startOnlineGame, AUTO_IDLE_MS);
    }
  } else {
    for (const s of G.humans.slice()) if (s !== 0 && !seats[s]) replaceWithAI(s, true);
  }
}
async function startSearch() {
  if (!ONL || ONL.role !== "host" || ONL.searching) return;
  const seats = seatsOf(ONL.lobby);
  if (Object.keys(seats).length > 2) return;
  ONL.searching = true; ONL.openT = Date.now();
  try {
    await NETIO.setLobby(ONL.code, { state: "open" });
    await NETIO.setOpen(ONL.code, { t: ONL.openT, free: 4 - Object.keys(seats).length, reyes: REYES });
  } catch (e) { console.error(e); }
  ONL.unsubs.push(NETIO.watchOpen(onOpen));
  render();
}
async function stopSearch() {
  if (!ONL || ONL.role !== "host") return;
  ONL.searching = false; clearTimeout(ONL.auto);
  try { await NETIO.setLobby(ONL.code, { state: "lobby" }); await NETIO.setOpen(ONL.code, null); } catch (e) {}
  render();
}
async function onOpen(map) {
  if (!ONL || ONL.role !== "host" || !ONL.searching || ONL.merging || !G.lobby) return;
  const mine = ONL.code;
  const cands = Object.keys(map).filter((c) => c < mine && normReyes(map[c].reyes) === REYES && Date.now() - (map[c].t || 0) < 15 * 60 * 1000).sort((a, b) => (map[a].t || 0) - (map[b].t || 0));
  for (const c of cands) { if (await tryMerge(c)) return; }
}
async function tryMerge(T) {
  if (ONL.merging) return false;
  ONL.merging = true;
  try {
    const mySeats = seatsOf(ONL.lobby);
    const group = Object.entries(mySeats).map(([s, v]) => ({ seat: +s, uid: v.uid, name: v.name }));
    if (group.length < 1 || group.length > 2) return false;
    const tl = await NETIO.getLobby(T);
    if (!tl || tl.state !== "open" || normReyes(tl.reyes) !== REYES) return false;
    const ts = seatsOf(tl), free = [0, 1, 2, 3].filter((s) => !ts[s]);
    let want;
    if (group.length === 1) { const f = [2, 1, 3].find((s) => free.includes(s)); if (f === undefined) return false; want = [f]; }
    else { if (!(free.includes(1) && free.includes(3))) return false; want = [1, 3]; }
    const claimed = [];
    for (let i = 0; i < want.length; i++) {
      const ok = await NETIO.claimSeat(T, want[i], { uid: group[i].uid, name: group[i].name, by: NETIO.uid });
      if (!ok) { for (const c of claimed) await NETIO.freeSeat(T, c).catch(() => {}); return false; }
      claimed.push(want[i]);
    }
    const oldCode = ONL.code, myNewSeat = want[0];
    await NETIO.setLobby(oldCode, { state: "moving", redirect: { to: T } }).catch(() => {});
    await NETIO.setOpen(oldCode, null).catch(() => {});
    stopOnline();
    setTimeout(() => NETIO.removeRoom(oldCode).catch(() => {}), 6000);
    joinAsGuest(T, myNewSeat);
    return true;
  } catch (e) { console.error(e); return false; }
  finally { if (ONL) ONL.merging = false; }
}
function startOnlineGame() {
  if (!ONL || ONL.role !== "host" || !G.lobby) return;
  clearTimeout(ONL.auto);
  const seats = seatsOf(ONL.lobby);
  const humans = Object.keys(seats).map(Number).sort();
  if (!humans.includes(0)) humans.unshift(0);
  NETIO.setLobby(ONL.code, { state: "playing" }).catch(() => {});
  NETIO.setOpen(ONL.code, null).catch(() => {});
  ONL.searching = false; ONL.last = {};
  abortAll(); resetG(humans); G.lobby = false; G.timed = true;
  run();
}
function restartOnline() {
  const humans = G.humans.slice();
  ONL.last = {}; abortAll(); resetG(humans); G.lobby = false; G.timed = true; run();
}
function defaultChoice(p) {
  if (p.amount) return "back";
  const ids = p.options.map((o) => o.id);
  if (p.def && ids.includes(p.def)) return p.def;
  for (const k of ["paso", "no", "mus", "go", "next"]) if (ids.includes(k)) return k;
  return ids[0];
}
function replaceWithAI(seat, removed) {
  if (MODE !== "host" || !G.humans.includes(seat)) return;
  G.humans = G.humans.filter((s) => s !== seat);
  const p = finishPrompt(seat);
  if (p) { G.remoteSel[seat] = []; p.res(defaultChoice(p)); }
  if (!removed && NETIO) NETIO.freeSeat(ONL.code, seat).catch(() => {});
  render(); buildPlayers();
}
function lobbyButton(id) {
  if (id === "leave") return toHome();
  if (id === "share") return shareInvite();
  if (MODE !== "host") return;
  if (id === "start") return startOnlineGame();
  if (id === "search") return startSearch();
  if (id === "unsearch") return stopSearch();
}
function buildPlayers() {
  const box = $("players"), list = $("plist");
  const remote = MODE === "host" && !G.lobby ? G.humans.filter((s) => s !== 0) : [];
  box.hidden = !remote.length;
  const seats = seatsOf(ONL && ONL.lobby);
  list.innerHTML = remote.map((s) => `<div class="prow"><span>${esc(SEATN[s])} · ${esc(seats[s] ? seats[s].name : "")}</span><button class="btn alt" data-ai="${s}">Pasar a IA</button></div>`).join("");
}
$("plist").addEventListener("click", (e) => { const b = e.target.closest("button[data-ai]"); if (b) replaceWithAI(+b.dataset.ai, false); });

/* ---------- señas y temporizador ---------- */
function suggestSigns(h) {
  const own = h.filter(Boolean), out = [];
  const kings = own.filter((c) => rk(c) === 12).length, aces = own.filter((c) => rk(c) === 1).length;
  const p = own.length ? paresInfo(own) : null, j = own.length ? juegoInfo(own) : null;
  if (kings >= 3) out.push("r3"); else if (kings === 2) out.push("r2");
  if (aces >= 3) out.push("a3"); else if (aces === 2) out.push("a2");
  if (p) out.push(p.type === "duplex" ? "dup" : p.type === "medias" ? "med" : "par");
  if (j) out.push(j.total === 31 ? "j31" : j.total === 32 ? "j32" : "jue");
  if (!kings && !aces && !p && !j) out.push("cie");
  return out;
}
function openSigns() {
  if (!LASTV || !LASTV.canSign) return;
  const sug = suggestSigns(LASTV.hands[LASTV.me] || []);
  const btn = (k) => `<button class="btn alt sgn" data-k="${k}">${esc(SIGN_TXT[k])}</button>`;
  $("signList").innerHTML =
    (sug.length ? `<h3>Según tu mano</h3><div class="sgrid">${sug.map(btn).join("")}</div>` : "") +
    `<h3>Todas</h3><div class="sgrid">${SIGNS.map((s) => btn(s[0])).join("")}</div>`;
  $("signs").hidden = false;
}
function toast(t) {
  const el = $("toast"); el.textContent = t; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2200);
}
const CHAT_MS = 5000;
const CHATEXP = {};
const CHATS = [
  ["Saludos", ["¡Hola!", "Buena suerte", "Que gane el mejor", "Gracias", "¡Bien jugado!", "¡Olé!", "Muy buena, compi", "Perdona, compi", "¡Con calma!", "Jajaja"]],
  ["Jugada", ["No llevo nada", "Llevo pares", "Llevo juego", "Llevo pares y juego", "Echa mus", "Corta el mus", "Envida", "No quieras", "Déjame jugarla", "¡Vamos a por ellos!"]],
];
const CHAT_LIST = CHATS.flatMap((g) => g[1]);
function openChat() {
  if (!LASTV || !LASTV.canChat) return;
  let i = 0;
  $("chatList").innerHTML = CHATS.map(([t, list]) => `<h3>${esc(t)}</h3><div class="sgrid">${list.map((x) => `<button class="btn alt sgn" data-c="${i++}">${esc(x)}</button>`).join("")}</div>`).join("");
  $("chat").hidden = false;
}
function handleChat(seat, idx) {
  const text = CHAT_LIST[idx];
  if (!text || G.lobby || !G.humans.includes(seat)) return;
  const now = Date.now(), ct = ONL ? ONL.chatT : (handleChat.t = handleChat.t || {});
  if (now - (ct[seat] || 0) < 1500) return;
  ct[seat] = now;
  G.chats.push({ id: `${now}.${seat}`, seat, t: now, text });
  if (G.chats.length > 12) G.chats.shift();
  render();
}
function sendChat(idx) {
  $("chat").hidden = true;
  const now = Date.now();
  if (MODE !== "guest") handleChat(0, idx);
  else NETIO.putSign(ONL.code, ONL.seat, { id: `${now}.${Math.random().toString(36).slice(2, 6)}`, k: "c" + idx }).catch(() => {});
}
$("chatList").addEventListener("click", (e) => { const b = e.target.closest("button[data-c]"); if (b) sendChat(+b.dataset.c); });
$("closeChat").onclick = () => { $("chat").hidden = true; };
function sendSign(k) {
  if (!SIGN_TXT[k] || !ONL) return;
  const now = Date.now();
  if (now < SIGN_CD) { toast("Espera un momento para otra seña."); return; }
  SIGN_CD = now + 3000;
  $("signs").hidden = true;
  if (MODE === "host") handleSign(0, k);
  else NETIO.putSign(ONL.code, ONL.seat, { id: `${now}.${Math.random().toString(36).slice(2, 6)}`, k }).catch(() => {});
  toast("Seña enviada a tu compañero.");
}
$("signList").addEventListener("click", (e) => { const b = e.target.closest("button[data-k]"); if (b) sendSign(b.dataset.k); });
$("closeSigns").onclick = () => { $("signs").hidden = true; };
setInterval(() => {
  const V = LASTV; if (!V) return;
  const pr = V.prompt, bar = $("tbar");
  if (pr && pr.total > 0 && pr.id !== ANSWERED && bar && UNTIL[pr.id]) {
    const rem = Math.max(0, UNTIL[pr.id] - Date.now());
    bar.style.width = (rem / pr.total * 100) + "%";
    $("tnum").textContent = Math.ceil(rem / 1000) + " s";
    $("timer").classList.toggle("low", rem < 4000);
  }
  if (V.next && $("nbar")) {
    const rem = Math.max(0, (UNTIL["n" + V.next.id] || 0) - Date.now());
    $("nbar").style.width = (rem / V.next.total * 100) + "%";
    $("nnum").textContent = "Siguiente mano en " + Math.ceil(rem / 1000) + " s";
  }
  const now = Date.now();
  if ((V.signs || []).some((s) => SIGNEXP[s.id] && SIGNEXP[s.id] <= now) && document.querySelector(".sign")) paint(V);
  else if ((V.chats || []).some((c) => CHATEXP[c.id] && CHATEXP[c.id] <= now) && document.querySelector(".chatb")) paint(V);
}, 200);

/* ---------- arranque ---------- */
$("helpBtn").onclick = () => { buildPlayers(); $("help").hidden = false; };
$("closeHelp").onclick = () => { $("help").hidden = true; };
$("toHome").onclick = () => toHome();
$("hAI").onclick = playAI;
$("hPair").onclick = createPair;
$("hQuick").onclick = quickMatch;
$("hFriends").onclick = createFriends;
$("hJoin").onclick = joinByCode;
$("leaveOver").onclick = () => toHome();
$("again").onclick = () => { if (MODE === "host") restartOnline(); else playAI(); };
window.addEventListener("unhandledrejection", (e) => { if (e.reason === ABORT) e.preventDefault(); });
/* ---------- bienvenida: iniciar sesión y elegir nombre ---------- */
let SIGNED = "";   // "google" | "guest" | "" (aún no ha entrado)
try { MYNAME = localStorage.getItem("mus-nick") || ""; SIGNED = localStorage.getItem("mus-entrada") || ""; } catch (e) {}
if (!SIGNED) MYNAME = "";
function saveNick(v) { try { localStorage.setItem("mus-nick", v); } catch (e) {} }
const welcomeMsg = (t) => { $("welcomeMsg").textContent = t || ""; };
function paintWelcome() {
  const g = SIGNED === "google";
  $("wGoogle").classList.toggle("ok", g);
  $("wGoogleTxt").textContent = g ? "Sesión iniciada con Google ✓" : "Iniciar sesión con Google";
  $("wGuest").textContent = g ? "Cerrar sesión" : "Seguir sin cuenta";
}
function showWelcome(msg) {
  $("home").hidden = true; $("help").hidden = true; $("over").hidden = true;
  $("welcome").hidden = false; $("nick").value = MYNAME; paintWelcome(); welcomeMsg(msg);
  // Carga la conexión ya, para que la ventana de Google se abra al instante al pulsar.
  if (!NETIO) ensureNet(() => {}).catch(() => {});
}
function enter(how) {
  const name = cleanName($("nick").value);
  if (!name) { welcomeMsg("Escribe el nombre que verán los demás."); $("nick").focus(); return; }
  MYNAME = name; saveNick(name); SIGNED = how;
  try { localStorage.setItem("mus-entrada", how); } catch (e) {}
  showHome(urlCode ? `Te han invitado a la sala ${urlCode.toUpperCase()}. Pulsa «Unirme».` : "");
}
$("wGoogle").onclick = async () => {
  if (SIGNED === "google") return;
  welcomeMsg("Abriendo Google…");
  const n = await ensureNet(welcomeMsg); if (!n) return;
  try {
    const u = await n.signInGoogle();
    SIGNED = "google"; try { localStorage.setItem("mus-entrada", "google"); } catch (e) {}
    if (!cleanName($("nick").value)) $("nick").value = cleanName((u.name || "").split(" ")[0]);
    paintWelcome(); welcomeMsg("¡Listo! Revisa tu nombre y pulsa «Entrar».");
  } catch (e) {
    console.error(e);
    const c = String(e && e.code);
    welcomeMsg(c.includes("popup-closed") || c.includes("cancelled") ? "Has cerrado la ventana de Google. Inténtalo de nuevo."
      : c.includes("operation-not-allowed") ? "El inicio con Google aún no está activado. Puedes seguir sin cuenta."
      : "No se pudo iniciar sesión con Google. Puedes seguir sin cuenta.");
  }
};
$("wGo").onclick = () => enter(SIGNED === "google" ? "google" : "guest");
$("wGuest").onclick = async () => {
  if (SIGNED === "google") {
    try { const n = await ensureNet(welcomeMsg); if (n) await n.signOut(); } catch (e) {}
    SIGNED = ""; try { localStorage.removeItem("mus-entrada"); } catch (e) {}
    paintWelcome(); welcomeMsg("Sesión cerrada."); return;
  }
  enter("guest");
};
$("nick").addEventListener("keydown", (e) => { if (e.key === "Enter") $("wGo").click(); });
$("hProfile").onclick = () => showWelcome();
function setReyes(r) {
  r = normReyes(r);
  if (r === REYES) return;
  REYES = r;
  const li = $("ruleReyes");
  if (li) li.textContent = r === 8
    ? "Se juega con 8 reyes: los 3 valen como reyes y los 2 como ases. Rey, caballo y sota valen 10; el resto, su número; el as, 1."
    : "Se juega con 4 reyes: cada carta vale lo que es (el 3 es un 3 y el 2 es un 2). Rey, caballo y sota valen 10; el resto, su número; el as, 1.";
}
function paintReyesPick() {
  document.querySelectorAll("#hReyes button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.r === PREF_REYES)));
}
try { PREF_REYES = normReyes(localStorage.getItem("mus-reyes") || 8); } catch (e) {}
REYES = 0; setReyes(PREF_REYES); paintReyesPick();
$("hReyes").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-r]"); if (!b) return;
  PREF_REYES = normReyes(b.dataset.r); setReyes(PREF_REYES); paintReyesPick();
  try { localStorage.setItem("mus-reyes", String(PREF_REYES)); } catch (e) {}
});
const urlCode = (params.get("sala") || "").toLowerCase().replace(/[^a-z0-9]/g, "");
if (urlCode) $("hCode").value = urlCode;
document.querySelectorAll(".suitrow").forEach((el) => { el.innerHTML = SUITS.map((x, i) => `<span style="--su:var(--${["oro", "copa", "espada", "basto"][i]})">${SUIT_SVG[x]}</span>`).join(""); });
paint(blankView("", 0));
showHome(urlCode ? `Te han invitado a la sala ${urlCode.toUpperCase()}. Pulsa «Unirme».` : "");

if (FAKE) window.__cardHTML = cardHTML; // solo para pruebas
