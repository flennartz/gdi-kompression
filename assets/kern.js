/*
 * GdI – Kompression: Rechenkerne (ohne DOM)
 * Lauflängencodierung (Byte-Paare, Markerbyte, Schwarz-Weiß-Bilder),
 * Entropie-Codierung (Rangcode 1, 01, 001, … und Huffman) sowie LZW.
 * Gemeinfrei (The Unlicense).
 */
(function (global) {
    "use strict";

    /* ------------------------------------------------------------
       Hilfsfunktionen
       ------------------------------------------------------------ */
    function hex2(b) { return (b < 16 ? "0" : "") + b.toString(16); }
    function toHex(arr) { return arr.map(hex2).join(" "); }
    // "f0 f0 1 0xff, FF" -> [240, 240, 1, 255, 255]
    function parseHex(str) {
        var toks = String(str).trim().split(/[\s,;]+/).filter(function (t) { return t !== ""; });
        var out = [], i;
        for (i = 0; i < toks.length; i++) {
            var t = toks[i].toLowerCase().replace(/^0x/, "");
            if (!/^[0-9a-f]{1,2}$/.test(t)) {
                return {err: "„" + toks[i] + "“ ist kein Byte in Hex-Schreibweise (00 bis ff)."};
            }
            out.push(parseInt(t, 16));
        }
        return {bytes: out};
    }

    /* ------------------------------------------------------------
       Lauflängencodierung für Bytes
       ------------------------------------------------------------ */
    // Läufe gleicher Werte bestimmen
    function runs(bytes) {
        var res = [], i = 0;
        while (i < bytes.length) {
            var j = i;
            while (j < bytes.length && bytes[j] === bytes[i]) { j++; }
            res.push({start: i, len: j - i, value: bytes[i]});
            i = j;
        }
        return res;
    }

    // Variante 1: jedes Stück als (Anzahl, Wert); Anzahl 00 bedeutet 256
    function rlePairsEncode(bytes) {
        var out = [], steps = [];
        runs(bytes).forEach(function (r) {
            var rest = r.len, pos = r.start;
            while (rest > 0) {
                var n = Math.min(rest, 256);
                var piece = [n % 256, r.value];
                steps.push({start: pos, len: n, value: r.value, outStart: out.length, out: piece,
                    note: n === 256 ? "256 gleiche Bytes: Anzahl 00 steht für 256" : (r.len > 256 ? "Lauf länger als 256: wird aufgeteilt" : "")});
                out.push.apply(out, piece);
                rest -= n; pos += n;
            }
        });
        return {out: out, steps: steps};
    }
    function rlePairsDecode(bytes) {
        if (bytes.length % 2 !== 0) { return {err: "Die Folge muss aus Paaren (Anzahl, Wert) bestehen – die Anzahl der Bytes ist aber ungerade."}; }
        var out = [], steps = [], i;
        for (i = 0; i < bytes.length; i += 2) {
            var n = bytes[i] === 0 ? 256 : bytes[i], v = bytes[i + 1], piece = [];
            for (var k = 0; k < n; k++) { piece.push(v); }
            steps.push({inStart: i, inLen: 2, outStart: out.length, out: piece, note: bytes[i] === 0 ? "Anzahl 00 bedeutet 256" : ""});
            out.push.apply(out, piece);
        }
        return {out: out, steps: steps};
    }

    // Variante 2: Markerbyte (Standard ff). Läufe ab Länge minRun: [marker, Anzahl, Wert];
    // kürzere Läufe einzeln; der Markerwert selbst wird als [marker, marker] geschrieben.
    function rleMarkerEncode(bytes, minRun, marker) {
        minRun = minRun || 3;
        marker = marker === undefined ? 255 : marker;
        var out = [], steps = [];
        runs(bytes).forEach(function (r) {
            var rest = r.len, pos = r.start;
            while (rest > 0) {
                var piece, n, note = "";
                if (rest >= minRun) {
                    n = Math.min(rest, 256);
                    if (n === marker) { n = marker - 1; note = "Anzahl " + hex2(marker) + " ist als Marker reserviert – Lauf wird aufgeteilt"; }
                    piece = [marker, n % 256, r.value];
                    if (n === 256) { note = "Anzahl 00 steht für 256"; }
                } else {
                    n = 1;
                    piece = r.value === marker ? [marker, marker] : [r.value];
                    note = r.value === marker ? "Der Markerwert selbst wird verdoppelt" : (r.len < minRun ? "Lauf zu kurz – Wert wird direkt übernommen" : "");
                }
                steps.push({start: pos, len: n, value: r.value, outStart: out.length, out: piece, note: note});
                out.push.apply(out, piece);
                rest -= n; pos += n;
            }
        });
        return {out: out, steps: steps};
    }
    function rleMarkerDecode(bytes, marker) {
        marker = marker === undefined ? 255 : marker;
        var out = [], steps = [], i = 0;
        while (i < bytes.length) {
            var b = bytes[i];
            if (b !== marker) {
                steps.push({inStart: i, inLen: 1, outStart: out.length, out: [b], note: "Einzelwert"});
                out.push(b); i++; continue;
            }
            if (i + 1 >= bytes.length) { return {err: "Nach dem Markerbyte an Position " + (i + 1) + " fehlt die Anzahl."}; }
            var n = bytes[i + 1];
            if (n === marker) {
                steps.push({inStart: i, inLen: 2, outStart: out.length, out: [marker], note: "verdoppelter Marker = der Wert " + hex2(marker) + " selbst"});
                out.push(marker); i += 2; continue;
            }
            if (i + 2 >= bytes.length) { return {err: "Nach Marker und Anzahl an Position " + (i + 1) + " fehlt der Wert."}; }
            var cnt = n === 0 ? 256 : n, v = bytes[i + 2], piece = [];
            for (var k = 0; k < cnt; k++) { piece.push(v); }
            steps.push({inStart: i, inLen: 3, outStart: out.length, out: piece, note: n === 0 ? "Anzahl 00 bedeutet 256" : "Lauf"});
            out.push.apply(out, piece);
            i += 3;
        }
        return {out: out, steps: steps};
    }

    /* ------------------------------------------------------------
       Lauflängen für Schwarz-Weiß-Bilder (0 = weiß, 1 = schwarz)
       Es beginnt immer mit Weiß; die Werte wechseln sich ab.
       ------------------------------------------------------------ */
    function bwRuns(pixels) {
        var res = [], cur = 0, n = 0, i;
        for (i = 0; i < pixels.length; i++) {
            if (pixels[i] === cur) { n++; } else { res.push(n); cur = pixels[i]; n = 1; }
        }
        res.push(n);
        return res;
    }
    function bwRowRuns(grid) { return grid.map(bwRuns); }
    function bwMerged(grid) {
        var flat = [];
        grid.forEach(function (row) { flat.push.apply(flat, row); });
        return bwRuns(flat);
    }
    function bwDecode(runList, width) {
        var flat = [], col = 0, i, k;
        for (i = 0; i < runList.length; i++) {
            for (k = 0; k < runList[i]; k++) { flat.push(col); }
            col = 1 - col;
        }
        if (!width || width < 1) { return {err: "Bitte eine Bildbreite angeben."}; }
        if (flat.length % width !== 0) {
            return {err: "Die Lauflängen ergeben " + flat.length + " Pixel – das ist kein Vielfaches der Breite " + width + ".", pixels: flat.length};
        }
        var grid = [];
        for (i = 0; i < flat.length; i += width) { grid.push(flat.slice(i, i + width)); }
        return {grid: grid};
    }

    /* ------------------------------------------------------------
       Entropie-Codierung
       ------------------------------------------------------------ */
    function chars(text) { return Array.from(String(text)); }
    function cmpChar(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }
    // Häufigkeiten, absteigend; bei Gleichstand in Zeichenreihenfolge
    function frequencies(text) {
        var m = new Map();
        chars(text).forEach(function (c) { m.set(c, (m.get(c) || 0) + 1); });
        return Array.from(m, function (e) { return {ch: e[0], n: e[1]}; })
            .sort(function (a, b) { return b.n - a.n || cmpChar(a.ch, b.ch); });
    }
    // Rangcode: 1, 01, 001, …; das letzte Zeichen erhält die Nullfolge
    function rankCode(freq) {
        var k = freq.length;
        return freq.map(function (f, i) {
            var code;
            if (k === 1) { code = "1"; } else if (i === k - 1) { code = "0".repeat(k - 1); } else { code = "0".repeat(i) + "1"; }
            return {ch: f.ch, n: f.n, code: code};
        });
    }
    // Huffman mit deterministischer Reihenfolge; liefert Baum, Schritte und Codes
    function huffman(freq) {
        var id = 0, nodes = freq.map(function (f) {
            return {id: id++, w: f.n, ch: f.ch, label: f.ch, order: id};
        });
        var steps = [];
        if (nodes.length === 1) {
            var only = nodes[0];
            return {root: only, steps: [], codes: [{ch: only.ch, n: only.w, code: "0"}]};
        }
        var pool = nodes.slice();
        function sortPool() { pool.sort(function (a, b) { return a.w - b.w || a.order - b.order; }); }
        while (pool.length > 1) {
            sortPool();
            var a = pool.shift(), b = pool.shift();
            var p = {id: id++, w: a.w + b.w, left: a, right: b, order: id + 1000, label: a.label + b.label};
            steps.push({a: a, b: b, p: p});
            pool.push(p);
        }
        var root = pool[0], codes = new Map();
        (function walk(n, pre) {
            if (n.ch !== undefined) { codes.set(n.ch, pre || "0"); return; }
            walk(n.left, pre + "0");
            walk(n.right, pre + "1");
        })(root, "");
        return {
            root: root, steps: steps,
            codes: freq.map(function (f) { return {ch: f.ch, n: f.n, code: codes.get(f.ch)}; })
        };
    }
    function encodeWith(text, table) {
        var m = new Map(table.map(function (t) { return [t.ch, t.code]; }));
        var parts = chars(text).map(function (c) { return {ch: c, code: m.get(c)}; });
        return {parts: parts, bits: parts.map(function (p) { return p.code; }).join("")};
    }
    function decodeWith(bits, table) {
        var s = String(bits).replace(/\s/g, "");
        if (/[^01]/.test(s)) { return {err: "Die Bitfolge darf nur 0 und 1 enthalten."}; }
        var rev = new Map(table.map(function (t) { return [t.code, t.ch]; })), out = [], cur = "", parts = [], i;
        for (i = 0; i < s.length; i++) {
            cur += s.charAt(i);
            if (rev.has(cur)) { out.push(rev.get(cur)); parts.push({ch: rev.get(cur), code: cur}); cur = ""; }
        }
        if (cur !== "") { return {err: "Am Ende bleiben die Bits " + cur + " übrig, die kein Codewort bilden.", text: out.join(""), parts: parts}; }
        return {text: out.join(""), parts: parts};
    }
    function isPrefixFree(codes) {
        var i, j;
        for (i = 0; i < codes.length; i++) {
            for (j = 0; j < codes.length; j++) {
                if (i !== j && codes[j].indexOf(codes[i]) === 0) { return {ok: false, a: codes[i], b: codes[j]}; }
            }
        }
        return {ok: true};
    }

    /* ------------------------------------------------------------
       LZW (Startlexikon: 256 Zeichen, neue Einträge ab 256, max. 4096)
       ------------------------------------------------------------ */
    var LZW_MAX = 4096;
    function lzwCheck(text) {
        var bad = chars(text).filter(function (c) { return c.length > 1 || c.charCodeAt(0) > 255; });
        return bad.length ? "Das Zeichen „" + bad[0] + "“ gehört nicht zu den 256 Startzeichen (nur Zeichen mit Code 0–255, z. B. keine Emojis oder €)." : null;
    }
    function lzwEncode(text) {
        var err = lzwCheck(text);
        if (err) { return {err: err}; }
        var dict = new Map(), next = 256, i;
        for (i = 0; i < 256; i++) { dict.set(String.fromCharCode(i), i); }
        var w = "", rows = [], codes = [], pos = 0, startPos = 0;
        var cs = chars(text);
        for (i = 0; i < cs.length; i++) {
            var c = cs[i], wc = w + c;
            if (dict.has(wc)) { w = wc; continue; }
            var row = {found: w, code: dict.get(w), pos: startPos, len: w.length, entry: null};
            if (next < LZW_MAX) { dict.set(wc, next); row.entry = {code: next, str: wc}; next++; }
            rows.push(row);
            codes.push(dict.get(w));
            w = c;
            startPos = i;
        }
        if (w !== "") {
            rows.push({found: w, code: dict.get(w), pos: startPos, len: w.length, entry: null, last: true});
            codes.push(dict.get(w));
        }
        return {rows: rows, codes: codes};
    }
    function lzwDecode(codes) {
        if (!codes.length) { return {text: "", rows: []}; }
        var dict = [], i;
        for (i = 0; i < 256; i++) { dict.push(String.fromCharCode(i)); }
        if (codes[0] >= 256) { return {err: "Der erste Code muss ein einzelnes Zeichen sein (Code unter 256), denn am Anfang enthält das Lexikon nur die Startzeichen."}; }
        var last = dict[codes[0]], out = last, rows = [{code: codes[0], out: last, entry: null, special: false}];
        for (i = 1; i < codes.length; i++) {
            var nx = codes[i], cur, special = false;
            if (nx < dict.length) {
                cur = dict[nx];
            } else if (nx === dict.length) {
                cur = last + last.charAt(0);   // Sonderfall: Code wird gerade erst erzeugt
                special = true;
            } else {
                return {err: "Code <" + nx + "> kann an dieser Stelle noch nicht vorkommen (das Lexikon reicht erst bis " + (dict.length - 1) + ").", text: out, rows: rows};
            }
            var entry = null;
            if (dict.length < LZW_MAX) { entry = {code: dict.length, str: last + cur.charAt(0)}; dict.push(entry.str); }
            rows.push({code: nx, out: cur, entry: entry, special: special});
            out += cur;
            last = cur;
        }
        return {text: out, rows: rows};
    }
    // Darstellung wie in der Vorlesung: Zeichen direkt, sonst <Code>
    function showChar(c) { return c === " " ? "␣" : c; }
    function lzwToken(code) { return code < 256 ? showChar(String.fromCharCode(code)) : "<" + code + ">"; }
    function lzwFormat(codes) { return codes.map(lzwToken).join(" "); }
    // "c d <256> ␣ <300>" oder "99 100 256" -> Codes
    function lzwParse(str) {
        var s = String(str).trim();
        if (s === "") { return {codes: []}; }
        var toks = s.split(/\s+/), out = [], i;
        var numeric = toks.every(function (t) { return /^\d+$/.test(t); }) && toks.some(function (t) { return t.length > 1; });
        for (i = 0; i < toks.length; i++) {
            var t = toks[i], m = /^<\s*(\d+)\s*>$/.exec(t);
            if (m) { out.push(parseInt(m[1], 10)); continue; }
            if (numeric) { out.push(parseInt(t, 10)); continue; }
            if (t === "␣") { out.push(32); continue; }
            if (Array.from(t).length === 1 && t.charCodeAt(0) < 256) { out.push(t.charCodeAt(0)); continue; }
            return {err: "„" + t + "“ ist weder ein einzelnes Zeichen noch ein Code in spitzen Klammern wie <256>."};
        }
        if (out.some(function (c) { return c >= LZW_MAX; })) { return {err: "Codes müssen kleiner als 4096 sein (12 Bit)."}; }
        return {codes: out};
    }

    var api = {
        hex2: hex2, toHex: toHex, parseHex: parseHex, runs: runs,
        rlePairsEncode: rlePairsEncode, rlePairsDecode: rlePairsDecode,
        rleMarkerEncode: rleMarkerEncode, rleMarkerDecode: rleMarkerDecode,
        bwRuns: bwRuns, bwRowRuns: bwRowRuns, bwMerged: bwMerged, bwDecode: bwDecode,
        chars: chars, frequencies: frequencies, rankCode: rankCode, huffman: huffman,
        encodeWith: encodeWith, decodeWith: decodeWith, isPrefixFree: isPrefixFree,
        lzwEncode: lzwEncode, lzwDecode: lzwDecode, lzwFormat: lzwFormat, lzwParse: lzwParse,
        lzwToken: lzwToken, showChar: showChar, LZW_MAX: LZW_MAX
    };
    if (typeof module !== "undefined" && module.exports) { module.exports = api; } else { global.GdiKern = api; }
})(typeof window !== "undefined" ? window : this);
