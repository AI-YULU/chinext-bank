function weekKey(iso) {
  const d = new Date(iso + "T00:00:00Z");
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - day + 1);
  return d.toISOString().slice(0, 10);
}

function pctLabel(from, to) {
  if (!from) return "—";
  const n = (to / from - 1) * 100;
  const body = Math.abs(n).toFixed(1) + "%";
  if (n > 0.05) return "+" + body;
  if (n < -0.05) return "−" + body;
  return "0%";
}

function drawProfit(svg, book) {
  if (!svg || !book.days.length) return;
  const W = 1000;
  const H = 520;
  const PL = 56;
  const PR = 20;
  const top = 28;
  const bottom = 36;
  const plotW = W - PL - PR;
  const plotH = H - top - bottom;
  const n = book.days.length;
  const xOf = (i) => PL + (i / Math.max(1, n - 1)) * plotW;
  const values = book.days.map((d, i) => (d.mv - (i + 1) * 400) / 10000);
  function alwaysBuy(side) {
    let sh = 0;
    return book.days.map((d, i) => {
      const px = side === "bk" ? d.bk : d.cy;
      sh += 400 / px;
      return (sh * px - (i + 1) * 400) / 10000;
    });
  }
  const bankValues = alwaysBuy("bk");
  const cyValues = alwaysBuy("cy");
  const all = values.concat(bankValues, cyValues);
  const maxV = Math.max(10, ...all);
  const minV = Math.min(0, ...all);
  const yOf = (v) => top + ((maxV - v) / (maxV - minV || 1)) * plotH;
  const ink = "#1c1915";
  const muted = "#6f675e";
  const paper = "#fffdf8";
  const line = "#1b7a45";
  const bankColor = "#c45c26";
  const cyColor = "#1d4e89";
  const parts = [];
  parts.push('<rect width="' + W + '" height="' + H + '" fill="' + paper + '"/>');
  parts.push('<text x="' + PL + '" y="18" fill="' + ink + '" font-size="14">累计赚到的钱（万元）</text>');
  const legend = [["换仓定投", line], ["一直定投银行", bankColor], ["一直定投创业板", cyColor]];
  let lx = 250;
  legend.forEach((item) => {
    parts.push('<line x1="' + lx + '" x2="' + (lx + 18) + '" y1="14" y2="14" stroke="' + item[1] + '" stroke-width="2.5"/>');
    parts.push('<text x="' + (lx + 22) + '" y="18" fill="' + ink + '" font-size="12">' + item[0] + "</text>");
    lx += 22 + item[0].length * 12 + 18;
  });
  const ticks = [minV, 0, maxV / 2, maxV].filter((v, i, arr) => arr.findIndex((x) => Math.abs(x - v) < 0.5) === i);
  ticks.forEach((v) => {
    const y = yOf(v);
    parts.push('<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="#e3d9cc"/>');
    parts.push('<text x="' + (PL - 8) + '" y="' + (y + 4).toFixed(1) + '" fill="' + muted + '" font-size="12" text-anchor="end">' + Math.round(v) + "</text>");
  });
  function pathOf(series) {
    let d = "";
    series.forEach((v, i) => {
      d += (i ? "L" : "M") + xOf(i).toFixed(1) + "," + yOf(v).toFixed(1);
    });
    return d;
  }
  parts.push('<path d="' + pathOf(cyValues) + '" fill="none" stroke="' + cyColor + '" stroke-width="1.8"/>');
  parts.push('<path d="' + pathOf(bankValues) + '" fill="none" stroke="' + bankColor + '" stroke-width="1.8"/>');
  parts.push('<path d="' + pathOf(values) + '" fill="none" stroke="' + line + '" stroke-width="2.5"/>');
  const seen = {};
  book.days.forEach((day, i) => {
    const y = day.date.slice(0, 4);
    if (!seen[y]) {
      seen[y] = true;
      parts.push('<text x="' + xOf(i).toFixed(1) + '" y="' + (H - 12) + '" fill="' + muted + '" font-size="12" text-anchor="middle">' + y + "</text>");
    }
  });
  book.switches.forEach((s) => {
    const i = book.days.findIndex((day) => day.date === s.date);
    if (i < 0) return;
    const x = xOf(i);
    const y = yOf(values[i]);
    const color = s.to === "创业板" ? "#1d4e89" : "#c45c26";
    parts.push('<line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + top + '" y2="' + (H - bottom) + '" stroke="' + ink + '" stroke-dasharray="2 3"/>');
    const placeLeft = x > W - 150;
    parts.push('<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="5" fill="' + color + '"/>');
    parts.push('<text x="' + (placeLeft ? x - 8 : x + 6).toFixed(1) + '" y="' + Math.max(top + 16, y - 10).toFixed(1) + '" fill="' + color + '" font-size="12" text-anchor="' + (placeLeft ? "end" : "start") + '">' + s.from + "全仓换" + s.to + "</text>");
  });
  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  svg.innerHTML = parts.join("");
  svg.onmousemove = (e) => {
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((x - PL) / plotW) * (n - 1))));
    const day = book.days[i];
    const read = document.getElementById("profit-read");
    if (read) {
      read.textContent =
        day.date +
        "　换仓 " + values[i].toFixed(1) +
        " 万　一直买银行 " + bankValues[i].toFixed(1) +
        " 万　一直买创业板 " + cyValues[i].toFixed(1) + " 万";
    }
  };
}

function drawChart(svg, rows, book) {
  if (!svg || !book.days.length) return;
  const days = book.days.map((d, i) => {
    const src = rows[i] || {};
    return {
      date: d.date,
      cyO: src.cyO == null ? d.cy : src.cyO,
      cyH: src.cyH == null ? d.cy : src.cyH,
      cyL: src.cyL == null ? d.cy : src.cyL,
      cy: d.cy,
      bkO: src.bkO == null ? d.bk : src.bkO,
      bkH: src.bkH == null ? d.bk : src.bkH,
      bkL: src.bkL == null ? d.bk : src.bkL,
      bk: d.bk,
      ratio: d.ratio,
      mv: d.mv,
    };
  });

  const weeks = [];
  let cur = null;
  days.forEach((d, i) => {
    const key = weekKey(d.date);
    if (!cur || cur.key !== key) {
      cur = {
        key: key,
        start: d.date,
        end: d.date,
        i0: i,
        i1: i,
        cyO: d.cyO, cyH: d.cyH, cyL: d.cyL, cy: d.cy,
        bkO: d.bkO, bkH: d.bkH, bkL: d.bkL, bk: d.bk,
        ratio: d.ratio,
        mv: d.mv,
      };
      weeks.push(cur);
    } else {
      cur.end = d.date;
      cur.i1 = i;
      cur.cyH = Math.max(cur.cyH, d.cyH, d.cy);
      cur.cyL = Math.min(cur.cyL, d.cyL, d.cy);
      cur.cy = d.cy;
      cur.bkH = Math.max(cur.bkH, d.bkH, d.bk);
      cur.bkL = Math.min(cur.bkL, d.bkL, d.bk);
      cur.bk = d.bk;
      cur.ratio = d.ratio;
      cur.mv = d.mv;
    }
  });

  const n = weeks.length;
  const W = 1200;
  const H = 640;
  const PL = 58;
  const PR = 108;
  const plotW = W - PL - PR;
  const slot = plotW / n;
  const xOf = (i) => PL + (i + 0.5) * slot;
  const cyTop = 26;
  const cyH = 118;
  const midGap = 50;
  const bkTop = cyTop + cyH + midGap;
  const bkH = 108;
  const holdGap = 48;
  const ratioTop = bkTop + bkH + holdGap;
  const ratioH = 92;
  const pnlTop = ratioTop + ratioH + 24;
  const pnlH = 128;

  function yScale(min, max, top, h) {
    const pad = (max - min) * 0.08 || 1;
    const lo = min - pad;
    const hi = max + pad;
    return (v) => top + ((hi - v) / (hi - lo)) * h;
  }
  const cyMin = Math.min.apply(null, weeks.map((w) => w.cyL));
  const cyMax = Math.max.apply(null, weeks.map((w) => w.cyH));
  const bkMin = Math.min.apply(null, weeks.map((w) => w.bkL));
  const bkMax = Math.max.apply(null, weeks.map((w) => w.bkH));
  const pnlMin = Math.min.apply(null, weeks.map((w) => w.mv / 10000));
  const pnlMax = Math.max.apply(null, weeks.map((w) => w.mv / 10000));
  const yCy = yScale(cyMin, cyMax, cyTop, cyH);
  const yBk = yScale(bkMin, bkMax, bkTop, bkH);
  const yRatio = yScale(0.18, 0.7, ratioTop, ratioH);
  const yPnl = yScale(Math.min(0, pnlMin), pnlMax, pnlTop, pnlH);

  const cyColor = "#1d4e89";
  const cyLite = "#8eafd4";
  const bkColor = "#c45c26";
  const bkLite = "#e3a27a";
  const ratioColor = "#3d4a9a";
  const pnlColor = "#1b7a45";
  const ink = "#1c1915";
  const muted = "#6f675e";
  const paper = "#fffdf8";

  const cuts = [{ date: days[0].date, i: 0 }].concat(book.switches.map((s) => {
    const i = days.findIndex((d) => d.date === s.date);
    return { date: s.date, i: i < 0 ? 0 : i };
  }));
  cuts.push({ date: days[days.length - 1].date, i: days.length - 1 });

  function weekIndex(dayIndex) {
    for (let k = 0; k < weeks.length; k++) {
      if (dayIndex <= weeks[k].i1) return k;
    }
    return weeks.length - 1;
  }

  const holds = [];
  for (let k = 0; k < cuts.length - 1; k++) {
    const a = days[cuts[k].i];
    const b = days[cuts[k + 1].i];
    const name = k === 0 ? "银行" : book.switches[k - 1].to;
    holds.push({
      from: weekIndex(cuts[k].i),
      to: k === cuts.length - 2 ? n : weekIndex(cuts[k + 1].i),
      name: name,
      cy: pctLabel(a.cy, b.cy),
      bk: pctLabel(a.bk, b.bk),
    });
  }

  const parts = [];
  parts.push('<rect width="' + W + '" height="' + H + '" fill="' + paper + '"/>');
  parts.push(text(PL, 16, "创业板周 K 线", cyColor, 12, "start"));
  parts.push(text(PL, bkTop - 6, "中证银行周 K 线", bkColor, 12, "start"));
  parts.push(text(PL, ratioTop + 14, "创业板 / 银行", ratioColor, 12, "start"));
  parts.push(text(PL, pnlTop - 8, "累计赚到的钱（万元）", pnlColor, 12, "start"));

  holds.forEach((h) => {
    const x = PL + h.from * slot;
    const w = Math.max(slot, (h.to - h.from + 1) * slot);
    const color = h.name === "创业板" ? cyColor : bkColor;
    parts.push('<rect x="' + x.toFixed(1) + '" y="' + cyTop + '" width="' + w.toFixed(1) + '" height="' + (pnlTop + pnlH - cyTop) + '" fill="' + color + '" opacity="0.13"/>');
  });

  function candles(prefix, y, up, down) {
    const bw = Math.max(1.2, slot * 0.62);
    weeks.forEach((w, i) => {
      const o = w[prefix + "O"];
      const h = w[prefix + "H"];
      const l = w[prefix + "L"];
      const c = w[prefix];
      const x = xOf(i);
      const color = c >= o ? up : down;
      const y1 = y(Math.max(o, c));
      const y2 = y(Math.min(o, c));
      parts.push('<line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + y(h).toFixed(1) + '" y2="' + y(l).toFixed(1) + '" stroke="' + color + '" stroke-width="1"/>');
      parts.push('<rect x="' + (x - bw / 2).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, y2 - y1).toFixed(1) + '" fill="' + color + '"/>');
    });
  }
  candles("cy", yCy, cyColor, cyLite);
  candles("bk", yBk, bkColor, bkLite);

  parts.push(hLine(yRatio(0.24), muted, "4 3"));
  parts.push(hLine(yRatio(0.58), muted, "4 3"));
  parts.push(text(W - PR + 8, yRatio(0.58) + 4, "0.58 换银行", muted, 11, "start"));
  parts.push(text(W - PR + 8, yRatio(0.24) + 4, "0.24 买创业板", muted, 11, "start"));

  let ratioPath = "";
  let pnlPath = "";
  weeks.forEach((w, i) => {
    ratioPath += (i ? "L" : "M") + xOf(i).toFixed(1) + "," + yRatio(w.ratio).toFixed(1);
    pnlPath += (i ? "L" : "M") + xOf(i).toFixed(1) + "," + yPnl(w.mv / 10000).toFixed(1);
  });
  parts.push('<path d="' + ratioPath + '" fill="none" stroke="' + ratioColor + '" stroke-width="1.5"/>');
  parts.push(hLine(yPnl(0), "#e3d9cc", ""));
  parts.push('<path d="' + pnlPath + '" fill="none" stroke="' + pnlColor + '" stroke-width="1.7"/>');

  holds.forEach((h) => {
    const x = PL + h.from * slot;
    const w = Math.max(slot, (h.to - h.from + 1) * slot);
    const color = h.name === "创业板" ? cyColor : bkColor;
    const boxW = 108;
    const boxH = 40;
    let boxX = x + Math.max(0, (w - boxW) / 2);
    if (w < boxW + 8) boxX = Math.min(x + 8, W - 8 - boxW);
    const boxY = bkTop + bkH + (holdGap - boxH) / 2;
    parts.push(box(boxX, boxY, boxW, boxH));
    const lines = ["定投" + h.name, "创业板 " + h.cy, "银行 " + h.bk];
    lines.forEach((line, li) => {
      parts.push(text(boxX + boxW / 2, boxY + 14 + li * 12, line, color, 11, "middle"));
    });
  });

  book.switches.forEach((s) => {
    const dayIndex = days.findIndex((d) => d.date === s.date);
    const wi = weekIndex(dayIndex < 0 ? 0 : dayIndex);
    const x = xOf(wi);
    const color = s.to === "创业板" ? cyColor : bkColor;
    parts.push('<line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + cyTop + '" y2="' + (pnlTop + pnlH) + '" stroke="' + ink + '" stroke-dasharray="2 3" stroke-width="1"/>');
    const boxW = 54;
    const boxH = 40;
    const boxX = Math.max(PL, Math.min(x - boxW / 2, W - PR - boxW));
    const boxY = cyTop + cyH + (midGap - boxH) / 2;
    parts.push(box(boxX, boxY, boxW, boxH));
    [s.from, "全仓换", s.to].forEach((line, li) => {
      parts.push(text(boxX + boxW / 2, boxY + 14 + li * 12, line, color, 11, "middle"));
    });
    const y = yPnl(weeks[wi].mv / 10000);
    parts.push('<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4.5" fill="' + color + '"/>');
  });

  const seen = {};
  weeks.forEach((w, i) => {
    const y = w.end.slice(0, 4);
    if (!seen[y]) {
      seen[y] = true;
      parts.push(text(xOf(i), H - 8, y, muted, 11, "middle"));
    }
  });
  [cyMin, (cyMin + cyMax) / 2, cyMax].forEach((v) => {
    parts.push(text(PL - 6, yCy(v) + 4, String(Math.round(v)), muted, 10, "end"));
  });
  [bkMin, (bkMin + bkMax) / 2, bkMax].forEach((v) => {
    parts.push(text(PL - 6, yBk(v) + 4, String(Math.round(v)), muted, 10, "end"));
  });
  [0, pnlMax * 0.5, pnlMax].forEach((v) => {
    parts.push(text(PL - 6, yPnl(v) + 4, String(Math.round(v)), muted, 10, "end"));
  });

  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  svg.innerHTML = parts.join("");
  svg.onmousemove = (e) => {
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round((x - PL) / slot - 0.5)));
    const w = weeks[i];
    const hold = holds.find((h) => i >= h.from && i < h.to);
    const sw = book.switches.find((s) => weekIndex(days.findIndex((d) => d.date === s.date)) === i);
    const read = document.getElementById("chart-read");
    if (!read) return;
    read.textContent = w.end + " 这一周　定投" + (hold ? hold.name : "") + "　创业板 " + Math.round(w.cy) + "　银行 " + Math.round(w.bk) + "　比值 " + w.ratio.toFixed(3) + "　累计赚了 " + (w.mv / 10000).toFixed(1) + " 万" + (sw ? "　这周" + sw.from + "全仓换" + sw.to : "");
  };
  svg.onmouseleave = () => {
    const read = document.getElementById("chart-read");
    if (read) read.textContent = "";
  };

  function text(x, y, value, fill, size, anchor) {
    return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" fill="' + fill + '" font-size="' + size + '" text-anchor="' + anchor + '">' + value + "</text>";
  }
  function hLine(y, color, dash) {
    const extra = dash ? ' stroke-dasharray="' + dash + '"' : "";
    return '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="' + color + '"' + extra + '/>';
  }
  function box(x, y, w, h) {
    return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w + '" height="' + h + '" fill="' + paper + '" opacity="0.94"/>';
  }
}

function minuteSlot(hhmm) {
  const mins = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2, 4));
  if (mins <= 11 * 60 + 30) return mins - (9 * 60 + 30);
  return 120 + (mins - 13 * 60);
}

function drawYearRatio(svg, rows, minutes) {
  if (!svg || !rows.length) return;
  const end = rows[rows.length - 1].date;
  const cut = new Date(end + "T00:00:00Z");
  cut.setUTCDate(cut.getUTCDate() - 365);
  const start = cut.toISOString().slice(0, 10);
  const days = rows.filter((r) => r.date >= start && r.cy && r.bk).map((r) => ({
    date: r.date,
    cy: r.cy,
    bk: r.bk,
    ratio: r.cy / r.bk,
  }));
  if (days.length < 2) return;
  const today = (minutes || []).filter((m) => m && m.time && m.ratio);
  const showToday = today.length >= 2;

  const W = 1000;
  const H = 300;
  const PL = 52;
  const PR = 16;
  const top = 28;
  const bottom = 32;
  const todayW = showToday ? 250 : 0;
  const gap = showToday ? 36 : 0;
  const yearRight = W - PR - todayW - gap;
  const plotW = yearRight - PL;
  const plotH = H - top - bottom;
  const n = days.length;
  const xOf = (i) => PL + (i / (n - 1)) * plotW;
  let lo = 0.24;
  let hi = 0.58;
  days.forEach((d) => {
    if (d.ratio < lo) lo = d.ratio;
    if (d.ratio > hi) hi = d.ratio;
  });
  const pad = (hi - lo) * 0.08;
  lo -= pad;
  hi += pad;
  const yOf = (v) => top + ((hi - v) / (hi - lo)) * plotH;
  const ink = "#1c1915";
  const muted = "#6f675e";
  const paper = "#fffdf8";
  const line = "#1c1915";
  const cyColor = "#1d4e89";
  const bkColor = "#c45c26";
  const parts = [];

  function stretchY(values) {
    let a = values[0];
    let b = values[0];
    values.forEach((v) => {
      if (v < a) a = v;
      if (v > b) b = v;
    });
    const span = Math.max(b - a, Math.abs(b) * 0.002, 1e-6);
    const extra = span * 0.08;
    a -= extra;
    b += extra;
    return (v) => top + ((b - v) / (b - a)) * plotH;
  }

  function linePath(items, xAt, yAt) {
    let d = "";
    items.forEach((item, i) => {
      d += (i ? "L" : "M") + xAt(item, i).toFixed(1) + "," + yAt(item).toFixed(1);
    });
    return d;
  }

  function text(x, y, value, fill, size, anchor) {
    return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" fill="' + fill + '" font-size="' + size + '" text-anchor="' + anchor + '">' + value + "</text>";
  }

  const first = days[0];
  const last = days[n - 1];
  const caption = "从" + cnDate(first.date) + "到" + cnDate(last.date) + "。黑线是比值，蓝线是创业板指数，橙线是中证银行指数。绿线是 0.24，红线是 0.58。蓝线和橙线各自按这段的高低拉开，左边刻度只对黑线。" + (showToday ? "右边是当天这三条线。" : "");
  const note = document.getElementById("year-ratio-read");
  if (note) note.textContent = caption;

  parts.push('<rect width="' + W + '" height="' + H + '" fill="' + paper + '"/>');
  parts.push(text(PL, 18, "过去一年", ink, 14, "start"));
  parts.push('<line x1="' + (PL + 78) + '" x2="' + (PL + 94) + '" y1="14" y2="14" stroke="' + ink + '" stroke-width="2.4"/>');
  parts.push(text(PL + 98, 18, "比值", ink, 12, "start"));
  parts.push('<line x1="' + (PL + 136) + '" x2="' + (PL + 152) + '" y1="14" y2="14" stroke="' + cyColor + '" stroke-width="2.4"/>');
  parts.push(text(PL + 156, 18, "创业板", cyColor, 12, "start"));
  parts.push('<line x1="' + (PL + 206) + '" x2="' + (PL + 222) + '" y1="14" y2="14" stroke="' + bkColor + '" stroke-width="2.4"/>');
  parts.push(text(PL + 226, 18, "银行", bkColor, 12, "start"));

  [0.3, 0.4, 0.5].forEach((v) => {
    if (v < lo || v > hi) return;
    const y = yOf(v);
    parts.push('<line x1="' + PL + '" x2="' + yearRight + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="#e3d9cc"/>');
    parts.push(text(PL - 8, y + 4, v.toFixed(2), muted, 12, "end"));
  });

  const yCy = stretchY(days.map((day) => day.cy));
  const yBk = stretchY(days.map((day) => day.bk));
  parts.push('<path d="' + linePath(days, (day, i) => xOf(i), (day) => yCy(day.cy)) + '" fill="none" stroke="' + cyColor + '" stroke-width="1.4"/>');
  parts.push('<path d="' + linePath(days, (day, i) => xOf(i), (day) => yBk(day.bk)) + '" fill="none" stroke="' + bkColor + '" stroke-width="1.4"/>');
  parts.push('<path d="' + linePath(days, (day, i) => xOf(i), (day) => yOf(day.ratio)) + '" fill="none" stroke="' + line + '" stroke-width="1.8"/>');

  [
    { v: 0.24, color: "#1b7a45" },
    { v: 0.58, color: "#b42318" },
  ].forEach((mark) => {
    if (mark.v < lo || mark.v > hi) return;
    const y = yOf(mark.v);
    parts.push('<line x1="' + PL + '" x2="' + yearRight + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="' + mark.color + '" stroke-width="1.6"/>');
    parts.push(text(PL - 8, y + 4, mark.v.toFixed(2), mark.color, 12, "end"));
  });
  const lx = xOf(n - 1);
  const ly = yOf(last.ratio);
  parts.push('<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="3.5" fill="' + ink + '"/>');
  parts.push(text(lx - 8, ly - 8, last.ratio.toFixed(3), ink, 12, "end"));

  let lastLabel = -80;
  let lastWide = false;
  days.forEach((day, i) => {
    const monthStart = i === 0 || day.date.slice(0, 7) !== days[i - 1].date.slice(0, 7);
    if (!monthStart) return;
    const x = xOf(i);
    const yearChanged = i === 0 || day.date.slice(0, 4) !== days[i - 1].date.slice(0, 4);
    const label = (yearChanged ? day.date.slice(0, 4) + "年" : "") + Number(day.date.slice(5, 7)) + "月";
    const wide = label.length > 4;
    if (x - lastLabel < ((wide || lastWide) ? 88 : 40)) return;
    lastLabel = x;
    lastWide = wide;
    parts.push(text(x, H - 10, label, muted, 12, "middle"));
  });

  let todayX0 = 0;
  let todayX1 = 0;
  if (showToday) {
    todayX0 = yearRight + gap;
    todayX1 = W - PR;
    let tMin = today[0].ratio;
    let tMax = today[0].ratio;
    today.forEach((m) => {
      if (m.ratio < tMin) tMin = m.ratio;
      if (m.ratio > tMax) tMax = m.ratio;
    });
    const span = Math.max(tMax - tMin, 0.004);
    const tPad = span * 0.22;
    const tLo = tMin - tPad;
    const tHi = tMax + tPad;
    const yT = (v) => top + ((tHi - v) / (tHi - tLo)) * plotH;
    const xT = (hhmm) => todayX0 + (minuteSlot(hhmm) / 239) * (todayX1 - todayX0);
    parts.push('<line x1="' + (todayX0 - gap / 2).toFixed(1) + '" x2="' + (todayX0 - gap / 2).toFixed(1) + '" y1="' + top + '" y2="' + (H - bottom) + '" stroke="#e3d9cc"/>');
    parts.push(text(todayX0, 18, "当天", ink, 14, "start"));
    const yTCy = stretchY(today.map((m) => m.cy));
    const yTBk = stretchY(today.map((m) => m.bk));
    const xToday = (m) => xT(m.time);
    parts.push('<path d="' + linePath(today, xToday, (m) => yTCy(m.cy)) + '" fill="none" stroke="' + cyColor + '" stroke-width="1.4"/>');
    parts.push('<path d="' + linePath(today, xToday, (m) => yTBk(m.bk)) + '" fill="none" stroke="' + bkColor + '" stroke-width="1.4"/>');
    parts.push('<path d="' + linePath(today, xToday, (m) => yT(m.ratio)) + '" fill="none" stroke="' + line + '" stroke-width="1.8"/>');
    const lastM = today[today.length - 1];
    const tx = xT(lastM.time);
    const ty = yT(lastM.ratio);
    parts.push('<circle cx="' + tx.toFixed(1) + '" cy="' + ty.toFixed(1) + '" r="3.5" fill="' + ink + '"/>');
    const labelLeft = tx > todayX0 + (todayX1 - todayX0) * 0.72;
    parts.push(text(labelLeft ? tx - 6 : tx + 6, ty - 8, lastM.ratio.toFixed(3), ink, 12, labelLeft ? "end" : "start"));
    [tMin, tMax].forEach((v) => {
      if (Math.abs(v - lastM.ratio) < span * 0.12) return;
      parts.push(text(todayX0, yT(v) + 4, v.toFixed(3), muted, 12, "start"));
    });
    [["0930", "9:30"], ["1130", "11:30"], ["1500", "15:00"]].forEach((pair) => {
      const anchor = pair[0] === "0930" ? "start" : pair[0] === "1500" ? "end" : "middle";
      const x = pair[0] === "1500" ? todayX1 : xT(pair[0]);
      parts.push(text(x, H - 10, pair[1], muted, 12, anchor));
    });
  }

  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  svg.innerHTML = parts.join("");
  svg.onmousemove = (e) => {
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    if (showToday && x >= todayX0) {
      let best = today[0];
      let bestDx = Infinity;
      today.forEach((m) => {
        const mx = todayX0 + (minuteSlot(m.time) / 239) * (todayX1 - todayX0);
        const dx = Math.abs(mx - x);
        if (dx < bestDx) {
          best = m;
          bestDx = dx;
        }
      });
      const hh = best.time.slice(0, 2);
      const mm = best.time.slice(2, 4);
      if (note) note.textContent = "当天 " + hh + ":" + mm + "　比值 " + best.ratio.toFixed(3) + "　创业板 " + best.cy.toFixed(2) + "　银行 " + best.bk.toFixed(2);
      return;
    }
    const i = Math.max(0, Math.min(n - 1, Math.round(((x - PL) / plotW) * (n - 1))));
    const day = days[i];
    if (note) note.textContent = cnDate(day.date) + "　比值 " + day.ratio.toFixed(3) + "　创业板 " + day.cy.toFixed(2) + "　银行 " + day.bk.toFixed(2);
  };
  svg.onmouseleave = () => {
    if (note) note.textContent = caption;
  };
}
