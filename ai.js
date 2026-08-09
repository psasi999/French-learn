// ai.js — optional AI suggestions via a local Ollama server (gemma3n:e4b by default)
// Nothing here is required for the app to work; every caller must check enabled() first.
window.LVF_AI = (function(){
  var store = window.LVF_STORE;
  var TIMEOUT_MS = 90000; // local CPU inference on a small model can be slow, especially cold

  function cfg(){ return store.state.settings.ai; }

  function base(){ return (cfg().baseUrl || "http://localhost:11434").replace(/\/+$/, ""); }

  function chat(messages){
    var c = cfg();
    var ctrl = new AbortController();
    var timer = setTimeout(function(){ ctrl.abort(); }, TIMEOUT_MS);
    return fetch(base() + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: c.model, messages: messages, stream: false }),
      signal: ctrl.signal
    }).then(function(r){
      if(!r.ok) throw new Error("Ollama a répondu " + r.status + " — vérifiez le modèle et l’adresse.");
      return r.json();
    }).then(function(data){
      if(!data || !data.message || !data.message.content) throw new Error("Réponse IA vide ou inattendue.");
      return data.message.content;
    }).catch(function(e){
      if(e.name === "AbortError") throw new Error("L’IA n’a pas répondu à temps (délai dépassé).");
      if(e instanceof TypeError) throw new Error("Impossible de contacter Ollama sur " + base() + ". Est-il lancé ?");
      throw e;
    }).finally(function(){ clearTimeout(timer); });
  }

  function ping(){
    return fetch(base() + "/api/tags").then(function(r){ return r.ok; }).catch(function(){ return false; });
  }

  function enabled(){ return !!cfg().enabled; }

  return { chat: chat, ping: ping, enabled: enabled };
})();
