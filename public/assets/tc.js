// Shared header for every Members' Corner page. Put <div id="tc-top"></div>
// where the header should go and load this file.
(function () {
  var LOGO = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-8 -8 485.57 74\" role=\"img\" aria-label=\"Torghatten Capital\"><g transform=\"translate(0 0) scale(1.0) translate(0 -28.0)\"><path d=\"M6 76 C10 72 18 62 26 54 C32 47 40 40 50 36 C58 33 70 32 78 36 C85 40 90 46 95 52 C100 58 108 67 114 76 Z M52 54 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0 Z\" fill=\"currentColor\" fill-rule=\"evenodd\"/><rect x=\"2\" y=\"80.5\" width=\"116\" height=\"3\" fill=\"var(--brand)\"/></g><path transform=\"translate(143.226 31.872) scale(0.018000 -0.018000)\" d=\"M792 1236V105L955 52V0H411V52L573 105V1236H243L112 960L43 969L89 1426H129L239 1352H1129L1239 1426H1279L1325 969L1256 960L1125 1236Z\" fill=\"currentColor\"/><path transform=\"translate(175.050 31.872) scale(0.018000 -0.018000)\" d=\"M786 1374Q939 1374 1065.0 1323.5Q1191 1273 1282.5 1181.0Q1374 1089 1423.5 961.0Q1473 833 1473 678Q1473 523 1422.5 395.0Q1372 267 1279.5 173.5Q1187 80 1060.0 29.0Q933 -22 779 -22Q627 -22 500.5 28.5Q374 79 283.0 171.5Q192 264 142.0 392.0Q92 520 92 674Q92 829 142.5 957.5Q193 1086 286.0 1179.5Q379 1273 506.0 1323.5Q633 1374 786 1374ZM791 97Q930 97 1031.0 161.5Q1132 226 1186.5 346.5Q1241 467 1241 638Q1241 837 1183.0 974.5Q1125 1112 1019.5 1183.5Q914 1255 774 1255Q635 1255 534.0 1191.0Q433 1127 378.5 1006.0Q324 885 324 715Q324 517 382.5 379.0Q441 241 546.5 169.0Q652 97 791 97Z\" fill=\"currentColor\"/><path transform=\"translate(210.420 31.872) scale(0.018000 -0.018000)\" d=\"M463 1352H707Q876 1352 978.5 1307.0Q1081 1262 1128.0 1185.0Q1175 1108 1175 1013Q1175 923 1136.0 852.5Q1097 782 1020 736Q952 696 856 679Q915 672 954 654Q1001 632 1031.0 586.5Q1061 541 1085 466L1168 214Q1190 149 1211.0 119.0Q1232 89 1260.5 81.5Q1289 74 1333 74V-1Q1225 -8 1158.0 -5.5Q1091 -3 1051.5 16.0Q1012 35 989.5 73.5Q967 112 948 177L870 426Q846 503 823.5 546.0Q801 589 766.0 606.5Q731 624 670 624H463V105L622 52V0H84V52L244 105V1247L84 1300V1352ZM679 737Q799 737 875.5 800.0Q952 863 952 987Q952 1067 918.0 1122.5Q884 1178 806.0 1207.0Q728 1236 596 1236H463V737Z\" fill=\"currentColor\"/><path transform=\"translate(241.776 31.872) scale(0.018000 -0.018000)\" d=\"M1340 185 1380 106V85Q1309 52 1224.5 28.0Q1140 4 1047.0 -9.0Q954 -22 857 -22Q681 -22 539.5 24.0Q398 70 298.0 158.5Q198 247 145.0 374.5Q92 502 92 664Q93 880 186.5 1040.0Q280 1200 457.0 1287.0Q634 1374 884 1374Q960 1374 1029 1365Q1079 1358 1136 1344L1231 1417H1272L1324 936L1254 927L1114 1193Q1068 1218 1023 1232Q944 1257 845 1257Q715 1257 617.0 1222.5Q519 1188 453.5 1120.5Q388 1053 355.0 955.5Q322 858 322 732Q321 524 391.0 381.5Q461 239 584.5 166.5Q708 94 868 94Q933 94 996.0 105.0Q1059 116 1113 138Q1117 140 1121 141V503L937 560V612H1473V560L1340 507Z\" fill=\"currentColor\"/><path transform=\"translate(276.336 31.872) scale(0.018000 -0.018000)\" d=\"M463 105 623 52V0H84V52L244 105V1247L84 1300V1352H623V1300L463 1247V748H1170V1247L1010 1300V1352H1548V1300L1388 1247V105L1548 52V0H1010V52L1170 105V631H463Z\" fill=\"currentColor\"/><path transform=\"translate(312.930 31.872) scale(0.018000 -0.018000)\" d=\"M1323 107 1478 52V0H917V52L1089 105L935 478H421L276 105L440 52V0H-11V52L145 105L657 1368H791ZM888 590 669 1120 464 590Z\" fill=\"currentColor\"/><path transform=\"translate(346.482 31.872) scale(0.018000 -0.018000)\" d=\"M792 1236V105L955 52V0H411V52L573 105V1236H243L112 960L43 969L89 1426H129L239 1352H1129L1239 1426H1279L1325 969L1256 960L1125 1236Z\" fill=\"currentColor\"/><path transform=\"translate(378.306 31.872) scale(0.018000 -0.018000)\" d=\"M792 1236V105L955 52V0H411V52L573 105V1236H243L112 960L43 969L89 1426H129L239 1352H1129L1239 1426H1279L1325 969L1256 960L1125 1236Z\" fill=\"currentColor\"/><path transform=\"translate(410.130 31.872) scale(0.018000 -0.018000)\" d=\"M934 969V448H843L822 652H463V115H1012L1179 406L1240 396L1164 -66H1124L1014 0H84V52L244 105V1247L84 1300V1352H999L1110 1410H1146L1204 969L1137 961L992 1237H463V766H822L843 969Z\" fill=\"currentColor\"/><path transform=\"translate(440.874 31.872) scale(0.018000 -0.018000)\" d=\"M246 105V1233L79 1301V1352H482L1204 335V1247L1031 1300V1352H1481V1300L1322 1247V-13H1190L364 1151V105L537 52V0H87V52Z\" fill=\"currentColor\"/><path transform=\"translate(143.340 50.248) scale(0.012000 -0.012000)\" d=\"M348 -12Q257 -12 191.0 28.5Q125 69 90.0 148.0Q55 227 55 345Q55 462 90.0 543.5Q125 625 191.0 667.5Q257 710 348 710Q438 710 499.5 670.0Q561 630 597 552L502 500Q484 550 446.5 579.5Q409 609 348 609Q267 609 221.0 553.0Q175 497 175 400V293Q175 197 221.0 143.0Q267 89 348 89Q410 89 450.0 121.5Q490 154 509 205L600 150Q565 75 501.5 31.5Q438 -12 348 -12Z\" fill=\"currentColor\"/><path transform=\"translate(157.188 50.248) scale(0.012000 -0.012000)\" d=\"M638 0H520L459 189H198L136 0H22L260 698H401ZM431 286 362 493 330 594H325L293 493L224 286Z\" fill=\"currentColor\"/><path transform=\"translate(171.348 50.248) scale(0.012000 -0.012000)\" d=\"M199 0H86V698H386Q450 698 495.5 672.0Q541 646 565.0 599.0Q589 552 589 488Q589 425 565.0 378.0Q541 331 495.5 304.5Q450 278 386 278H199ZM199 599V377H379Q407 377 427.5 387.0Q448 397 459.0 416.5Q470 436 470 464V512Q470 541 459.0 560.0Q448 579 427.5 589.0Q407 599 379 599Z\" fill=\"currentColor\"/><path transform=\"translate(185.112 50.248) scale(0.012000 -0.012000)\" d=\"M358 0H56V92H150V606H56V698H358V606H263V92H358Z\" fill=\"currentColor\"/><path transform=\"translate(196.320 50.248) scale(0.012000 -0.012000)\" d=\"M553 598H345V0H232V598H24V698H553Z\" fill=\"currentColor\"/><path transform=\"translate(209.484 50.248) scale(0.012000 -0.012000)\" d=\"M638 0H520L459 189H198L136 0H22L260 698H401ZM431 286 362 493 330 594H325L293 493L224 286Z\" fill=\"currentColor\"/><path transform=\"translate(223.644 50.248) scale(0.012000 -0.012000)\" d=\"M483 0H86V698H199V100H483Z\" fill=\"currentColor\"/></svg>";
  var TOOLS = [
    { href: "/reverse-dcf", label: "Reverse DCF", members: true },
    { href: "/attention", label: "Attention score", members: true },
    { href: "/compounding", label: "Compounding", members: true },
    { href: "/diversification", label: "How many stocks?", members: true },
    { href: "/held", label: "Would you have held?", members: true },
    { href: "/moat", label: "Moat test", members: true },
    { href: "/kelly", label: "Kelly sizer", members: true, admin: true },
    { href: "/books", label: "Shelf Compass", members: true },
    { href: "/academy", label: "Academy", members: true, admin: true }
  ];
  var LOCK = '<svg class="tc-lock" viewBox="0 0 12 14" aria-label="Members only" role="img"><rect x="1" y="6" width="10" height="7.5" rx="1.5" fill="currentColor"/><path d="M3.5 6V4.2a2.5 2.5 0 0 1 5 0V6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
  sky();
  var el = document.getElementById("tc-top");
  if (!el) return;
  var here = location.pathname.replace(/\/index\.html$/, "").replace(/\/$/, "") || "/";
  if (here.indexOf("/academy") === 0) here = "/academy";
  var nav = TOOLS.map(function (t) {
    return '<a href="' + t.href + '"' + (t.admin ? ' data-admin hidden' : "") + (here === t.href ? ' aria-current="page"' : "") + ">" + t.label + (t.members ? LOCK : "") + "</a>";
  }).join("");
  el.className = "tc-top";
  el.innerHTML =
    '<div class="tc-bar"><a class="tc-brand" href="/" aria-label="Torghatten Capital, Members\u2019 Corner">' + LOGO + "</a>" +
    '<a class="tc-corner" id="tc-acct" href="/join">Member sign-in</a></div>' +
    (el.hasAttribute("data-nav") ? '<nav class="tc-nav" aria-label="Tools">' + nav + "</nav>" : "");
  // Who's signed in. The server decides access; this only changes the label.
  fetch("/api/me").then(function (r) { return r.json(); }).then(function (me) {
    var a = document.getElementById("tc-acct");
    document.documentElement.classList.toggle("tc-member", !!me.member);
    // Admin-only items (the Academy while it's in progress) appear only for the admin session.
    if (me.admin) document.querySelectorAll("[data-admin]").forEach(function (n) { n.hidden = false; });
    if (a && me.member) { a.href = "/api/logout"; a.textContent = "Sign out"; a.title = me.email ? "Signed in as " + me.email : "Signed in"; }
  }).catch(function () {});
  window.TC_LOCK = LOCK;

  // Night sky from the covers: a dotted wave landscape and drifting bokeh,
  // tinted by the page's accent colour. Draws once if motion is reduced.
  function sky() {
    if (document.getElementById("tc-sky")) return;
    var c = document.createElement("canvas");
    c.id = "tc-sky"; c.setAttribute("aria-hidden", "true");
    document.body.prepend(c);
    var ctx = c.getContext("2d");
    if (!ctx) return;
    var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    var rgb = (getComputedStyle(document.body).getPropertyValue("--glow-rgb") || "157,200,255").trim();
    var W, H, dpr, bokeh = [], t0 = performance.now(), last = 0;
    function size() {
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      W = innerWidth; H = innerHeight;
      c.width = W * dpr; c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bokeh = [];
      var n = Math.round(Math.min(22, W / 60));
      for (var i = 0; i < n; i++) bokeh.push({ x: Math.random() * W, y: Math.random() * H * 0.85, r: 2 + Math.random() * 9, a: 0.05 + Math.random() * 0.16, s: 0.05 + Math.random() * 0.18, p: Math.random() * 6.28 });
    }
    function frame(now) {
      if (!still) requestAnimationFrame(frame);
      if (document.hidden || now - last < 33) return;
      last = now;
      var t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      // bokeh
      for (var i = 0; i < bokeh.length; i++) {
        var b = bokeh[i], y = (b.y - t * b.s * 10 + H) % H, x = b.x + Math.sin(t * 0.2 + b.p) * 12;
        var g = ctx.createRadialGradient(x, y, 0, x, y, b.r * 2.2);
        g.addColorStop(0, "rgba(" + rgb + "," + b.a + ")"); g.addColorStop(1, "rgba(" + rgb + ",0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, b.r * 2.2, 0, 6.283); ctx.fill();
      }
      // dotted wave landscape
      var rows = 30, horizon = H * 0.7;
      for (var r = 0; r < rows; r++) {
        var z = r / (rows - 1), persp = 0.35 + z * 1.4;
        var yBase = horizon + Math.pow(z, 1.6) * H * 0.42;
        var gap = 7 + z * 9, cols = Math.ceil(W * 1.6 / gap);
        ctx.fillStyle = "rgba(" + rgb + "," + (0.05 + z * 0.33).toFixed(3) + ")";
        var sz = 0.6 + z * 1.1;
        for (var k = 0; k < cols; k++) {
          var xw = -W * 0.3 + k * gap;
          var y = yBase + (Math.sin(xw * 0.006 + t * 0.35 + z * 4) * 14 + Math.sin(xw * 0.013 - t * 0.22 + z * 7) * 7) * persp;
          ctx.fillRect(xw, y, sz, sz);
        }
      }
    }
    size();
    addEventListener("resize", function () { size(); if (still) frame(performance.now() + 99); });
    requestAnimationFrame(frame);
  }
})();
