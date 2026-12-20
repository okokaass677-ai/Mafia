const ROLE = {doctor:'طبيب', nurse:'ممرض', mafia:'مافيا', citizen:'مواطن'};
const DESC = {
  doctor:'تحمي شخصًا واحدًا كل ليلة، ويمكنك حماية نفسك.',
  nurse:'عندما يموت الطبيب، تملك حماية واحدة فقط تُستخدم في ليلة واحدة.',
  mafia:'تقتل شخصًا كل ليلة. اخدع الجميع حتى يتساوى عددك مع عدد من بقي.',
  citizen:'لا تملك قدرة ليلية. صوتك في النهار هو سلاحك الوحيد.'
};
const NAMES = ['أحمد','سارة','خالد','ليلى','عمر'];
const $ = s => document.querySelector(s);
const rnd = a => a[Math.floor(Math.random() * a.length)];
let G;
// ===== الصوت =====
let AC, sfxOn = true, voiceOn = true;
function tone(f, d, type = 'sine', v = .15, t0 = 0, f2) {
  if (!sfxOn) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime + t0, o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d);
  } catch (e) {}
}
const seq = (fs, type, v, gap) => fs.forEach((f, i) => tone(f, .5, type, v, i * gap));
const SFX = {
  night: () => { tone(110, 1.6, 'sine', .22); tone(82, 2, 'triangle', .12, .25); },
  kill: () => tone(240, .9, 'sawtooth', .14, 0, 50),
  save: () => seq([392, 523, 659], 'sine', .13, .12),
  vote: () => { tone(300, .12, 'square', .07); tone(300, .12, 'square', .07, .18); },
  pick: () => tone(660, .07, 'sine', .1),
  win: () => seq([523, 659, 784, 1047], 'triangle', .14, .14),
  lose: () => seq([392, 311, 247, 196], 'sawtooth', .09, .22)
};
function say(t) {
  if (!voiceOn) return;
  t = t.replace(/<[^>]+>/g, ' ');
  try {
    const tts = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.TextToSpeech;
    if (tts) { tts.stop(); tts.speak({text:t, lang:'ar-SA', rate:.95}); return; }
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t); u.lang = 'ar-SA'; u.rate = .95;
    speechSynthesis.speak(u);
  } catch (e) {}
}
$('#sfxBtn').onclick = e => { sfxOn = !sfxOn; e.target.textContent = 'المؤثرات: ' + (sfxOn ? 'تعمل' : 'متوقفة'); };
$('#voiceBtn').onclick = e => {
  voiceOn = !voiceOn; e.target.textContent = 'الراوي: ' + (voiceOn ? 'يعمل' : 'متوقف');
  if (!voiceOn) { try { speechSynthesis.cancel(); } catch (x) {} }
};

const alive = () => G.players.filter(p => p.alive);
const me = () => G.players[0];
const roleOf = r => G.players.find(p => p.role === r);
const nm = i => G.players[i].name;

function newGame() {
  const roles = ['doctor','nurse','mafia','citizen','citizen','citizen'].sort(() => Math.random() - .5);
  G = {players:['أنت', ...NAMES].map((n, i) => ({id:i, name:n, role:roles[i], alive:true})),
       night:0, nurseUsed:false, over:false, log:[], pick:null, can:null};
  ui('دورك: ' + ROLE[me().role],
     DESC[me().role] + '<br>اللاعبون ستة: طبيب، ممرض، مافيا، وثلاثة مواطنين. الباقون يلعبهم الكمبيوتر.',
     [{label:'ابدأ الليلة الأولى', fn:startNight}], true);
}

function ui(title, text, btns, dark) { G.ui = {title, text, btns}; G.dark = dark; renderAll(); say(title + '. ' + text); }

function renderAll() {
  document.body.className = G.dark ? 'night' : 'day';
  const {title, text, btns} = G.ui;
  $('#title').textContent = title;
  $('#text').innerHTML = text;
  $('#acts').innerHTML = btns.map((b, i) =>
    `<button data-i="${i}" class="${b.ghost ? 'ghost' : ''}" ${b.pick && G.pick === null ? 'disabled' : ''}>${b.label}</button>`).join('');
  $('#seats').innerHTML = G.players.map(p => {
    const show = p.id === 0 || !p.alive || G.over;
    const cls = ['seat', p.alive ? '' : 'dead', G.pick === p.id ? 'sel' : '', G.can && G.can(p) ? 'can' : ''].join(' ');
    return `<button class="${cls}" data-id="${p.id}"><span class="av">${p.id === 0 ? '★' : p.name[0]}</span><b>${p.name}</b>` +
      `<small>${show ? ROLE[p.role] : 'حيّ'}</small>${p.alive ? '' : '<em>خرج</em>'}</button>`;
  }).join('');
  $('#log').innerHTML = G.log.slice().reverse().map(l => `<li>${l}</li>`).join('');
}

$('#acts').onclick = e => {
  const b = e.target.closest('button');
  if (b && !b.disabled) G.ui.btns[b.dataset.i].fn();
};
$('#seats').onclick = e => {
  const s = e.target.closest('.seat');
  if (!s || !G.can) return;
  const p = G.players[s.dataset.id];
  if (G.can(p)) { G.pick = p.id; SFX.pick(); renderAll(); }
};

function nurseReady() { return !roleOf('doctor').alive && roleOf('nurse').alive && !G.nurseUsed; }

function startNight() {
  G.night++; G.pick = null; G.can = null; SFX.night();
  const m = me(), t = 'الليلة ' + G.night;
  if (m.alive && m.role === 'mafia') {
    G.can = p => p.alive && p.id !== 0;
    ui(t, 'اختر من تريد قتله.', [{label:'نفّذ', pick:1, fn:() => endNight(G.pick)}], true);
  } else if (m.alive && m.role === 'doctor') {
    G.can = p => p.alive;
    ui(t, 'اختر من تحميه الليلة. يمكنك اختيار نفسك.', [{label:'احمِ المحدد', pick:1, fn:() => endNight(G.pick)}], true);
  } else if (m.alive && m.role === 'nurse' && nurseReady()) {
    G.can = p => p.alive;
    ui(t, 'مات الطبيب. لديك حماية واحدة لليلة واحدة فقط. استخدمها الآن أو احتفظ بها لليلة أخرى.',
       [{label:'احمِ المحدد', pick:1, fn:() => endNight(G.pick)},
        {label:'احتفظ بالحماية', ghost:1, fn:() => endNight(null)}], true);
  } else {
    const txt = !m.alive ? 'أنت خارج اللعبة، تابع ما يحدث.'
      : m.role === 'nurse' ? 'الطبيب ما زال حيًا، فلا حماية لديك بعد.'
      : 'لا قدرة ليلية لديك. انتظر الصباح.';
    ui(t, txt, [{label:'انتظر الصباح', fn:() => endNight(null)}], true);
  }
}

function endNight(c) {
  const d = roleOf('doctor'), n = roleOf('nurse'), mf = roleOf('mafia'), al = alive();
  const ready = nurseReady();
  const kill = mf.id === 0 ? c : rnd(al.filter(p => p.id !== mf.id)).id;
  const doc = !d.alive ? null : d.id === 0 ? c : rnd(al).id;
  let nur = null;
  if (ready) {
    if (n.id === 0) nur = c; else if (Math.random() < .5) nur = rnd(al).id;
    if (nur !== null) G.nurseUsed = true;
  }
  const saved = kill === doc || kill === nur;
  const v = G.players[kill];
  let msg;
  if (saved) {
    msg = 'مرّت الليلة بلا قتلى.';
    if ((d.id === 0 && doc === kill) || (n.id === 0 && nur === kill)) msg += ` حمايتك أنقذت ${nm(kill)}.`;
    if (mf.id === 0) msg += ' فشلت محاولتك، فقد حُميت الضحية.';
  } else {
    v.alive = false;
    msg = v.id === 0 ? `قتلتك المافيا. كنت ${ROLE[v.role]}.` : `وُجد ${v.name} مقتولًا. كان ${ROLE[v.role]}.`;
  }
  saved ? SFX.save() : SFX.kill();
  G.log.push(`الليلة ${G.night}: ${msg}`);
  const w = over();
  if (w) return endGame(w, msg);
  G.pick = null; G.can = null;
  ui('صباح اليوم ' + G.night, msg, [{label:'ابدأ النقاش والتصويت', fn:startVote}], false);
}

function startVote() {
  G.pick = null; G.votes = {};
  const acc = {}, lines = [];
  alive().filter(p => p.id !== 0).sort(() => Math.random() - .5).forEach(b => {
    const cand = alive().filter(p => p.id !== b.id);
    let t = rnd(cand).id;
    if (Math.random() < .4) {
      const ranked = cand.filter(p => acc[p.id]).sort((x, y) => acc[y.id] - acc[x.id]);
      if (ranked.length) t = ranked[0].id;
    }
    acc[t] = (acc[t] || 0) + 1;
    G.votes[b.id] = t;
    lines.push(`${b.name}: أشك في ${nm(t)}.`);
  });
  const txt = lines.join('<br>');
  if (me().alive) {
    G.can = p => p.alive && p.id !== 0;
    ui('التصويت', txt + '<br><b>اختر من تصوّت ضده.</b>', [{label:'صوّت', pick:1, fn:() => tally(G.pick)}], false);
  } else {
    G.can = null;
    ui('التصويت', txt, [{label:'شاهد النتيجة', fn:() => tally(null)}], false);
  }
}

function tally(h) {
  const votes = {...G.votes};
  if (h !== null) votes[0] = h;
  const count = {};
  Object.values(votes).forEach(t => count[t] = (count[t] || 0) + 1);
  const max = Math.max(...Object.values(count));
  const top = Object.keys(count).filter(k => count[k] === max);
  const rows = Object.entries(count).sort((a, b) => b[1] - a[1]).map(([i, k]) => `${nm(i)}: ${k}`).join('، ');
  let msg = 'الأصوات: ' + rows + '.<br>';
  if (top.length > 1) msg += 'تعادل في الأصوات، لا أحد يُقصى.';
  else {
    const v = G.players[top[0]];
    v.alive = false;
    msg += v.id === 0 ? `أُقصيت من المدينة. كنت ${ROLE[v.role]}.` : `أُقصي ${v.name}. كان ${ROLE[v.role]}.`;
  }
  SFX.vote();
  G.log.push(`نهار ${G.night}: ${msg.replace('<br>', ' ')}`);
  const w = over();
  if (w) return endGame(w, msg);
  G.pick = null; G.can = null;
  ui('نتيجة التصويت', msg, [{label:'الليلة التالية', fn:startNight}], false);
}

function over() {
  const a = alive(), mf = a.filter(p => p.role === 'mafia').length;
  return mf === 0 ? 'citizens' : mf >= a.length - mf ? 'mafia' : null;
}

function endGame(w, msg) {
  G.over = true; G.can = null; G.pick = null;
  const mine = me().role === 'mafia' ? 'mafia' : 'citizens';
  const end = w === 'citizens' ? 'أُقصيت المافيا وانتصرت المدينة.' : 'سيطرت المافيا على المدينة.';
  G.log.push(end);
  w === mine ? SFX.win() : SFX.lose();
  ui(w === mine ? 'فزت' : 'خسرت', msg + '<br>' + end, [{label:'لعبة جديدة', fn:newGame}], w === 'mafia');
}

newGame();
