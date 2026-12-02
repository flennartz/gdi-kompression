/*
 * GdI – Kompression: einfacher Schritt-Spieler für die Animationen (gemeinfrei, The Unlicense)
 * player = GdiPlayer({root, onShow: function (index, animate) {...}})
 * player.load(anzahlSchritte)  // Schritt 0 = Ausgangszustand
 */
(function (global) {
    "use strict";
    function GdiPlayer(opt) {
        var root = opt.root, n = 0, cur = 0, timer = null;
        root.innerHTML =
            "<button type='button' data-a='first' title='Zum Anfang'>⏮</button>" +
            "<button type='button' data-a='back'>◀ Schritt zurück</button>" +
            "<button type='button' data-a='play'>▶ Abspielen</button>" +
            "<button type='button' data-a='next'>Schritt vor ▶</button>" +
            "<button type='button' data-a='last'>Bis zum Ende ⏭</button>" +
            "<span class='gk-sep'></span>" +
            "<label class='gk-small'>langsam <input type='range' min='200' max='2800' step='100' value='1600' data-a='speed' style='width:110px; vertical-align:middle'> schnell</label>" +
            "<span class='gk-progress' data-a='prog'></span>";
        function el(a) { return root.querySelector("[data-a='" + a + "']"); }
        function delay() { return 3000 - (+el("speed").value); }
        function stop() { if (timer) { clearInterval(timer); timer = null; } el("play").textContent = "▶ Abspielen"; }
        function show(animate) {
            el("prog").textContent = n ? "Schritt " + cur + " von " + n : "";
            el("first").disabled = el("back").disabled = cur <= 0;
            el("next").disabled = el("last").disabled = el("play").disabled = cur >= n && !timer;
            opt.onShow(cur, animate);
            if (cur >= n) { stop(); el("play").disabled = n === 0; }
        }
        function go(i, animate) { cur = Math.max(0, Math.min(n, i)); show(animate); }
        root.addEventListener("click", function (ev) {
            var a = ev.target.getAttribute("data-a");
            if (!a) { return; }
            if (a === "play") {
                if (timer) { stop(); show(false); return; }
                if (cur >= n) { go(0, false); }
                el("play").textContent = "⏸ Pause";
                timer = setInterval(function () { if (cur >= n) { stop(); show(false); } else { go(cur + 1, true); } }, delay());
                return;
            }
            stop();
            if (a === "first") { go(0, false); }
            if (a === "back") { go(cur - 1, false); }
            if (a === "next") { go(cur + 1, true); }
            if (a === "last") { go(n, false); }
        });
        el("speed").addEventListener("change", function () { if (timer) { stop(); el("play").click(); } });
        return {
            load: function (steps, startAtEnd) { stop(); n = steps; go(startAtEnd ? n : 0, false); },
            stop: stop,
            get cur() { return cur; },
            get n() { return n; }
        };
    }
    global.GdiPlayer = GdiPlayer;
})(window);
