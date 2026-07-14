// audio.js — French text-to-speech via the Web Speech API
window.LVF_AUDIO = (function(){
  var store = window.LVF_STORE;
  var frVoices = [];

  function refreshVoices(){
    if(!window.speechSynthesis) return;
    frVoices = window.speechSynthesis.getVoices().filter(function(v){
      return v.lang && v.lang.toLowerCase().indexOf("fr") === 0;
    });
  }
  if(window.speechSynthesis){
    refreshVoices();
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }

  function pickVoice(){
    if(!frVoices.length) return null;
    var wanted = store.state.settings.voice;
    if(wanted){
      var match = frVoices.filter(function(v){ return v.name === wanted; })[0];
      if(match) return match;
    }
    // Prefer a France-French, non-compact voice when available
    var fr = frVoices.filter(function(v){ return v.lang.toLowerCase() === "fr-fr"; });
    return fr[0] || frVoices[0];
  }

  function speak(text){
    try {
      if(!window.speechSynthesis) return false;
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "fr-FR";
      u.rate = store.state.settings.rate || 0.92;
      var v = pickVoice();
      if(v) u.voice = v;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      return true;
    } catch(e){ return false; }
  }

  function speakLines(lines, i){
    i = i || 0;
    if(i >= lines.length || !window.speechSynthesis) return;
    var u = new SpeechSynthesisUtterance(lines[i]);
    u.lang = "fr-FR";
    u.rate = store.state.settings.rate || 0.92;
    var v = pickVoice();
    if(v) u.voice = v;
    u.onend = function(){ setTimeout(function(){ speakLines(lines, i+1); }, 350); };
    if(i === 0) window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  function stop(){ if(window.speechSynthesis) window.speechSynthesis.cancel(); }

  function voices(){ refreshVoices(); return frVoices; }

  return { speak: speak, speakLines: speakLines, stop: stop, voices: voices };
})();
