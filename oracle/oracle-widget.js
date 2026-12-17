/* Oracle widget, version 2 (web + phone). Read-only coin lookup with Basic, Moderate and Full reports.
 * No trading, no wallet connection, no API keys, no tracking.
 * Public data only: DexScreener, GeckoTerminal, and RugCheck (Solana safety).
 * Earlier checks are remembered only in this browser (localStorage) so a report can compare with the last lookup.
 */
(function () {
  "use strict";

  var NIKO_NETWORK = "base";
  var NIKO_TOKEN = "0x422273666d77f504e30e2573c063c7c50cce8453";
  var NIKO_POOL = "0xa800f8f40afe96c15eab496c7194f84cae486990";
  var GT = "https://api.geckoterminal.com/api/v2/networks/";
  var DS = "https://api.dexscreener.com/latest/dex/";
  var RC = "https://api.rugcheck.xyz/v1/tokens/";
  var QUOTES = ["SOL", "WSOL", "WETH", "ETH", "USDC", "USDT", "DAI", "USD1"];
  var STORE_KEY = "oracle_checks_v2";

  // ---------- helpers ----------
  function num(v) { if (v === null || v === undefined || v === "") return null; var n = Number(v); return isFinite(n) ? n : null; }
  function price(n) {
    if (n === null || n === undefined) return null;
    if (n === 0) return "$0";
    if (n >= 1) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 4 });
    var s = n.toPrecision(4);
    if (s.indexOf("e") >= 0) s = n.toFixed(Math.min(20, Math.ceil(-Math.log10(n)) + 3));
    return "$" + s;
  }
  function usd(n) {
    if (n === null || n === undefined) return null;
    var a = Math.abs(n);
    if (a >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
    return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  }
  function int(n) { return n === null || n === undefined ? null : Math.round(n).toLocaleString("en-US"); }
  function pctAbs(n) { return n === null || n === undefined ? null : Math.abs(n).toFixed(1) + "%"; }
  function dir(n) { return n > 0 ? "up" : n < 0 ? "down" : "flat"; }
  function signed(n) { return n === null || n === undefined ? null : (n > 0 ? "+" : "") + n.toFixed(1) + "%"; }
  function when(d) {
    if (!d || isNaN(d)) return null;
    try { return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
    catch (e) { return d.toISOString(); }
  }
  function whenFull(d) {
    try { return d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }); }
    catch (e) { return d.toISOString(); }
  }
  function ageText(ms) {
    if (ms === null || ms === undefined) return null;
    var h = ms / 36e5;
    if (h < 1) return Math.max(1, Math.round(ms / 6e4)) + " minutes";
    if (h < 48) return Math.round(h) + " hours";
    var d = h / 24;
    if (d < 60) return Math.round(d) + " days";
    return (d / 30.4).toFixed(1) + " months";
  }
  function short(a) { return a ? a.slice(0, 4) + "…" + a.slice(-4) : ""; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
  function getJSONOnce(url) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    return fetch(url, { method: "GET", credentials: "omit", cache: "no-store", signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (t) clearTimeout(t); if (!r.ok) { var e = new Error("HTTP " + r.status); e.status = r.status; throw e; } return r.json(); })
      .catch(function (e) { if (t) clearTimeout(t); throw e; });
  }
  // GeckoTerminal sometimes answers browser requests without CORS headers for a short while; retry with growing waits.
  function getJSON(url, attempt) {
    attempt = attempt || 0;
    return getJSONOnce(url).catch(function (e) {
      if (e && e.status && e.status < 500 && e.status !== 429) throw e;
      if (attempt >= 3) throw e;
      var wait = [1500, 3500, 6000][attempt];
      return new Promise(function (res) { setTimeout(res, wait); }).then(function () { return getJSON(url, attempt + 1); });
    });
  }
  function safe(p) { return p.then(function (v) { return { ok: true, v: v }; }, function (e) { return { ok: false, e: e }; }); }

  // ---------- earlier checks (this browser only) ----------
  function loadChecks() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function saveCheck(key, rec) {
    try { var all = loadChecks(); all[key] = rec; localStorage.setItem(STORE_KEY, JSON.stringify(all)); } catch (e) {}
  }

  // ---------- resolving the pasted coin ----------
  function classify(q) {
    q = q.trim().replace(/^\$/, "");
    if (/^0x[0-9a-fA-F]{40}$/.test(q)) return { kind: "evm", value: q };
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)) return { kind: "sol", value: q };
    if (/^[A-Za-z0-9 ._-]{1,30}$/.test(q)) return { kind: "ticker", value: q };
    return { kind: "bad", value: q };
  }

  function groupCandidates(pairs) {
    var map = {};
    (pairs || []).forEach(function (p) {
      var b = p.baseToken || {};
      if (!b.address) return;
      var k = p.chainId + ":" + b.address.toLowerCase();
      if (!map[k]) map[k] = { chainId: p.chainId, address: b.address, symbol: b.symbol, name: b.name, liq: 0 };
      map[k].liq += (p.liquidity && p.liquidity.usd) || 0;
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.liq - a.liq; });
  }

  function resolveTicker(t) {
    return getJSON(DS + "search?q=" + encodeURIComponent(t)).then(function (j) {
      var pairs = (j.pairs || []).filter(function (p) { return p.baseToken && (p.baseToken.symbol || "").toLowerCase() === t.toLowerCase(); });
      var c = groupCandidates(pairs);
      if (!c.length) return { status: "none" };
      // Only a single matching coin counts as clean. Same-ticker copies can fake large liquidity, so never auto-pick by size.
      if (c.length === 1) return { status: "ok", coin: c[0] };
      return { status: "many", list: c.slice(0, 5), total: c.length };
    });
  }

  // GeckoTerminal: EVM contract addresses (0x + 40 hex) go in lowercase. Solana addresses are base58
  // and case-sensitive, so they are left exactly as entered.
  function gtAddr(a) {
    return (typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a)) ? a.toLowerCase() : a;
  }

  // GeckoTerminal names some networks differently from DexScreener's chain ids.
  // DexScreener "ethereum" is GeckoTerminal "eth". Other ids used here (base, solana, bsc, ...) match.
  var GT_NETWORK = { ethereum: "eth" };
  function gtNet(chainId) {
    return Object.prototype.hasOwnProperty.call(GT_NETWORK, chainId) ? GT_NETWORK[chainId] : chainId;
  }

  // ---------- gathering data for one coin ----------
  function pickMain(pairs, addr) {
    var mine = pairs.filter(function (p) { return p.baseToken && p.baseToken.address && p.baseToken.address.toLowerCase() === addr.toLowerCase(); });
    if (!mine.length) mine = pairs.slice();
    var quoted = mine.filter(function (p) { return p.quoteToken && QUOTES.indexOf((p.quoteToken.symbol || "").toUpperCase()) >= 0; });
    var pool = (quoted.length ? quoted : mine).slice().sort(function (a, b) {
      return ((b.liquidity && b.liquidity.usd) || 0) - ((a.liquidity && a.liquidity.usd) || 0);
    });
    return { main: pool[0] || null, mine: mine };
  }

  function gather(chainId, addr) {
    var d = { chainId: chainId, address: addr, checkedAt: new Date(), notes: [] };
    var dsP = safe(getJSON(DS + "tokens/" + addr));
    var rcP = chainId === "solana" ? safe(getJSON(RC + addr + "/report")) : Promise.resolve({ ok: false, skip: true });
    var gtInfoP = safe(getJSON(GT + gtNet(chainId) + "/tokens/" + gtAddr(addr) + "/info"));
    var gtTokP = safe(getJSON(GT + gtNet(chainId) + "/tokens/" + gtAddr(addr)));
    return Promise.all([dsP, rcP, gtInfoP, gtTokP]).then(function (r) {
      var ds = r[0], rc = r[1], gi = r[2], gt = r[3];
      var pairs = ds.ok ? (ds.v.pairs || []) : [];
      if (!ds.ok) d.notes.push("DexScreener could not be reached.");
      pairs = pairs.filter(function (p) { return !chainId || p.chainId === chainId; });
      var pk = pickMain(pairs, addr);
      d.main = pk.main;
      d.pairs = pk.mine;
      if (d.main && !chainId) { chainId = d.main.chainId; d.chainId = chainId; }

      var rug = rc.ok ? rc.v : null;
      d.rug = rug;
      d.rugTried = chainId === "solana";
      var g = gi.ok && gi.v && gi.v.data ? gi.v.data.attributes : null;
      var t = gt.ok && gt.v && gt.v.data ? gt.v.data.attributes : null;
      d.gtInfo = g; d.gtTok = t;

      var m = d.main || {};
      var bt = m.baseToken || {};
      d.symbol = bt.symbol || (rug && rug.tokenMeta && rug.tokenMeta.symbol) || (t && t.symbol) || "?";
      d.name = bt.name || (rug && rug.tokenMeta && rug.tokenMeta.name) || (t && t.name) || "";
      d.price = num(m.priceUsd); if (d.price === null && t) d.price = num(t.price_usd);
      if (d.price === null && rug) d.price = num(rug.price);
      var pc = m.priceChange || {};
      d.ch = { m5: num(pc.m5), h1: num(pc.h1), h6: num(pc.h6), h24: num(pc.h24) };
      d.mcap = num(m.marketCap); if (d.mcap === null) d.mcap = num(m.fdv); if (d.mcap === null && t) d.mcap = num(t.market_cap_usd) !== null ? num(t.market_cap_usd) : num(t.fdv_usd);
      d.fdv = num(m.fdv);
      d.mainLiq = m.liquidity ? num(m.liquidity.usd) : null;
      d.mainQuote = m.quoteToken ? m.quoteToken.symbol : null;
      d.mainDex = m.dexId || null;

      // holders
      d.holders = rug ? num(rug.totalHolders) : null;
      d.holdersSrc = d.holders !== null ? "RugCheck" : null;
      if (d.holders === null && g && g.holders) { d.holders = num(g.holders.count); d.holdersSrc = "GeckoTerminal"; }

      // volume and trades across this coin's pairs
      var vol = 0, buys = 0, sells = 0, anyVol = false;
      d.pairs.forEach(function (p) {
        var v = p.volume ? num(p.volume.h24) : null; if (v !== null) { vol += v; anyVol = true; }
        var tx = p.txns && p.txns.h24;
        if (tx) { buys += tx.buys || 0; sells += tx.sells || 0; }
      });
      d.vol24 = anyVol ? vol : (m.volume ? num(m.volume.h24) : null);
      d.buys = d.pairs.length ? buys : null;
      d.sells = d.pairs.length ? sells : null;
      d.mainVol = m.volume ? num(m.volume.h24) : null;
      d.mainTx = m.txns ? m.txns.h24 : null;

      // pools and locks (RugCheck markets, Solana)
      d.pools = [];
      if (rug && rug.markets) {
        var known = rug.knownAccounts || {};
        rug.markets.forEach(function (mk) {
          var lp = mk.lp || {};
          var liq = (num(lp.quoteUSD) || 0) + (num(lp.baseUSD) || 0);
          d.pools.push({ id: mk.pubkey, type: mk.marketType, liq: liq, locked: num(lp.lpLockedPct) });
        });
        d.pools.sort(function (a, b) { return b.liq - a.liq; });
      }
      d.mainLocked = null;
      if (m.pairAddress && d.pools.length) {
        var f = d.pools.filter(function (p) { return p.id === m.pairAddress; })[0];
        if (f) d.mainLocked = f.locked;
      }
      if (d.mainLocked === null && d.pools.length && !m.pairAddress) d.mainLocked = d.pools[0].locked;
      d.totalPoolLiq = d.pools.length ? d.pools.reduce(function (s, p) { return s + p.liq; }, 0) : null;

      // top holders
      d.top10 = null; d.biggest = null; d.topList = [];
      if (rug && rug.topHolders && rug.topHolders.length) {
        var poolIds = {};
        (rug.markets || []).forEach(function (mk) { poolIds[mk.pubkey] = 1; });
        var known2 = rug.knownAccounts || {};
        var owners = rug.topHolders.filter(function (h) {
          var o = h.owner || h.address;
          var k = known2[o] || known2[h.address] || {};
          return !poolIds[o] && !poolIds[h.address] && k.type !== "AMM" && k.type !== "LOCKER";
        });
        d.topList = owners;
        d.top10 = owners.slice(0, 10).reduce(function (s, h) { return s + (num(h.pct) || 0); }, 0);
        d.biggest = owners.length ? num(owners[0].pct) : null;
      }

      // age
      var created = null;
      d.pairs.forEach(function (p) { if (p.pairCreatedAt && (created === null || p.pairCreatedAt < created)) created = p.pairCreatedAt; });
      if (rug && rug.detectedAt) { var dt = Date.parse(rug.detectedAt); if (!isNaN(dt) && (created === null || dt < created)) created = dt; }
      d.created = created;
      d.ageMs = created ? Date.now() - created : null;

      // links
      var info = null;
      d.pairs.forEach(function (p) { if (!info && p.info) info = p.info; });
      d.websites = info && info.websites ? info.websites.map(function (w) { return w.url; }) : [];
      d.socials = info && info.socials ? info.socials : [];
      if (!d.websites.length && g && g.websites) d.websites = g.websites;
      d.description = (g && g.description) || "";
      d.launchpad = rug && rug.launchpad ? rug.launchpad.name : null;
      d.chart = m.url || ("https://dexscreener.com/" + chainId + "/" + addr);

      // creator
      d.creator = rug ? rug.creator : null;
      d.creatorBal = null; d.creatorPct = null;
      if (rug && rug.creator) {
        var dec = rug.token && rug.token.decimals !== undefined ? rug.token.decimals : null;
        if (rug.creatorBalance !== null && rug.creatorBalance !== undefined && dec !== null) d.creatorBal = rug.creatorBalance / Math.pow(10, dec);
        var sup = rug.token && dec !== null ? rug.token.supply / Math.pow(10, dec) : null;
        if (d.creatorBal !== null && sup) d.creatorPct = d.creatorBal / sup * 100;
      }
      d.supply = rug && rug.token ? rug.token.supply / Math.pow(10, rug.token.decimals) : (t ? num(t.normalized_total_supply) : null);

      // linked wallet groups
      d.nets = null;
      if (rug && rug.insiderNetworks) {
        var nets = rug.insiderNetworks;
        var dec2 = rug.token ? rug.token.decimals : 0;
        var sup2 = rug.token ? rug.token.supply / Math.pow(10, dec2) : null;
        var held = nets.reduce(function (s, n) { return s + (num(n.currentHolding) || num(n.tokenAmount) || 0); }, 0) / Math.pow(10, dec2);
        d.nets = { groups: nets.length, wallets: nets.reduce(function (s, n) { return s + (n.size || 0); }, 0), pct: sup2 ? held / sup2 * 100 : null,
          biggest: nets.map(function (n) { return n.size || 0; }).sort(function (a, b) { return b - a; }).slice(0, 3) };
      } else if (rug) d.nets = { groups: 0, wallets: 0, pct: 0, biggest: [] };

      // extra calls that need the main pool: price history and recent trades
      var extra = [];
      if (m.pairAddress) {
        extra.push(function () { return safe(getJSON(GT + gtNet(chainId) + "/pools/" + m.pairAddress + "/ohlcv/day?limit=1000&currency=usd&token=" + gtAddr(addr))); });
        extra.push(function () { return safe(getJSON(GT + gtNet(chainId) + "/pools/" + m.pairAddress + "/ohlcv/hour?limit=48&currency=usd&token=" + gtAddr(addr))); });
        extra.push(function () { return safe(getJSON(GT + gtNet(chainId) + "/pools/" + m.pairAddress + "/trades")); });
      }
      // one at a time: firing these together made GeckoTerminal drop some browser requests
      var chain = Promise.resolve([]);
      extra.forEach(function (fn) { chain = chain.then(function (acc) { return fn().then(function (v) { acc.push(v); return acc; }); }); });
      return chain.then(function (x) {
        d.hist = null; d.hist24 = null; d.trades = null;
        if (x.length) {
          if (x[0].ok) d.hist = summarizeCandles(x[0].v);
          if (x[1].ok) d.hist24 = summarizeCandles(x[1].v, 24);
          if (x[2].ok && x[2].v && x[2].v.data) d.trades = x[2].v.data.map(function (z) { return z.attributes; });
        }
        return d;
      });
    });
  }

  function summarizeCandles(j, lastN) {
    try {
      var l = j.data.attributes.ohlcv_list.slice();
      if (!l.length) return null;
      if (lastN) { var cut = Date.now() / 1000 - lastN * 3600; l = l.filter(function (c) { return c[0] >= cut; }); }
      if (!l.length) return null;
      var hi = l[0], lo = l[0];
      l.forEach(function (c) { if (c[2] > hi[2]) hi = c; if (c[3] < lo[3]) lo = c; });
      var oldest = l.reduce(function (a, c) { return c[0] < a[0] ? c : a; }, l[0]);
      return { high: hi[2], highAt: new Date(hi[0] * 1000), low: lo[3], lowAt: new Date(lo[0] * 1000), since: new Date(oldest[0] * 1000), n: l.length };
    } catch (e) { return null; }
  }

  // ---------- report text ----------
  var NA = "could not be fetched";
  function moveText(n, span) {
    if (n === null || n === undefined) return span + " change " + NA;
    if (n === 0) return "flat " + span;
    return dir(n) + " " + pctAbs(n) + " " + span;
  }

  function safetyLine(d) {
    if (d.chainId !== "solana") return "Safety: RugCheck only covers Solana coins, so no safety score for this " + (d.chainId || "unknown") + " coin.";
    var r = d.rug;
    if (!r) return "Safety: RugCheck " + NA + ".";
    var score = r.score_normalised !== undefined && r.score_normalised !== null ? r.score_normalised : r.score;
    var risks = r.risks || [];
    var s = "Safety: RugCheck score " + (score !== undefined && score !== null ? score : NA) + ", ";
    s += risks.length ? risks.length + " risk" + (risks.length > 1 ? "s" : "") + " listed (" + risks.map(function (x) { return x.name; }).join("; ") + ")" : "no risks listed";
    s += ". Minting is " + (r.mintAuthority ? "ON" : "off") + " and freezing is " + (r.freezeAuthority ? "ON" : "off") + ".";
    return s;
  }

  function earlierFor(d) {
    var all = loadChecks();
    return all[(d.chainId || "") + ":" + d.address.toLowerCase()] || null;
  }

  function basicLines(d, prev) {
    var L = [];
    var p1 = "Price " + (price(d.price) || NA) + ", " + moveText(d.ch.h24, "over 24 hours") + ".";
    if (d.ageMs !== null && d.ageMs < 24 * 36e5) p1 += " The coin is less than a day old, so the 24-hour change is really since launch.";
    L.push(p1);
    if (prev && prev.price !== null && d.price !== null && prev.price > 0) {
      var c = (d.price - prev.price) / prev.price * 100;
      L.push((c === 0 ? "Unchanged" : (c > 0 ? "Up " : "Down ") + pctAbs(c)) + " since the earlier check in this browser at " + when(new Date(prev.at)) + " (" + price(prev.price) + ").");
    }
    var mc = "Market cap " + (d.mcap !== null ? "about " + usd(d.mcap) : NA) + ".";
    if (prev && prev.mcap && d.mcap !== null) mc += " Earlier check: " + usd(prev.mcap) + ".";
    mc += " Holders " + (d.holders !== null ? int(d.holders) : NA) + (d.holders !== null && d.holdersSrc ? " (" + d.holdersSrc + ")" : "") + ".";
    if (prev && prev.holders && d.holders !== null) mc = mc.replace(/\.$/, ", earlier " + int(prev.holders) + ".");
    L.push(mc);
    L.push(safetyLine(d));
    return L;
  }

  function lockedText(x) {
    if (x === null || x === undefined) return "whether it is locked " + NA;
    if (x >= 99.5) return "locked";
    if (x <= 0.5) return "not locked";
    return Math.round(x) + "% locked";
  }

  function moderateLines(d, prev) {
    var L = basicLines(d, prev);
    L.push("Short-term: " + moveText(d.ch.m5, "over 5 minutes") + ", " + moveText(d.ch.h1, "over 1 hour") + ", " + moveText(d.ch.h6, "over 6 hours") + ".");
    L.push("24-hour trading: " + (d.vol24 !== null ? "about " + usd(d.vol24) + " volume across " + d.pairs.length + " pool" + (d.pairs.length === 1 ? "" : "s") : NA) +
      (d.buys !== null ? ", " + int(d.buys) + " buys and " + int(d.sells) + " sells" : "") + ".");
    L.push("Main pool" + (d.mainDex ? " (" + d.mainDex + (d.mainQuote ? " / " + d.mainQuote : "") + ")" : "") + " liquidity " +
      (d.mainLiq !== null ? "about " + usd(d.mainLiq) : NA) + ", " + (d.chainId === "solana" ? lockedText(d.mainLocked) : "lock status " + NA + " (RugCheck is Solana only)") + ".");
    L.push("Top 10 holders, not counting pools: " + (d.top10 !== null ? "about " + d.top10.toFixed(2) + "%" : NA) + ".");
    L.push("Age: " + (d.ageMs !== null ? "about " + ageText(d.ageMs) + " (first seen " + when(new Date(d.created)) + ")" : NA) + ".");
    L.push("Contract: " + d.address + " (" + d.chainId + ")");
    return L;
  }

  function section(title, lines) { return { title: title, lines: lines }; }

  function fullSections(d, prev) {
    var S = [];
    var sym = d.symbol;
    // summary = moderate
    S.push(section("Summary", moderateLines(d, prev)));

    var w = [];
    w.push(sym + (d.name && d.name !== sym ? " (" + d.name + ")" : "") + " is a coin on " + d.chainId + (d.launchpad ? ", launched on " + d.launchpad : "") + ".");
    w.push(d.description ? "Description from GeckoTerminal: \"" + d.description.trim().slice(0, 300) + "\"" : "No description was found in the public data.");
    w.push("Website: " + (d.websites.length ? d.websites.join(", ") : "none listed") + ".");
    S.push(section("What it is", w));

    var a = [];
    a.push(d.ageMs !== null ? "About " + ageText(d.ageMs) + " old. First seen " + whenFull(new Date(d.created)) + "." : "Age " + NA + ".");
    S.push(section("Age", a));

    var p = [];
    p.push("Price " + (price(d.price) || NA) + ". Market cap " + (usd(d.mcap) || NA) + (d.fdv !== null && d.mcap !== null && Math.abs(d.fdv - d.mcap) / d.mcap > 0.02 ? ". Fully diluted value " + usd(d.fdv) : "") + ".");
    p.push("Changes: " + moveText(d.ch.m5, "over 5 minutes") + ", " + moveText(d.ch.h1, "over 1 hour") + ", " + moveText(d.ch.h6, "over 6 hours") + ", " + moveText(d.ch.h24, "over 24 hours") + ".");
    if (d.hist24) p.push("Last 24 hours in the main pool: high " + price(d.hist24.high) + " (around " + when(d.hist24.highAt) + "), low " + price(d.hist24.low) + " (around " + when(d.hist24.lowAt) + ").");
    else p.push("24-hour high and low " + NA + ".");
    if (d.hist) {
      var s = "Since " + when(d.hist.since) + " in the main pool: high " + price(d.hist.high) + " (around " + when(d.hist.highAt) + "), low " + price(d.hist.low) + " (around " + when(d.hist.lowAt) + ").";
      if (d.price !== null && d.hist.high > 0) s += " The current price is " + ((1 - d.price / d.hist.high) * 100).toFixed(0) + "% below that high.";
      p.push(s);
    } else p.push("Longer price history " + NA + ".");
    if (d.supply !== null) p.push("Supply: " + int(d.supply) + " " + sym + ".");
    S.push(section("Price", p));

    var t = [];
    t.push("Across " + d.pairs.length + " pool" + (d.pairs.length === 1 ? "" : "s") + ", 24-hour volume is " + (d.vol24 !== null ? "about " + usd(d.vol24) : NA) +
      (d.buys !== null ? ", with " + int(d.buys) + " buys and " + int(d.sells) + " sells" : "") + ".");
    if (d.mainVol !== null) t.push("Main pool: " + usd(d.mainVol) + " in 24 hours" + (d.mainTx ? ", " + int(d.mainTx.buys) + " buys and " + int(d.mainTx.sells) + " sells" : "") + ".");
    if (d.buys !== null && d.sells !== null) t.push(d.buys > d.sells ? "Buys outnumber sells." : d.sells > d.buys ? "Sells outnumber buys." : "Buys and sells are about equal.");
    S.push(section("Trading, last 24 hours", t));

    var l = [];
    if (d.chainId !== "solana") {
      l.push("Main pool liquidity " + (d.mainLiq !== null ? "about " + usd(d.mainLiq) : NA) + ". Pool-by-pool lock status " + NA + " (RugCheck is Solana only).");
      d.pairs.slice().sort(function (x, y) { return ((y.liquidity && y.liquidity.usd) || 0) - ((x.liquidity && x.liquidity.usd) || 0); }).slice(0, 6).forEach(function (pp) {
        l.push((pp.dexId || "pool") + " / " + (pp.quoteToken ? pp.quoteToken.symbol : "?") + ": " + (pp.liquidity ? usd(num(pp.liquidity.usd)) : NA) + ".");
      });
    } else if (d.pools.length) {
      var shown = d.pools.filter(function (x) { return x.liq >= 1; });
      shown.slice(0, 8).forEach(function (x, i) {
        l.push((i === 0 ? "Largest pool" : "Pool " + (i + 1)) + " (" + x.type + "): " + usd(x.liq) + ", " + lockedText(x.locked) + ".");
      });
      if (shown.length > 8) l.push((shown.length - 8) + " smaller pools not listed.");
      l.push("All pools together: about " + usd(d.totalPoolLiq) + ".");
    } else l.push("Pool list " + NA + ". Main pool liquidity " + (d.mainLiq !== null ? "about " + usd(d.mainLiq) : NA) + ".");
    S.push(section("Liquidity", l));

    var h = [];
    h.push("Holders: " + (d.holders !== null ? int(d.holders) + " (" + d.holdersSrc + ")" : NA) + ".");
    if (d.gtInfo && d.gtInfo.holders && d.holdersSrc === "RugCheck" && num(d.gtInfo.holders.count) !== null && num(d.gtInfo.holders.count) !== d.holders)
      h.push("GeckoTerminal counts " + int(num(d.gtInfo.holders.count)) + " holders, so the sites disagree.");
    h.push("Top 10 holders, not counting pools: " + (d.top10 !== null ? "about " + d.top10.toFixed(2) + "%" : NA) + ".");
    h.push("Biggest holder, not counting pools: " + (d.biggest !== null ? d.biggest.toFixed(2) + "%" : NA) + ".");
    if (d.trades && d.trades.length) {
      var ts = d.trades.slice().sort(function (x, y) { return (num(y.volume_in_usd) || 0) - (num(x.volume_in_usd) || 0); }).slice(0, 3);
      var first = d.trades.reduce(function (a, x) { return x.block_timestamp < a ? x.block_timestamp : a; }, d.trades[0].block_timestamp);
      h.push("Largest trades in the main pool since " + when(new Date(first)) + ": " + ts.map(function (x) {
        return "a " + x.kind + " of about " + usd(num(x.volume_in_usd)) + " at " + when(new Date(x.block_timestamp));
      }).join("; ") + ".");
      h.push("Wallet-to-wallet transfers and moves by specific large holders " + NA + " from these public APIs.");
    } else h.push("Recent large moves " + NA + ".");
    S.push(section("Holders", h));

    var c = [];
    if (d.chainId !== "solana") c.push("Creator wallet details " + NA + " (RugCheck is Solana only).");
    else if (!d.creator) c.push("Creator wallet " + NA + ".");
    else {
      c.push("Creator wallet " + short(d.creator) + " holds " + (d.creatorBal !== null ? int(d.creatorBal) + " " + sym + (d.creatorPct !== null ? " (" + d.creatorPct.toFixed(3) + "%)" : "") : NA) + ".");
      c.push("Whether the creator has sold " + NA + ": that needs the wallet's transaction history, which these public APIs do not give.");
    }
    S.push(section("Creator wallet", c));

    var sf = [safetyLine(d)];
    if (d.rug) {
      sf.push("RugCheck marks it as " + (d.rug.rugged ? "RUGGED" : "not rugged") + ". Token details " + (d.rug.tokenMeta && d.rug.tokenMeta.mutable ? "can be changed" : "cannot be changed") + "." +
        (d.rug.transferFee && num(d.rug.transferFee.pct) ? " Transfer fee " + d.rug.transferFee.pct + "%." : " No transfer fee."));
      if (d.nets) {
        sf.push(d.nets.groups ? "RugCheck flags " + d.nets.groups + " group" + (d.nets.groups > 1 ? "s" : "") + " of wallets linked by transfers, " + int(d.nets.wallets) + " wallets in all" +
          (d.nets.pct !== null ? ", holding about " + d.nets.pct.toFixed(1) + "% of the supply" : "") + (d.nets.biggest.length ? ". Biggest groups: " + d.nets.biggest.join(", ") + " wallets" : "") + "."
          : "RugCheck flags no groups of linked wallets.");
      }
      if (d.sells !== null) sf.push(d.sells > 0 ? "Sells are going through (" + int(d.sells) + " in 24 hours), so it does not look blocked from selling." : "No sells in 24 hours, so selling could not be checked.");
    }
    S.push(section("Safety", sf));

    var so = [];
    if (d.socials.length) d.socials.forEach(function (x) { so.push((x.type || "link") + ": " + x.url); });
    if (d.websites.length) d.websites.forEach(function (x) { so.push("website: " + x); });
    if (!so.length) so.push("No social accounts listed in the public data.");
    so.push("Posts and follower counts are not read by this widget.");
    S.push(section("Social", so));

    var lk = ["Chart: " + d.chart];
    if (d.chainId === "solana") lk.push("Safety page: https://rugcheck.xyz/tokens/" + d.address);
    S.push(section("Links", lk));

    var strong = [], risky = [];
    if (d.rug) {
      if (!d.rug.mintAuthority) strong.push("minting is off"); else risky.push("minting is still on");
      if (!d.rug.freezeAuthority) strong.push("freezing is off"); else risky.push("freezing is still on");
      if (!(d.rug.risks || []).length) strong.push("RugCheck lists no risks"); else risky.push("RugCheck lists " + d.rug.risks.length + " risk" + (d.rug.risks.length > 1 ? "s" : ""));
      if (d.mainLocked !== null) { if (d.mainLocked >= 99.5) strong.push("the main pool's liquidity is locked"); else risky.push("the main pool's liquidity is " + lockedText(d.mainLocked)); }
      if (d.nets && d.nets.groups && d.nets.pct !== null && d.nets.pct >= 10) risky.push("linked wallet groups hold about " + d.nets.pct.toFixed(1) + "% of the supply");
      if (d.creatorBal === 0) risky.push("the creator wallet holds none of the coin");
    }
    if (d.top10 !== null) (d.top10 < 25 ? strong : risky).push("the top 10 holders own about " + d.top10.toFixed(1) + "%");
    if (d.ch.h24 !== null && d.ch.h24 <= -20) risky.push("the price is down " + pctAbs(d.ch.h24) + " over 24 hours");
    if (d.ch.h24 !== null && d.ch.h24 >= 20) strong.push("the price is up " + pctAbs(d.ch.h24) + " over 24 hours");
    if (d.ageMs !== null && d.ageMs < 7 * 24 * 36e5) risky.push("the coin is only about " + ageText(d.ageMs) + " old");
    if (d.mainLiq !== null && d.mainLiq < 20000) risky.push("main pool liquidity is thin at about " + usd(d.mainLiq));
    var bl = [];
    bl.push("Strong points: " + (strong.length ? strong.join(", ") + "." : "none stood out in the data that could be fetched."));
    bl.push("Risks: " + (risky.length ? risky.join(", ") + "." : "none stood out in the data that could be fetched."));
    bl.push("This is not a buy or sell recommendation.");
    S.push(section("Bottom line", bl));
    return S;
  }

  // ---------- NIKO card (version 1 content, kept) ----------
  function nikoLive() {
    var base = GT + NIKO_NETWORK;
    return Promise.all([
      getJSON(base + "/pools/" + NIKO_POOL),
      getJSON(base + "/tokens/" + NIKO_TOKEN),
      getJSON(base + "/tokens/" + NIKO_TOKEN + "/info").catch(function () { return null; })
    ]).then(function (res) {
      var pool = res[0] && res[0].data && res[0].data.attributes;
      var tok = res[1] && res[1].data && res[1].data.attributes;
      var info = res[2] && res[2].data && res[2].data.attributes;
      if (!pool) throw new Error("no pool data");
      return {
        price: num(pool.base_token_price_usd),
        change24: pool.price_change_percentage ? num(pool.price_change_percentage.h24) : null,
        liquidity: num(pool.reserve_in_usd),
        volume24: pool.volume_usd ? num(pool.volume_usd.h24) : null,
        holders: info && info.holders ? num(info.holders.count) : null,
        fdv: tok ? num(tok.fdv_usd) : null
      };
    });
  }

  // ---------- UI ----------
  function buildShell(root, opts) {
    root.classList.add("oracle-widget");
    if (opts.phone) root.classList.add("oracle-phone");
    root.setAttribute("role", "region");
    root.setAttribute("aria-label", "Oracle coin reports");
    root.textContent = "";

    var head = el("div", "oracle-head");
    var title = el("h3", "oracle-title");
    title.innerHTML = '<svg class="oracle-eye" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="12" rx="10" ry="6.5" fill="none" stroke="#2b9eff" stroke-width="1.8"/><circle cx="12" cy="12" r="3.2" fill="#2b9eff"/></svg>';
    title.appendChild(document.createTextNode("Oracle"));
    head.appendChild(title);
    head.appendChild(el("span", "oracle-tag", "Read-only"));
    root.appendChild(head);

    // NIKO card
    var card = el("div", "oracle-niko");
    card.appendChild(el("p", "oracle-sub", "$NIKO on Base · main pool NIKO / WETH"));
    var prow = el("div", "oracle-price-row");
    var p = el("span", "oracle-price", "—"); p.setAttribute("data-oracle", "price");
    var c = el("span", "oracle-change", "24h —"); c.setAttribute("data-oracle", "change");
    prow.appendChild(p); prow.appendChild(c);
    card.appendChild(prow);
    var grid = el("dl", "oracle-grid");
    [["liquidity", "Pool liquidity"], ["volume", "24h volume"], ["holders", "Holders"], ["fdv", "Fully diluted value"]].forEach(function (pair) {
      var box = el("div", "oracle-stat");
      box.appendChild(el("dt", null, pair[1]));
      var dd = el("dd", null, "—"); dd.setAttribute("data-oracle", pair[0]);
      box.appendChild(dd);
      grid.appendChild(box);
    });
    card.appendChild(grid);
    var foot = el("div", "oracle-foot");
    var status = el("p", "oracle-status", "Loading…"); status.setAttribute("data-oracle", "status");
    var link = el("a", null, "Chart on GeckoTerminal ↗");
    link.href = "https://www.geckoterminal.com/base/pools/" + NIKO_POOL; link.target = "_blank"; link.rel = "noopener noreferrer";
    foot.appendChild(status); foot.appendChild(link);
    card.appendChild(foot);
    root.appendChild(card);

    // lookup
    var look = el("div", "oracle-lookup");
    var lab = el("label", "oracle-label", "Paste a coin contract address (or a ticker)");
    lab.htmlFor = "oracle-input";
    look.appendChild(lab);
    var form = el("form", "oracle-form");
    form.setAttribute("autocomplete", "off");
    var inp = el("input", "oracle-input");
    inp.id = "oracle-input"; inp.type = "text"; inp.placeholder = "Contract address or ticker";
    inp.setAttribute("spellcheck", "false"); inp.setAttribute("autocapitalize", "off"); inp.setAttribute("autocorrect", "off");
    var btn = el("button", "oracle-btn", "Check"); btn.type = "submit";
    form.appendChild(inp); form.appendChild(btn);
    look.appendChild(form);
    var msg = el("p", "oracle-msg"); msg.hidden = true; msg.setAttribute("role", "status");
    look.appendChild(msg);
    var picks = el("div", "oracle-picks"); picks.hidden = true;
    look.appendChild(picks);
    root.appendChild(look);

    var out = el("div", "oracle-report-wrap"); out.hidden = true;
    var tabs = el("div", "oracle-tabs"); tabs.setAttribute("role", "tablist");
    [["basic", "1 · Basic"], ["moderate", "2 · Moderate"], ["full", "3 · Full"]].forEach(function (t) {
      var b = el("button", "oracle-tab", t[1]); b.type = "button"; b.setAttribute("data-level", t[0]); b.setAttribute("role", "tab");
      tabs.appendChild(b);
    });
    out.appendChild(tabs);
    var rep = el("div", "oracle-report"); rep.setAttribute("aria-live", "polite");
    out.appendChild(rep);
    root.appendChild(out);
    return { inp: inp, form: form, msg: msg, picks: picks, out: out, tabs: tabs, rep: rep, btn: btn };
  }

  function setN(root, key, text) { var e = root.querySelector('[data-oracle="' + key + '"]'); if (e) e.textContent = text; }

  function renderNiko(root, d, source, w) {
    setN(root, "price", price(d.price) || "—");
    var ch = root.querySelector('[data-oracle="change"]');
    if (ch) {
      ch.textContent = "24h " + (signed(d.change24) || "—");
      ch.classList.toggle("is-up", d.change24 !== null && d.change24 > 0);
      ch.classList.toggle("is-down", d.change24 !== null && d.change24 < 0);
    }
    setN(root, "liquidity", usd(d.liquidity) || "—");
    setN(root, "volume", usd(d.volume24) || "—");
    setN(root, "holders", int(d.holders) || "—");
    setN(root, "fdv", usd(d.fdv) || "—");
    setN(root, "status", source + " · " + whenFull(w));
  }

  function renderReport(ui, d, level, prev) {
    ui.rep.textContent = "";
    Array.prototype.forEach.call(ui.tabs.children, function (b) {
      var on = b.getAttribute("data-level") === level;
      b.classList.toggle("is-active", on); b.setAttribute("aria-selected", on ? "true" : "false");
    });
    var names = { basic: "Basic", moderate: "Moderate", full: "Full" };
    ui.rep.appendChild(el("h4", "oracle-rep-title", names[level] + " report: " + d.symbol + (d.name && d.name !== d.symbol ? " (" + d.name + ")" : "")));
    ui.rep.appendChild(el("p", "oracle-rep-meta", "Checked " + whenFull(d.checkedAt) + " · live public data"));
    function lines(arr) { arr.forEach(function (x) { ui.rep.appendChild(el("p", "oracle-line", x)); }); }
    if (level === "basic") lines(basicLines(d, prev));
    else if (level === "moderate") lines(moderateLines(d, prev));
    else fullSections(d, prev).forEach(function (s) {
      ui.rep.appendChild(el("h5", "oracle-sec", s.title));
      lines(s.lines);
    });
    if (d.notes.length) lines(d.notes);
  }

  function start(root, opts) {
    var ui = buildShell(root, opts || {});
    var fallback = root.getAttribute("data-oracle-fallback");
    var current = null, prev = null, level = "basic";

    function updateNiko() {
      return nikoLive().then(function (d) { renderNiko(root, d, "Live from GeckoTerminal", new Date()); }).catch(function () {
        if (!fallback) { setN(root, "status", "Live data unavailable right now"); return; }
        return getJSON(fallback).then(function (s) {
          renderNiko(root, { price: num(s.price_usd), change24: num(s.change_24h_pct), liquidity: num(s.liquidity_usd), volume24: num(s.volume_24h_usd), holders: num(s.holders), fdv: num(s.fdv_usd) },
            "Saved snapshot (live data unavailable)", s.fetched_at ? new Date(s.fetched_at) : new Date());
        }).catch(function () { setN(root, "status", "Live data unavailable right now"); });
      });
    }
    updateNiko();
    setInterval(function () { if (!document.hidden) updateNiko(); }, 300000);

    function say(t) { ui.msg.hidden = !t; ui.msg.textContent = t || ""; }

    function showCoin(chainId, addr) {
      say("Looking up…");
      ui.out.hidden = true;
      ui.picks.hidden = true;
      ui.btn.disabled = true;
      return gather(chainId, addr).then(function (d) {
        ui.btn.disabled = false;
        if (!d.main && d.price === null) { say("No public market data was found for that coin."); ui.out.hidden = true; return; }
        var key = (d.chainId || "") + ":" + d.address.toLowerCase();
        prev = earlierFor(d);
        saveCheck(key, { at: d.checkedAt.getTime(), price: d.price, mcap: d.mcap, holders: d.holders });
        current = d; level = "basic";
        say("");
        ui.out.hidden = false;
        renderReport(ui, current, level, prev);
      }).catch(function (e) {
        ui.btn.disabled = false;
        say("The lookup failed: " + (e && e.message ? e.message : "network error") + ".");
      });
    }

    // for EVM addresses, find the chain from DexScreener first
    function showAddress(addr, hintChain) {
      if (hintChain) return showCoin(hintChain, addr);
      if (classify(addr).kind === "sol") return showCoin("solana", addr);
      return getJSON(DS + "tokens/" + addr).then(function (j) {
        var ps = (j.pairs || []).filter(function (p) { return p.baseToken && p.baseToken.address.toLowerCase() === addr.toLowerCase(); });
        var c = groupCandidates(ps);
        return showCoin(c.length ? c[0].chainId : null, addr);
      }, function () { return showCoin(null, addr); });
    }

    ui.form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var q = classify(ui.inp.value || "");
      if (!ui.inp.value.trim()) { say("Paste a contract address or ticker first."); return; }
      if (q.kind === "bad") { say("That doesn't look like a contract address or ticker."); ui.picks.hidden = true; return; }
      if (q.kind !== "ticker") return showAddress(q.value);
      say("Looking up…");
      ui.out.hidden = true;
      ui.picks.hidden = true;
      resolveTicker(q.value).then(function (r) {
        if (r.status === "none") { say("No coin with the ticker " + q.value.toUpperCase() + " was found. Try the contract address."); return; }
        if (r.status === "ok") return showAddress(r.coin.address, r.coin.chainId);
        say(r.total + " coins use the ticker " + q.value.toUpperCase() + ". Pick one" + (r.total > 5 ? " (top 5 by listed liquidity)" : "") + ", or paste the contract address to be sure.");
        ui.picks.textContent = "";
        r.list.forEach(function (c) {
          var b = el("button", "oracle-pick", c.symbol + " · " + c.name + " · " + c.chainId + " · " + short(c.address) + " · liquidity " + usd(c.liq));
          b.type = "button";
          b.addEventListener("click", function () { showAddress(c.address, c.chainId); });
          ui.picks.appendChild(b);
        });
        ui.picks.hidden = false;
      }).catch(function () { say("Ticker search failed. Try the contract address."); });
    });

    ui.tabs.addEventListener("click", function (ev) {
      var b = ev.target.closest ? ev.target.closest(".oracle-tab") : null;
      if (!b || !current) return;
      level = b.getAttribute("data-level");
      renderReport(ui, current, level, prev);
    });
  }

  function init() {
    var root = document.getElementById("oracle-widget");
    if (root && !root.getAttribute("data-oracle-ready")) {
      root.setAttribute("data-oracle-ready", "1");
      start(root, { phone: root.getAttribute("data-oracle-layout") === "phone" });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
