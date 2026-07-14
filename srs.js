// srs.js — spaced repetition (Leitner boxes with graded intervals)
// Boxes 0..5 → review after 0, 1, 3, 7, 14, 30 days.
window.LVF_SRS = (function(){
  var INTERVALS = [0, 1, 3, 7, 14, 30];
  var store = window.LVF_STORE;

  function cardId(day, fr){ return day + "::" + fr; }

  function ensureCards(days){
    // Register every vocab item of unlocked (completed or current) days
    var srs = store.state.srs;
    var changed = false;
    days.forEach(function(day){
      day.vocab.forEach(function(pair){
        var id = cardId(day.d, pair[0]);
        if(!srs[id]){
          srs[id] = { box: 0, due: store.todayStr(), d: day.d, fr: pair[0], en: pair[1] };
          changed = true;
        }
      });
    });
    if(changed) store.save();
  }

  function dueCards(){
    var today = store.todayStr();
    var srs = store.state.srs;
    return Object.keys(srs)
      .map(function(id){ return srs[id]; })
      .filter(function(c){ return c.due <= today; })
      .sort(function(a, b){ return a.due < b.due ? -1 : a.due > b.due ? 1 : a.d - b.d; });
  }

  function addDays(dateStr, n){
    var d = new Date(dateStr + "T12:00:00");
    d.setDate(d.getDate() + n);
    return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
  }

  // grade: "again" (reset), "hard" (stay), "good" (+1 box), "easy" (+2 boxes)
  function grade(card, g){
    if(g === "again"){ card.box = 0; }
    else if(g === "hard"){ /* box unchanged */ }
    else if(g === "good"){ card.box = Math.min(card.box + 1, INTERVALS.length - 1); }
    else if(g === "easy"){ card.box = Math.min(card.box + 2, INTERVALS.length - 1); }
    var interval = INTERVALS[card.box];
    card.due = interval === 0 ? store.todayStr() : addDays(store.todayStr(), interval);
    store.save();
  }

  // Quiz result also feeds scheduling
  function quizResult(day, fr, correct){
    var srs = store.state.srs;
    var id = cardId(day, fr);
    var card = srs[id];
    if(!card) return;
    grade(card, correct ? "good" : "again");
  }

  function stats(){
    var srs = store.state.srs;
    var ids = Object.keys(srs);
    var mastered = ids.filter(function(id){ return srs[id].box >= 4; }).length;
    return { total: ids.length, due: dueCards().length, mastered: mastered };
  }

  return { ensureCards: ensureCards, dueCards: dueCards, grade: grade, quizResult: quizResult, stats: stats, cardId: cardId };
})();
