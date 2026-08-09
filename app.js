// app.js — La vie en français application
(function(){
  var store = window.LVF_STORE;
  var srs = window.LVF_SRS;
  var audio = window.LVF_AUDIO;
  var ai = window.LVF_AI;
  var PHASES = window.LVF_PHASES.slice().sort(function(a,b){ return a.num - b.num; });
  var MOODS = window.LVF_MOODS;
  var DAYS = [];
  PHASES.forEach(function(p){ p.days.forEach(function(d){ d.phase = p; DAYS.push(d); }); });
  DAYS.sort(function(a,b){ return a.d - b.d; });

  var COLORS = { mustard:"var(--mustard)", leaf:"var(--leaf)", coral:"var(--coral)", cobalt:"var(--cobalt)" };
  var LEVELS = [
    {min:0, name:"Débutant(e)"}, {min:150, name:"Apprenti(e)"}, {min:400, name:"Habitué(e)"},
    {min:800, name:"Confiant(e)"}, {min:1400, name:"Conversationnel(le)"}, {min:2200, name:"Ambassadeur(rice)"}
  ];
  var SPEAKER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';

  var view = "dashboard";     // dashboard | journey | lesson | review | phrases | settings
  var currentDay = null;
  var lessonStep = 0;
  var $app = document.getElementById("app");

  /* ---------- helpers ---------- */
  function esc(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function el(html){ var t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; }
  function shuffle(a){ for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
  function levelFor(xp){ var c=LEVELS[0]; LEVELS.forEach(function(l){ if(xp>=l.min) c=l; }); return c; }
  function nextLevel(xp){ for(var i=0;i<LEVELS.length;i++){ if(xp<LEVELS[i].min) return LEVELS[i]; } return null; }
  function nextDayNum(){ for(var i=1;i<=60;i++){ if(store.state.completedDays.indexOf(i)===-1) return i; } return 60; }
  function dayByNum(n){ return DAYS[n-1]; }
  function isUnlocked(n){ return n <= nextDayNum(); }
  function speakBtn(text, cls){
    var b = el('<button class="'+(cls||"icon-btn")+'" aria-label="Écouter" type="button">'+SPEAKER_SVG+'</button>');
    b.addEventListener("click", function(e){ e.stopPropagation(); audio.speak(text); });
    return b;
  }
  var toastTimer = null;
  function toast(msg){
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ t.hidden = true; }, 3200);
  }
  function award(key, amount, label){
    var before = levelFor(store.state.xp).name;
    var got = store.awardOnce(key, amount);
    if(got > 0){
      var after = levelFor(store.state.xp).name;
      toast("+" + got + " XP" + (label ? " — " + label : ""));
      if(after !== before) setTimeout(function(){ toast("Niveau supérieur ! Vous êtes " + after + " 🎉"); }, 1800);
    }
    renderStats();
  }

  // Shared chrome for every AI touchpoint (vocab examples, grammar Q&A, speaking
  // feedback, and reused by the dedicated Assistant IA tab for its "off" state).
  // opts: { label, placeholder (optional — shows a textarea when present), buildMessages(inputVal) }
  function aiAction(opts){
    var wrap = el('<div class="ai-panel"></div>');
    if(!ai.enabled()){
      var hint = el('<div class="ai-hint"><p>Activez l’Assistant IA dans Réglages pour obtenir des suggestions.</p></div>');
      var gobtn = el('<button class="btn btn--sm" type="button">Ouvrir les réglages</button>');
      gobtn.addEventListener("click", function(){ go("settings"); });
      hint.appendChild(gobtn);
      wrap.appendChild(hint);
      return wrap;
    }
    var input = null;
    if(opts.placeholder){
      input = el('<textarea class="ai-input" placeholder="'+esc(opts.placeholder)+'" rows="2"></textarea>');
      wrap.appendChild(input);
    }
    var row = el('<div class="ai-action-row"></div>');
    var btn = el('<button class="btn btn--sm" type="button">'+esc(opts.label)+'</button>');
    var out = el('<div class="ai-response" hidden></div>');
    row.appendChild(btn);
    wrap.appendChild(row);
    wrap.appendChild(out);
    btn.addEventListener("click", function(){
      var val = input ? input.value.trim() : "";
      if(input && !val) return;
      btn.disabled = true;
      var origLabel = btn.textContent;
      btn.textContent = "L’IA réfléchit…";
      out.hidden = true; out.className = "ai-response";
      ai.chat(opts.buildMessages(val)).then(function(reply){
        out.textContent = reply;
        out.hidden = false;
      }).catch(function(err){
        out.textContent = err.message || "Erreur inconnue.";
        out.className = "ai-response ai-error";
        out.hidden = false;
        toast("IA indisponible");
      }).finally(function(){
        btn.disabled = false;
        btn.textContent = origLabel;
      });
    });
    return wrap;
  }

  /* ---------- chrome: stats + nav ---------- */
  function renderStats(){
    var s = store.state;
    var lvl = levelFor(s.xp), nxt = nextLevel(s.xp);
    var due = srs.dueCards().length;
    document.getElementById("stat-day").textContent = nextDayNum();
    document.getElementById("stat-streak").textContent = s.streak;
    document.getElementById("stat-xp").textContent = s.xp;
    document.getElementById("stat-level").textContent = lvl.name;
    document.getElementById("stat-due").textContent = due;
    var flame = document.getElementById("flame");
    flame.textContent = s.streak >= 3 ? "🔥" : "✦";
    flame.style.filter = s.streak >= 3 ? "none" : "grayscale(1) opacity(0.5)";
    var fill = document.getElementById("level-fill"), lbl = document.getElementById("level-next");
    if(nxt){
      fill.style.width = Math.round(((s.xp - lvl.min) / (nxt.min - lvl.min)) * 100) + "%";
      lbl.textContent = (nxt.min - s.xp) + " XP avant " + nxt.name;
    } else { fill.style.width = "100%"; lbl.textContent = "Niveau maximum !"; }
  }

  function renderNav(){
    var tabs = [["dashboard","Aujourd'hui"],["journey","Le parcours"],["review","Révisions"],["phrases","Phrases du jour"],["ai","Assistant IA"],["settings","Réglages"]];
    var nav = document.getElementById("app-nav");
    nav.innerHTML = "";
    tabs.forEach(function(t){
      var b = el('<button class="tab'+((view===t[0]||(view==="lesson"&&t[0]==="journey"))?" tab--active":"")+'" type="button">'+t[1]+'</button>');
      if(t[0]==="review"){
        var n = srs.dueCards().length;
        if(n > 0) b.textContent = "Révisions (" + n + ")";
      }
      b.addEventListener("click", function(){ go(t[0]); });
      nav.appendChild(b);
    });
  }

  function go(v, day){
    view = v;
    if(v === "lesson"){ currentDay = day; lessonStep = 0; }
    audio.stop();
    render();
    window.scrollTo({top: 0, behavior: "smooth"});
  }

  /* ---------- dashboard ---------- */
  function renderDashboard(){
    var n = nextDayNum();
    var day = dayByNum(n);
    var due = srs.dueCards().length;
    var done = store.state.completedDays.length;
    var wrap = el('<div></div>');

    var hero = el('<div class="lesson-card" style="--phase-color:'+COLORS[day.phase.color]+';">'+
      '<p class="lesson-eyebrow">Jour '+day.d+' · '+esc(day.phase.name)+'</p>'+
      '<h2 class="lesson-title">'+esc(day.t)+'</h2>'+
      '<p class="lesson-sub">'+esc(day.sub)+'</p>'+
      '<div style="display:flex;gap:10px;margin-top:1.4rem;flex-wrap:wrap;"></div></div>');
    var btnRow = hero.querySelector("div");
    var start = el('<button class="btn btn--primary" type="button">Commencer la leçon du jour</button>');
    start.addEventListener("click", function(){ go("lesson", day.d); });
    btnRow.appendChild(start);
    if(due > 0){
      var rev = el('<button class="btn" type="button">Réviser '+due+' carte'+(due>1?'s':'')+'</button>');
      rev.addEventListener("click", function(){ go("review"); });
      btnRow.appendChild(rev);
    }
    wrap.appendChild(hero);

    if(done > 0){
      var st = srs.stats();
      wrap.appendChild(el('<p class="section-hint" style="margin-top:1.4rem;">'+done+' jour'+(done>1?'s':'')+' terminé'+(done>1?'s':'')+' sur 60 · '+st.total+' mots rencontrés · '+st.mastered+' maîtrisés. Continuez — la régularité fait tout.</p>'));
    } else {
      wrap.appendChild(el('<p class="section-hint" style="margin-top:1.4rem;">Bienvenue ! Chaque leçon prend 45-60 minutes : révision, vocabulaire, grammaire, dialogue, quiz et expression orale. Commencez par le jour 1.</p>'));
    }
    return wrap;
  }

  /* ---------- journey ---------- */
  function renderJourney(){
    var wrap = el('<div><h2 style="margin-bottom:6px;">Le parcours</h2><p class="section-hint">Quatre quartiers de français, quinze jours chacun. Les leçons se débloquent dans l’ordre.</p><div class="phases"></div></div>');
    var grid = wrap.querySelector(".phases");
    PHASES.forEach(function(p){
      var doneCount = p.days.filter(function(d){ return store.state.completedDays.indexOf(d.d) > -1; }).length;
      var card = el('<div class="phase-card" style="--phase-color:'+COLORS[p.color]+';">'+
        '<p class="phase-eyebrow">Quartier '+p.num+'</p>'+
        '<p class="phase-name">'+esc(p.name)+'</p>'+
        '<p class="phase-range">Jours '+p.range[0]+'-'+p.range[1]+' · '+doneCount+'/15 terminés</p>'+
        '<div class="dots"></div></div>');
      var dots = card.querySelector(".dots");
      p.days.forEach(function(day){
        var isDone = store.state.completedDays.indexOf(day.d) > -1;
        var isCurrent = day.d === nextDayNum();
        var unlocked = isUnlocked(day.d);
        var b = el('<button class="dot'+(isDone?" dot--done":"")+(isCurrent?" dot--current":"")+(!unlocked?" dot--locked":"")+'" type="button" title="Jour '+day.d+' — '+esc(day.t)+'" aria-label="Jour '+day.d+' : '+esc(day.t)+(isDone?", terminé":(unlocked?"":", verrouillé"))+'">'+day.d+'</button>');
        if(unlocked) b.addEventListener("click", function(){ go("lesson", day.d); });
        dots.appendChild(b);
      });
      grid.appendChild(card);
    });
    return wrap;
  }

  /* ---------- lesson (7 steps) ---------- */
  var STEPS = ["Échauffement","Vocabulaire","Grammaire","Dialogue","Quiz","Expression","Terminé"];

  function renderLesson(){
    var day = dayByNum(currentDay);
    var color = COLORS[day.phase.color];
    var isDone = store.state.completedDays.indexOf(day.d) > -1;
    var card = el('<div class="lesson-card" style="--phase-color:'+color+';">'+
      '<div class="lesson-head"><div>'+
      '<p class="lesson-eyebrow">Jour '+day.d+' · '+esc(day.phase.name)+'</p>'+
      '<h2 class="lesson-title">'+esc(day.t)+'</h2>'+
      '<p class="lesson-sub">'+esc(day.sub)+'</p></div>'+
      (isDone?'<span class="btn btn--done" aria-label="Leçon terminée">Terminé ✓</span>':'')+
      '</div><div class="lesson-steps"></div><div class="lesson-body"></div><div class="lesson-foot"></div></div>');

    var pills = card.querySelector(".lesson-steps");
    STEPS.forEach(function(s, i){
      pills.appendChild(el('<span class="step-pill'+(i===lessonStep?" step-pill--active":(i<lessonStep?" step-pill--done":""))+'">'+(i<lessonStep?"✓ ":"")+s+'</span>'));
    });

    var body = card.querySelector(".lesson-body");
    var foot = card.querySelector(".lesson-foot");
    var renderers = [stepWarmup, stepVocab, stepGrammar, stepDialogue, stepQuiz, stepSpeaking, stepDone];
    renderers[lessonStep](day, body, foot);

    // shared navigation
    var back = el('<button class="btn btn--ghost" type="button">← Retour au parcours</button>');
    back.addEventListener("click", function(){ go("journey"); });
    foot.insertBefore(back, foot.firstChild);
    return card;
  }

  function nextStepBtn(label){
    var b = el('<button class="btn btn--primary" type="button">'+(label||"Continuer →")+'</button>');
    b.addEventListener("click", function(){ lessonStep++; audio.stop(); render(); window.scrollTo({top:0,behavior:"smooth"}); });
    return b;
  }

  // Step 0 — warm-up: review due cards (max 6) or skip if none
  function stepWarmup(day, body, foot){
    var due = srs.dueCards().slice(0, 6);
    body.appendChild(el('<h3 class="step-title">Échauffement</h3>'));
    if(day.d === 1 || due.length === 0){
      body.appendChild(el('<p class="step-hint">'+(day.d===1?"Première leçon — pas encore de révisions. C’est parti !":"Rien à réviser pour l’instant. En route !")+'</p>'));
      foot.appendChild(nextStepBtn("Commencer →"));
      return;
    }
    body.appendChild(el('<p class="step-hint">Avant d’apprendre du neuf, réactivez l’ancien : '+due.length+' carte'+(due.length>1?'s':'')+' à revoir. Pensez à la réponse, retournez, notez-vous honnêtement.</p>'));
    var idx = 0;
    var host = el('<div></div>');
    body.appendChild(host);
    function show(){
      host.innerHTML = "";
      if(idx >= due.length){
        host.appendChild(el('<p class="step-hint" style="margin-top:1rem;">Échauffement terminé — bravo !</p>'));
        award("day-"+day.d+"-warmup", 10, "échauffement");
        return;
      }
      var c = due[idx];
      var flipped = false;
      var fc = el('<div class="review-card"><p class="review-count">'+(idx+1)+' / '+due.length+'</p><p class="review-fr">'+esc(c.fr)+'</p><p class="review-en" hidden>'+esc(c.en)+'</p><div class="grade-row"></div></div>');
      var en = fc.querySelector(".review-en");
      var row = fc.querySelector(".grade-row");
      var flip = el('<button class="btn" type="button">Voir la réponse</button>');
      flip.addEventListener("click", function(){
        en.hidden = false; flip.remove();
        [["again","Encore","grade-btn--again"],["hard","Difficile","grade-btn--hard"],["good","Bien","grade-btn--good"],["easy","Facile","grade-btn--easy"]].forEach(function(g){
          var gb = el('<button class="grade-btn '+g[2]+'" type="button">'+g[1]+'</button>');
          gb.addEventListener("click", function(){ srs.grade(c, g[0]); idx++; show(); renderNav(); renderStats(); });
          row.appendChild(gb);
        });
      });
      row.appendChild(flip);
      fc.insertBefore(speakBtn(c.fr), fc.querySelector(".review-fr"));
      host.appendChild(fc);
    }
    show();
    foot.appendChild(nextStepBtn());
  }

  // Step 1 — vocabulary flashcards
  function stepVocab(day, body, foot){
    body.appendChild(el('<h3 class="step-title">Vocabulaire du jour</h3>'));
    body.appendChild(el('<p class="step-hint">Touchez une carte pour la retourner, le haut-parleur pour l’écouter. Répétez chaque mot à voix haute — vos muscles apprennent aussi.</p>'));
    var grid = el('<div class="flashcards"></div>');
    day.vocab.forEach(function(pair){
      var flipped = false;
      var c = el('<button class="flashcard" type="button"></button>');
      function paint(){
        c.innerHTML = '<span class="listen-inline">'+SPEAKER_SVG+'</span><p class="flashcard-fr">'+esc(flipped?pair[1]:pair[0])+'</p><p class="flashcard-hint">'+(flipped?"retourner":"voir la traduction")+'</p>';
        c.querySelector(".listen-inline").addEventListener("click", function(e){ e.stopPropagation(); audio.speak(pair[0]); });
      }
      c.addEventListener("click", function(){ flipped = !flipped; paint(); });
      paint();
      grid.appendChild(c);
    });
    body.appendChild(grid);
    var listenAll = el('<button class="btn btn--sm" type="button" style="margin-top:14px;">Tout écouter</button>');
    listenAll.addEventListener("click", function(){ audio.speakLines(day.vocab.map(function(p){ return p[0]; })); });
    body.appendChild(listenAll);
    body.appendChild(aiAction({
      label: "💡 Plus d’exemples (IA)",
      buildMessages: function(){
        return [
          {role:"system", content:"Tu es un tuteur de français patient. Réponds uniquement avec des phrases d’exemple simples, une par ligne, au format « Phrase française — traduction anglaise ». Pas d’introduction, pas de conclusion."},
          {role:"user", content:"Génère 3 phrases d’exemple supplémentaires utilisant ce vocabulaire du jour : " + day.vocab.map(function(p){ return p[0]; }).join(", ") + "."}
        ];
      }
    }));
    foot.appendChild(nextStepBtn());
  }

  // Step 2 — grammar
  function stepGrammar(day, body, foot){
    body.appendChild(el('<h3 class="step-title">'+esc(day.grammar.title)+'</h3>'));
    body.appendChild(el('<p class="grammar-explain">'+esc(day.grammar.explain)+'</p>'));
    body.appendChild(el('<p class="label">Exemples — écoutez et répétez</p>'));
    day.grammar.examples.forEach(function(ex){
      var row = el('<div class="example-row"><div><p class="example-fr">'+esc(ex[0])+'</p><p class="example-en">'+esc(ex[1])+'</p></div></div>');
      row.appendChild(speakBtn(ex[0]));
      body.appendChild(row);
    });
    body.appendChild(aiAction({
      label: "Demander à l’IA",
      placeholder: "Posez une question sur cette règle de grammaire…",
      buildMessages: function(q){
        return [
          {role:"system", content:"Tu es un tuteur de français qui explique la grammaire simplement, en français avec des clarifications en anglais si utile. Sois concis."},
          {role:"user", content:"Règle du jour : « " + day.grammar.title + " ». Explication : " + day.grammar.explain + "\n\nQuestion de l’apprenant : " + q}
        ];
      }
    }));
    foot.appendChild(nextStepBtn());
  }

  // Step 3 — dialogue
  function stepDialogue(day, body, foot){
    body.appendChild(el('<h3 class="step-title">Dialogue</h3>'));
    body.appendChild(el('<p class="dialogue-context">'+esc(day.dialogue.context)+'</p>'));
    body.appendChild(el('<p class="step-hint">Écoutez d’abord sans lire les traductions. Puis affichez-les, réécoutez, et lisez le dialogue à voix haute — jouez les deux rôles.</p>'));
    var dlg = el('<div class="dialogue"></div>');
    var enEls = [];
    day.dialogue.lines.forEach(function(l, i){
      var side = l.sp === "B" ? " line--b" : "";
      var line = el('<div class="line'+side+'"><div class="line-bubble"><span class="line-sp">'+esc(l.sp)+'</span><p class="line-fr">'+esc(l.fr)+'</p><p class="line-en" hidden>'+esc(l.en)+'</p></div></div>');
      enEls.push(line.querySelector(".line-en"));
      line.appendChild(speakBtn(l.fr));
      dlg.appendChild(line);
    });
    body.appendChild(dlg);
    var actions = el('<div class="dialogue-actions"></div>');
    var playAll = el('<button class="btn" type="button">▶ Écouter tout le dialogue</button>');
    playAll.addEventListener("click", function(){ audio.speakLines(day.dialogue.lines.map(function(l){ return l.fr; })); });
    var reveal = el('<button class="btn" type="button">Afficher les traductions</button>');
    var shown = false;
    reveal.addEventListener("click", function(){
      shown = !shown;
      enEls.forEach(function(e){ e.hidden = !shown; });
      reveal.textContent = shown ? "Masquer les traductions" : "Afficher les traductions";
    });
    actions.appendChild(playAll); actions.appendChild(reveal);
    body.appendChild(actions);
    foot.appendChild(nextStepBtn());
  }

  // Step 4 — quiz (today's vocab + up to 2 older due cards)
  function stepQuiz(day, body, foot){
    body.appendChild(el('<h3 class="step-title">Quiz</h3>'));
    srs.ensureCards([day]);
    var pool = day.vocab.map(function(p){ return {d: day.d, fr: p[0], en: p[1]}; });
    var extras = srs.dueCards().filter(function(c){ return c.d !== day.d; }).slice(0, 2);
    extras.forEach(function(c){ pool.push({d: c.d, fr: c.fr, en: c.en, old: true}); });
    shuffle(pool);
    var allEn = [];
    DAYS.forEach(function(dd){ dd.vocab.forEach(function(p){ if(allEn.indexOf(p[1])===-1) allEn.push(p[1]); }); });
    var qi = 0, score = 0;
    body.appendChild(el('<p class="step-hint">Choisissez la bonne traduction. Les bonnes réponses nourrissent vos révisions futures.</p>'));
    var host = el('<div></div>');
    body.appendChild(host);
    var next = nextStepBtn();
    next.style.display = "none";
    function show(){
      host.innerHTML = "";
      if(qi >= pool.length){
        host.appendChild(el('<p class="quiz-score">'+score+' / '+pool.length+'</p>'));
        host.appendChild(el('<p class="step-hint">'+(score===pool.length?"Sans faute — chapeau !":(score>=pool.length*0.7?"Très bien ! Les mots ratés reviendront en révision.":"Pas grave — les mots ratés reviendront vite en révision."))+'</p>'));
        award("day-"+day.d+"-quiz", 20, "quiz");
        next.style.display = "";
        return;
      }
      var q = pool[qi];
      var opts = shuffle(allEn.filter(function(e){ return e !== q.en; })).slice(0,3).concat([q.en]);
      shuffle(opts);
      var qEl = el('<div><p class="quiz-progress">Question '+(qi+1)+' / '+pool.length+(q.old?" · révision":"")+'</p><p class="quiz-question">Que veut dire <em>'+esc(q.fr)+'</em> ?</p><div class="quiz-options"></div></div>');
      var wrap = qEl.querySelector(".quiz-options");
      var answered = false;
      opts.forEach(function(opt){
        var b = el('<button class="quiz-option" type="button">'+esc(opt)+'</button>');
        b.addEventListener("click", function(){
          if(answered) return;
          answered = true;
          var correct = opt === q.en;
          if(correct) score++;
          srs.quizResult(q.d, q.fr, correct);
          b.classList.add(correct ? "quiz-option--correct" : "quiz-option--wrong");
          if(!correct){
            Array.prototype.forEach.call(wrap.children, function(c){ if(c.textContent === q.en) c.classList.add("quiz-option--correct"); });
          }
          setTimeout(function(){ qi++; show(); }, correct ? 700 : 1600);
        });
        wrap.appendChild(b);
      });
      qEl.insertBefore(speakBtn(q.fr, "icon-btn"), qEl.querySelector(".quiz-options"));
      host.appendChild(qEl);
    }
    show();
    foot.appendChild(next);
  }

  // Step 5 — speaking
  function stepSpeaking(day, body, foot){
    body.appendChild(el('<h3 class="step-title">Expression orale</h3>'));
    body.appendChild(el('<p class="step-hint">La partie qui fait vraiment progresser. À voix haute, sans tricher.</p>'));
    var kp = el('<div class="key-phrase-card"><p class="label" style="color:var(--cobalt);">Phrase clé</p><p class="key-phrase-text">'+esc(day.dialogue.lines[0].fr)+'</p><div class="key-phrase-actions"></div></div>');
    var ka = kp.querySelector(".key-phrase-actions");
    var lb = el('<button class="btn btn--sm" type="button">Écouter</button>');
    lb.addEventListener("click", function(){ audio.speak(day.dialogue.lines[0].fr); });
    ka.appendChild(lb);
    body.appendChild(kp);
    body.appendChild(el('<div class="speak-task"><p class="label" style="color:var(--mustard);">Votre mission</p><p>'+esc(day.task)+'</p></div>'));
    var cc = el('<div class="casual-card"><div><p class="label" style="color:var(--mustard);">Comme un local</p><p class="phrase-fr">'+esc(day.casual[0])+'</p><p class="phrase-en">'+esc(day.casual[1])+'</p></div></div>');
    cc.appendChild(speakBtn(day.casual[0]));
    body.appendChild(cc);
    body.appendChild(aiAction({
      label: "Obtenir un retour IA",
      placeholder: "Qu’avez-vous dit à voix haute ?",
      buildMessages: function(attempt){
        return [
          {role:"system", content:"Tu es un tuteur de français bienveillant. Corrige les erreurs de l’apprenant, explique brièvement pourquoi en anglais, et propose une version naturelle. Sois encourageant et concis."},
          {role:"user", content:"Mission du jour : " + day.task + "\nPhrase « comme un local » suggérée : " + day.casual[0] + "\n\nCe que l’apprenant a dit : " + attempt}
        ];
      }
    }));
    var done = el('<button class="btn btn--primary" type="button">Mission accomplie →</button>');
    done.addEventListener("click", function(){ award("day-"+day.d+"-speak", 15, "expression orale"); lessonStep++; render(); window.scrollTo({top:0,behavior:"smooth"}); });
    foot.appendChild(done);
  }

  // Step 6 — done
  function stepDone(day, body, foot){
    var isDone = store.state.completedDays.indexOf(day.d) > -1;
    body.appendChild(el('<h3 class="step-title">Jour '+day.d+' terminé !</h3>'));
    body.appendChild(el('<p class="step-hint">'+esc(day.vocab.length)+' mots ajoutés à vos révisions. Ils reviendront demain, puis dans 3, 7, 14 et 30 jours — c’est la répétition espacée qui les rendra permanents.</p>'));
    if(!isDone){
      var b = el('<button class="btn btn--primary" type="button">Marquer le jour '+day.d+' terminé (+40 XP)</button>');
      b.addEventListener("click", function(){
        store.completeDay(day.d);
        srs.ensureCards([day]);
        toast("+40 XP — jour "+day.d+" terminé 🎉");
        renderStats(); renderNav();
        go("dashboard");
      });
      body.appendChild(b);
    } else {
      body.appendChild(el('<p class="step-hint">Déjà validé. Revenez demain pour le jour suivant !</p>'));
      var b2 = el('<button class="btn" type="button">Retour à l’accueil</button>');
      b2.addEventListener("click", function(){ go("dashboard"); });
      body.appendChild(b2);
    }
  }

  /* ---------- review mode ---------- */
  function renderReview(){
    var wrap = el('<div><h2 style="margin-bottom:6px;">Révisions</h2><p class="section-hint">La répétition espacée : notez-vous honnêtement et les mots reviendront au bon moment — juste avant l’oubli.</p><div id="rev-host"></div></div>');
    var host = wrap.querySelector("#rev-host");
    var queue = srs.dueCards();
    var total = queue.length, doneCount = 0;
    function show(){
      host.innerHTML = "";
      queue = srs.dueCards();
      if(queue.length === 0){
        var st = srs.stats();
        host.appendChild(el('<div class="empty-state"><h3>Tout est révisé ✓</h3><p>'+st.total+' mots suivis, '+st.mastered+' maîtrisés. Revenez demain — ou attaquez la leçon du jour.</p></div>'));
        if(total > 0) award("review-"+store.todayStr(), 15, "révisions du jour");
        renderNav();
        return;
      }
      var c = queue[0];
      var fc = el('<div class="review-card"><p class="review-count">'+(doneCount+1)+' / '+(doneCount+queue.length)+' · jour '+c.d+'</p><p class="review-fr">'+esc(c.fr)+'</p><p class="review-en" hidden>'+esc(c.en)+'</p><div class="grade-row"></div></div>');
      var en = fc.querySelector(".review-en"), row = fc.querySelector(".grade-row");
      var flip = el('<button class="btn" type="button">Voir la réponse</button>');
      flip.addEventListener("click", function(){
        en.hidden = false; flip.remove();
        [["again","Encore","grade-btn--again"],["hard","Difficile","grade-btn--hard"],["good","Bien","grade-btn--good"],["easy","Facile","grade-btn--easy"]].forEach(function(g){
          var gb = el('<button class="grade-btn '+g[2]+'" type="button">'+g[1]+'</button>');
          gb.addEventListener("click", function(){ srs.grade(c, g[0]); doneCount++; show(); renderStats(); });
          row.appendChild(gb);
        });
      });
      row.appendChild(flip);
      fc.insertBefore(speakBtn(c.fr), fc.querySelector(".review-fr"));
      host.appendChild(fc);
    }
    show();
    return wrap;
  }

  /* ---------- phrases (moods) ---------- */
  var currentMood = MOODS[0].key;
  function renderPhrases(){
    var wrap = el('<div><h2 style="margin-bottom:6px;">Comment vous sentez-vous ?</h2><p class="section-hint">Choisissez votre humeur du jour — des phrases à utiliser dans la vraie vie, tout de suite.</p><div class="mood-chips"></div><div class="phrase-panel"></div></div>');
    var chips = wrap.querySelector(".mood-chips"), panel = wrap.querySelector(".phrase-panel");
    function paint(){
      chips.innerHTML = ""; panel.innerHTML = "";
      MOODS.forEach(function(m){
        var c = el('<button class="chip'+(m.key===currentMood?" chip--active":"")+'" type="button" title="'+esc(m.labelEn)+'">'+esc(m.label)+'</button>');
        c.addEventListener("click", function(){ currentMood = m.key; award("mood-"+m.key, 5, "phrases du jour"); paint(); });
        chips.appendChild(c);
      });
      var mood = MOODS.filter(function(m){ return m.key===currentMood; })[0];
      mood.phrases.forEach(function(p){
        var row = el('<div class="phrase-row"><div><p class="phrase-fr">'+esc(p[0])+'</p><p class="phrase-en">'+esc(p[1])+'</p></div></div>');
        row.appendChild(speakBtn(p[0]));
        panel.appendChild(row);
      });
    }
    paint();
    return wrap;
  }

  /* ---------- AI tutor chat ---------- */
  var aiChatHistory = []; // {role,content} — in-memory only; resets on reload, not persisted with progress
  function renderAI(){
    var wrap = el('<div><h2 style="margin-bottom:6px;">Assistant IA</h2><p class="section-hint">Posez vos questions sur le français à votre tuteur IA local. Rien n’est envoyé à un serveur externe — tout reste sur votre machine via Ollama.</p></div>');
    if(!ai.enabled()){
      var hint = el('<div class="ai-hint"><p>L’Assistant IA est désactivé. Activez-le dans Réglages (nécessite Ollama installé et lancé localement).</p></div>');
      var gobtn = el('<button class="btn btn--sm" type="button">Ouvrir les réglages</button>');
      gobtn.addEventListener("click", function(){ go("settings"); });
      hint.appendChild(gobtn);
      wrap.appendChild(hint);
      return wrap;
    }
    var panel = el('<div class="ai-panel"></div>');
    var chatEl = el('<div class="ai-chat"></div>');
    panel.appendChild(chatEl);
    function paintChat(){
      chatEl.innerHTML = "";
      if(aiChatHistory.length === 0){
        chatEl.appendChild(el('<p class="section-hint">Exemple : « Quelle est la différence entre tu et vous ? »</p>'));
      }
      aiChatHistory.forEach(function(m){
        chatEl.appendChild(el('<div class="ai-msg ai-msg--'+(m.role==="user"?"user":"ai")+'"><p>'+esc(m.content)+'</p></div>'));
      });
      chatEl.scrollTop = chatEl.scrollHeight;
    }
    paintChat();
    var input = el('<textarea class="ai-input" placeholder="Écrivez votre question ici…" rows="2"></textarea>');
    var row = el('<div class="ai-action-row"></div>');
    var btn = el('<button class="btn btn--primary btn--sm" type="button">Envoyer</button>');
    row.appendChild(btn);
    panel.appendChild(input);
    panel.appendChild(row);
    var errEl = el('<div class="ai-response ai-error" hidden></div>');
    panel.appendChild(errEl);
    btn.addEventListener("click", function(){
      var val = input.value.trim();
      if(!val) return;
      aiChatHistory.push({role:"user", content: val});
      paintChat();
      input.value = "";
      btn.disabled = true; btn.textContent = "…";
      errEl.hidden = true;
      var payload = [{role:"system", content:"Tu es un tuteur de français amical, patient et concis, pour un apprenant anglophone qui suit un cours de 60 jours."}].concat(aiChatHistory);
      ai.chat(payload).then(function(reply){
        aiChatHistory.push({role:"assistant", content: reply});
        paintChat();
      }).catch(function(err){
        errEl.textContent = err.message || "Erreur inconnue.";
        errEl.hidden = false;
      }).finally(function(){
        btn.disabled = false; btn.textContent = "Envoyer";
      });
    });
    wrap.appendChild(panel);
    return wrap;
  }

  /* ---------- settings ---------- */
  function renderSettings(){
    var s = store.state.settings;
    var wrap = el('<div><h2 style="margin-bottom:6px;">Réglages</h2><p class="section-hint">Voix, vitesse, et sauvegarde de votre progression.</p></div>');

    var voiceCard = el('<div class="settings-card"><p class="label">Audio</p><div class="settings-row"><label for="voice-sel">Voix française</label><select id="voice-sel"></select></div><div class="settings-row"><label for="rate-sel">Vitesse : <span id="rate-out">'+Math.round((s.rate||0.92)*100)+'%</span></label><input id="rate-sel" type="range" min="0.5" max="1.2" step="0.05" value="'+(s.rate||0.92)+'"></div><div class="settings-row"><span></span><button class="btn btn--sm" id="voice-test" type="button">Tester la voix</button></div></div>');
    var sel = voiceCard.querySelector("#voice-sel");
    function fillVoices(){
      sel.innerHTML = "";
      var vs = audio.voices();
      if(!vs.length){ sel.appendChild(el('<option value="">Aucune voix française détectée</option>')); return; }
      sel.appendChild(el('<option value="">Automatique</option>'));
      vs.forEach(function(v){
        var o = el('<option value="'+esc(v.name)+'">'+esc(v.name)+' ('+esc(v.lang)+')</option>');
        if(v.name === s.voice) o.selected = true;
        sel.appendChild(o);
      });
    }
    fillVoices();
    setTimeout(fillVoices, 500);
    sel.addEventListener("change", function(){ s.voice = sel.value; store.save(); });
    var rate = voiceCard.querySelector("#rate-sel"), out = voiceCard.querySelector("#rate-out");
    rate.addEventListener("input", function(){ s.rate = parseFloat(rate.value); out.textContent = Math.round(s.rate*100)+"%"; store.save(); });
    voiceCard.querySelector("#voice-test").addEventListener("click", function(){ audio.speak("Bonjour ! Bienvenue dans la vie en français."); });
    wrap.appendChild(voiceCard);

    var aiCard = el('<div class="settings-card"><p class="label">Assistant IA (Ollama, local)</p>'+
      '<div class="settings-row"><label for="ai-enabled">Activer les suggestions IA</label><input id="ai-enabled" type="checkbox"></div>'+
      '<div class="settings-row"><label for="ai-url">Adresse Ollama</label><input id="ai-url" type="text" placeholder="http://localhost:11434"></div>'+
      '<div class="settings-row"><label for="ai-model">Modèle</label><input id="ai-model" type="text" placeholder="gemma3n:e4b"></div>'+
      '<div class="settings-row"><span></span><button class="btn btn--sm" id="ai-test" type="button">Tester la connexion</button></div>'+
      '<p class="section-hint" style="margin-top:0.6rem;">Nécessite <a href="https://ollama.com" target="_blank" rel="noopener">Ollama</a> installé et lancé sur votre machine (<code>ollama pull '+esc(s.ai.model)+'</code>), avec le CORS autorisé pour cette page si besoin (<code>OLLAMA_ORIGINS=* ollama serve</code>). Rien n’est envoyé ailleurs qu’à ce serveur local.</p></div>');
    var aiEnabled = aiCard.querySelector("#ai-enabled"), aiUrl = aiCard.querySelector("#ai-url"), aiModel = aiCard.querySelector("#ai-model");
    aiEnabled.checked = !!s.ai.enabled;
    aiUrl.value = s.ai.baseUrl;
    aiModel.value = s.ai.model;
    aiEnabled.addEventListener("change", function(){ s.ai.enabled = aiEnabled.checked; store.save(); });
    aiUrl.addEventListener("change", function(){ s.ai.baseUrl = aiUrl.value.trim() || "http://localhost:11434"; store.save(); });
    aiModel.addEventListener("change", function(){ s.ai.model = aiModel.value.trim() || "gemma3n:e4b"; store.save(); });
    aiCard.querySelector("#ai-test").addEventListener("click", function(){
      toast("Test de connexion en cours…");
      ai.ping().then(function(ok){ toast(ok ? "Connexion Ollama réussie ✓" : "Connexion Ollama impossible ✗"); });
    });
    wrap.appendChild(aiCard);

    var dataCard = el('<div class="settings-card"><p class="label">Vos données</p><p class="section-hint" style="margin-bottom:1rem;">Votre progression est enregistrée dans ce navigateur uniquement. Exportez-la pour la sauvegarder ou changer d’appareil.</p><div style="display:flex;gap:10px;flex-wrap:wrap;"><button class="btn" id="btn-export" type="button">Exporter la progression</button><label class="btn" style="cursor:pointer;">Importer<input id="btn-import" type="file" accept=".json,application/json" style="display:none;"></label></div></div>');
    dataCard.querySelector("#btn-export").addEventListener("click", function(){
      var blob = new Blob([store.exportData()], {type:"application/json"});
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "la-vie-en-francais-progression.json";
      a.click();
      URL.revokeObjectURL(a.href);
      toast("Progression exportée");
    });
    dataCard.querySelector("#btn-import").addEventListener("change", function(e){
      var f = e.target.files[0];
      if(!f) return;
      var r = new FileReader();
      r.onload = function(){
        try { store.importData(r.result); toast("Progression importée ✓"); renderStats(); renderNav(); render(); }
        catch(err){ toast("Fichier invalide — import annulé"); }
      };
      r.readAsText(f);
    });
    wrap.appendChild(dataCard);

    var resetCard = el('<div class="settings-card"><p class="label danger-text">Zone dangereuse</p><div class="settings-row"><span style="font-size:14px;color:var(--ink-soft);">Effacer toute la progression, définitivement.</span><button class="btn btn--sm danger-text" id="btn-reset" type="button">Tout réinitialiser</button></div></div>');
    resetCard.querySelector("#btn-reset").addEventListener("click", function(){
      if(confirm("Effacer toute votre progression ? Cette action est définitive.")){
        store.reset(); toast("Progression réinitialisée"); renderStats(); renderNav(); go("dashboard");
      }
    });
    wrap.appendChild(resetCard);
    return wrap;
  }

  /* ---------- root render ---------- */
  function render(){
    renderNav();
    renderStats();
    $app.innerHTML = "";
    var views = { dashboard: renderDashboard, journey: renderJourney, lesson: renderLesson, review: renderReview, phrases: renderPhrases, ai: renderAI, settings: renderSettings };
    $app.appendChild(views[view]());
  }

  /* ---------- boot ---------- */
  // Register cards for all completed days + current day
  var unlockedDays = DAYS.filter(function(d){ return store.state.completedDays.indexOf(d.d) > -1; });
  srs.ensureCards(unlockedDays);
  store.touchStreak();
  render();
})();
