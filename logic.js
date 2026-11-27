// 创业板 / 中证银行，0.24 和 0.58。每个交易日 400 元。
// 跌破 0.24：银行全部换成创业板，之后每天买创业板。
// 收到 0.58：创业板全部换成银行，之后每天买银行。
// 中间不停，手里是哪边，这 400 元就买哪边。

function bookDate(iso) {
  return new Date(iso + "T00:00:00Z");
}

function xirr(flows) {
  if (flows.length < 2) return 0;
  const t0 = flows[0].t;
  function npv(rate) {
    let s = 0;
    for (const f of flows) {
      const y = (f.t - t0) / 86400000 / 365;
      s += f.v / Math.pow(1 + rate, y);
    }
    return s;
  }
  let lo = -0.9;
  let hi = 5;
  for (let i = 0; i < 24 && npv(hi) > 0; i++) hi = hi * 2 + 1;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function replay(rows) {
  let hold = "银行";
  let since = rows.length ? rows[0].date : "";
  let shCy = 0;
  let shBk = 0;
  let basis = 0;
  let peak = 0;
  let maxDd = 0;
  let ddPeakDate = "";
  let ddTroughDate = "";
  let ddPeakMv = 0;
  let ddTroughMv = 0;
  const switches = [];
  const days = [];

  for (const row of rows) {
    const cy = row.cy;
    const bk = row.bk;
    const ratio = cy / bk;
    let from = null;

    if (ratio < 0.24) {
      if (hold !== "创业板") {
        const mv = shBk * bk + shCy * cy;
        switches.push({
          date: row.date,
          from: "银行",
          to: "创业板",
          ratio: ratio,
          cy: cy,
          bk: bk,
          pnl: mv - basis,
        });
        from = "银行";
        shCy = bk > 0 || cy > 0 ? mv / cy : 0;
        shBk = 0;
        basis = mv;
        hold = "创业板";
        since = row.date;
      }
      shCy += 400 / cy;
    } else if (ratio >= 0.58) {
      if (hold !== "银行") {
        const mv = shCy * cy + shBk * bk;
        switches.push({
          date: row.date,
          from: "创业板",
          to: "银行",
          ratio: ratio,
          cy: cy,
          bk: bk,
          pnl: mv - basis,
        });
        from = "创业板";
        shBk = mv / bk;
        shCy = 0;
        basis = mv;
        hold = "银行";
        since = row.date;
      }
      shBk += 400 / bk;
    } else if (hold === "创业板") {
      shCy += 400 / cy;
    } else {
      shBk += 400 / bk;
    }

    basis += 400;
    const mv = shCy * cy + shBk * bk;
    if (mv > peak) {
      peak = mv;
      if (maxDd === 0) {
        ddPeakDate = row.date;
        ddPeakMv = mv;
      }
    }
    const dd = peak > 0 ? (peak - mv) / peak : 0;
    if (dd > maxDd) {
      maxDd = dd;
      ddTroughDate = row.date;
      ddTroughMv = mv;
      ddPeakMv = peak;
      // peak date is the last time we set a new high before this trough
    }
    days.push({
      date: row.date,
      cy: cy,
      bk: bk,
      ratio: ratio,
      mv: mv,
      hold: hold,
      switched: from,
    });
  }

  // 回撤的高点：从低点往回找市值等于当时峰值的那天
  let peakDate = "";
  if (ddTroughDate) {
    for (const d of days) {
      if (d.date > ddTroughDate) break;
      if (Math.abs(d.mv - ddPeakMv) < 1) peakDate = d.date;
    }
  }

  const last = days.length ? days[days.length - 1] : null;
  const dep = rows.length * 400;
  const mv = last ? last.mv : 0;
  const flows = rows.map((row) => ({ t: bookDate(row.date), v: -400 }));
  if (last) flows[flows.length - 1].v += mv;

  return {
    hold: hold,
    since: since,
    switches: switches,
    days: days,
    dep: dep,
    mv: mv,
    pnl: mv - dep,
    openPnl: last ? mv - basis : 0,
    xirr: flows.length > 1 ? xirr(flows) : 0,
    maxDd: maxDd,
    ddPeakDate: peakDate,
    ddTroughDate: ddTroughDate,
    ddPeakMv: ddPeakMv,
    ddTroughMv: ddTroughMv,
  };
}

function yearXirr(yearDays, startMv) {
  if (!yearDays.length) return 0;
  const endMv = yearDays[yearDays.length - 1].mv;
  const flows = [];
  flows.push({ t: bookDate(yearDays[0].date), v: -startMv - 400 });
  for (let i = 1; i < yearDays.length; i++) {
    flows.push({ t: bookDate(yearDays[i].date), v: -400 });
  }
  flows[flows.length - 1].v += endMv;
  if (yearDays.length === 1 && startMv === 0 && endMv === 400) return 0;
  return xirr(flows);
}

function yearly(book) {
  const groups = [];
  let current = null;
  let prevMv = 0;
  for (const d of book.days) {
    const y = d.date.slice(0, 4);
    if (!current || current.year !== y) {
      if (current) groups.push(current);
      current = { year: y, days: [], startMv: prevMv };
    }
    current.days.push(d);
    prevMv = d.mv;
  }
  if (current) groups.push(current);
  return groups.map((g) => {
    const end = g.days[g.days.length - 1];
    const profit = end.mv - g.startMv - g.days.length * 400;
    return {
      year: g.year,
      start: g.days[0].date,
      end: end.date,
      days: g.days.length,
      profit: profit,
      rate: yearXirr(g.days, g.startMv),
      partial: g.days[0].date.slice(5) !== "01-02" && g.year === groups[0].year,
    };
  });
}

function advice(hold, ratio) {
  if (hold === "银行" && ratio < 0.24) {
    return {
      kind: "switch",
      title: "今天银行全仓换创业板",
      detail: "比值已经跌破 0.24。把银行全部卖掉，换成创业板。今天的 400 元也买创业板。换完之后，每天继续定投创业板，直到比值冲过 0.58。",
    };
  }
  if (hold === "创业板" && ratio >= 0.58) {
    return {
      kind: "switch",
      title: "今天创业板全仓换银行",
      detail: "比值已经收到 0.58。把创业板全部卖掉，换成银行。今天的 400 元也买银行。换完之后，每天继续定投银行，直到比值再跌破 0.24。",
    };
  }
  if (hold === "银行") {
    return {
      kind: "bank",
      title: "今天继续定投银行",
      detail: "比值在 0.24 和 0.58 中间。手里是银行，今天的 400 元买银行，先不换仓。跌破 0.24，再把银行全部换成创业板。",
    };
  }
  return {
    kind: "cy",
    title: "今天继续定投创业板",
    detail: "比值在 0.24 和 0.58 中间。手里是创业板，今天的 400 元买创业板，先不换仓。冲过 0.58，再把创业板全部换成银行。",
  };
}

function indexReturn(map, start, end) {
  if (!map[start] || !map[end]) return null;
  return map[end] / map[start] - 1;
}

const api = { replay, yearly, advice, xirr, indexReturn, bookDate };
if (typeof window !== "undefined") window.Book = api;
if (typeof module !== "undefined" && module.exports) module.exports = api;
