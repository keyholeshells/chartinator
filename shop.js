/* Selling, in the copies people buy (build.mjs --sell). Existing charts always open, edit, save and play; only starting a new one past the free number asks. */
(() => {
  const S = {"free":10,"price":"$49 once","buy":"https://www.keyholeshells.com/marketplace?filter=accessories&q=chartinator","api":"https://www.keyholeshells.com/_functions/chartinatorUnlock"}, K = 'chartinator:owned', $ = id => document.getElementById(id), owned = () => { try { return JSON.parse(localStorage[K] || 'null'); } catch { return null; } };
  document.body.insertAdjacentHTML('beforeend', `<dialog id="shop"><h2 id="shopt"></h2><p><b>Built for the gig, not the guitar lesson.</b></p><ul><li>Your chords in your key, not a stranger’s best guess.</li><li>Chords sit right in the words, so you read one line.</li><li>Set lists that play straight through, by swipe or pedal.</li><li>No signal at the venue? It all still works.</li><li>Pay once. No subscription and no ads.</li></ul><p>The charts you’ve made stay yours either way. You can always open, change, play and back them up.</p><div class="row"><a class="go" id="shopbuy" target="_blank" rel="noopener"></a></div><h3>Own a Keyhole piano shell, or already bought this?</h3><p>It’s free if you bought a Keyhole piano shell. Type the email and order number from your receipt. This needs the internet once, then never again on this device.</p><form id="shopf"><input class="box" id="shope" type="email" autocomplete="email" required placeholder="Email on the order" aria-label="Email on the order"><input class="box" id="shopo" autocomplete="off" required placeholder="Order number" aria-label="Order number"><div class="row"><button class="go">Unlock</button><button type="button" id="shopx">Not now</button></div></form><p id="shops" role="status"></p></dialog>`);
  const show = n => { $('shopt').textContent = n >= S.free ? `You’ve made your ${S.free} free charts` : 'Unlock the Chartinator'; $('shopbuy').textContent = `Buy it, ${S.price}`; $('shopbuy').href = S.buy; $('shops').textContent = ''; $('shop').showModal(); };
  $('shopx').onclick = () => $('shop').close();
  $('shopf').onsubmit = async e => {
    e.preventDefault(); const b = e.submitter || $('shopf').querySelector('button'); b.disabled = true; $('shops').textContent = 'Checking…';
    try {
      const r = await (await fetch(S.api, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({email:$('shope').value, order:$('shopo').value})})).json();
      if (r.ok) { localStorage[K] = JSON.stringify({order:r.order, at:Date.now()}); $('shop').close(); mark(); CHART.toast('Unlocked. Thank you! Make as many charts as you like.'); } else $('shops').textContent = r.message;
    } catch { $('shops').textContent = 'I couldn’t reach keyholeshells.com. Check your internet and try again.'; }
    b.disabled = false;
  };
  const b = document.createElement('button'); b.className = 'mk1'; b.id = 'shopb'; b.textContent = 'Unlock'; $('help').before(b); b.onclick = () => show(CHART.all().length);
  const mark = () => { b.hidden = !!owned(); }; mark();
  window.SHOP = {stop:() => { const n = CHART.all().length; if (owned() || n < S.free) return false; show(n); return true; }};
})();
