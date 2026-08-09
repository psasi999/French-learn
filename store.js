// store.js — progress persistence (localStorage) with export/import
window.LVF_STORE = (function(){
  var KEY = "lvf_state_v1";
  var defaults = {
    completedDays: [],        // day numbers marked complete
    xp: 0,
    xpLog: {},                // one-time XP awards: {"day-5-quiz":true, ...}
    srs: {},                  // cardId -> {box, due, seen}
    lastActive: null,         // ISO date of last activity (for streak)
    streak: 0,
    settings: { voice: "", rate: 0.92, ai: { enabled: false, baseUrl: "http://localhost:11434", model: "gemma3n:e4b" } }
  };
  var state = load();

  function load(){
    try {
      var raw = localStorage.getItem(KEY);
      if(!raw) return JSON.parse(JSON.stringify(defaults));
      var parsed = JSON.parse(raw);
      var merged = JSON.parse(JSON.stringify(defaults));
      Object.keys(parsed).forEach(function(k){ merged[k] = parsed[k]; });
      // settings is nested — a shallow merge above would drop new default sub-keys
      // (e.g. "ai") for anyone whose saved settings predate them.
      if(parsed.settings){
        merged.settings = Object.assign({}, defaults.settings, parsed.settings, {
          ai: Object.assign({}, defaults.settings.ai, parsed.settings.ai)
        });
      }
      return merged;
    } catch(e){ return JSON.parse(JSON.stringify(defaults)); }
  }
  function save(){
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch(e){}
  }
  function todayStr(){
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
  }
  function daysBetween(a, b){
    return Math.round((new Date(b) - new Date(a)) / 86400000);
  }
  // Streak: consecutive calendar days with activity
  function touchStreak(){
    var today = todayStr();
    if(state.lastActive === today) return;
    if(state.lastActive && daysBetween(state.lastActive, today) === 1){
      state.streak += 1;
    } else {
      state.streak = 1;
    }
    state.lastActive = today;
    save();
  }
  function awardOnce(key, amount){
    if(state.xpLog[key]) return 0;
    state.xpLog[key] = true;
    state.xp += amount;
    touchStreak();
    save();
    return amount;
  }
  function completeDay(d){
    if(state.completedDays.indexOf(d) === -1){
      state.completedDays.push(d);
      save();
    }
    return awardOnce("day-" + d + "-complete", 40);
  }
  function uncompleteDay(d){
    var i = state.completedDays.indexOf(d);
    if(i > -1){ state.completedDays.splice(i,1); save(); }
  }
  function exportData(){
    return JSON.stringify(state, null, 2);
  }
  function importData(json){
    var parsed = JSON.parse(json); // throws on invalid
    if(typeof parsed !== "object" || parsed === null || !Array.isArray(parsed.completedDays)){
      throw new Error("Not a valid La vie en français backup");
    }
    state = parsed;
    save();
  }
  function reset(){
    state = JSON.parse(JSON.stringify(defaults));
    save();
  }
  return {
    get state(){ return state; },
    save: save,
    todayStr: todayStr,
    touchStreak: touchStreak,
    awardOnce: awardOnce,
    completeDay: completeDay,
    uncompleteDay: uncompleteDay,
    exportData: exportData,
    importData: importData,
    reset: reset
  };
})();
