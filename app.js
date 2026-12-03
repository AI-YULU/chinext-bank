const LO = 0.18;
const HI = 0.70;
const CODES = [
  ["sz399006", "cy"],
  ["sz399986", "bk"],
  ["sh000001", "sh"],
  ["sh000300", "hs"],
];

let history = null;
let maps = null;

function $(id) {
  return document.getElementById(id);
}

function wan(n, digits) {
  const v = n / 10000;
  const d = digits == null ? (Math.abs(v) >= 100 ? 0 : 1) : digits;
  return v.toFixed(d) + " 万";
}

function pct(x) {
  if (x == null || Number.isNaN(x)) return "—";
  const n = x * 100;
  const body = Math.abs(n).toFixed(1) + "%";
  if (n > 0.05) return '<span class="up">+' + body + "</span>";
  if (n < -0.05) return '<span class="down">−' + body + "</span>";
  return '<span class="flat">0%</span>';
}

function pctText(x) {
  const n = x * 100;
  const body = Math.abs(n).toFixed(2) + "%";
  if (n > 0) return "+" + body;
  if (n < 0) return "−" + body;
  return "0%";
}

function monthDay(iso) {
  const [y, m, d] = iso.split("-");
  return Number(m) + "月" + Number(d) + "日";
}

function cnDate(iso) {
  return iso.slice(0, 4) + "年" + monthDay(iso);
}

function shanghaiNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  return {
    date: get("year") + "-" + get("month") + "-" + get("day"),
    mins: Number(get("hour")) * 60 + Number(get("minute")),
    weekend: get("weekday") === "Sat" || get("weekday") === "Sun",
  };
}

function sessionLabel(quoteDate) {
  const now = shanghaiNow();
  if (now.weekend) return "今天休市，下面按最近一次收盘";
  const open = (now.mins >= 9 * 60 + 30 && now.mins <= 11 * 60 + 30) || (now.mins >= 13 * 60 && now.mins <= 15 * 60);
  if (open && quoteDate === now.date) return "交易中，按现在的价格";
  if (quoteDate === now.date && now.mins > 15 * 60) return "今天已收盘，按收盘价";
  if (quoteDate === now.date) return "还没开盘，按今早的报价";
  return "按 " + quoteDate + " 的收盘价";
}

function loadHistory() {
  const saved = window.HISTORY;
  history = saved.rows.map((r) => ({
    date: r[0], cy: r[1], bk: r[2],
    cyO: r[3], cyH: r[4], cyL: r[5],
    bkO: r[6], bkH: r[7], bkL: r[8],
  }));
  maps = { cy: {}, bk: {}, sh: Object.assign({}, saved.sh), hs: Object.assign({}, saved.hs) };
  for (const row of history) {
    maps.cy[row.date] = row.cy;
    maps.bk[row.date] = row.bk;
  }
}

async function recentCloses(code) {
  const url = "https://web.ifzq.gtimg.cn/appstock/app/kline/kline?param=" + code + ",day,,,400,";
  const data = await (await fetch(url)).json();
  const map = {};
  for (const row of (data.data && data.data[code] && data.data[code].day) || []) map[row[0]] = Number(row[2]);
  return map;
}

async function mergeRecent() {
  const [cy, bk, sh, hs] = await Promise.all(CODES.map(([code]) => recentCloses(code)));
  const last = history[history.length - 1].date;
  Object.keys(sh).forEach((d) => { maps.sh[d] = sh[d]; });
  Object.keys(hs).forEach((d) => { maps.hs[d] = hs[d]; });
  Object.keys(cy).filter((d) => bk[d] && d > last).sort().forEach((d) => {
    history.push({ date: d, cy: cy[d], bk: bk[d] });
    maps.cy[d] = cy[d];
    maps.bk[d] = bk[d];
  });
}

async function loadMinuteMap(code) {
  const url = "https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=" + code;
  const data = await (await fetch(url)).json();
  const rows = (((data.data || {})[code] || {}).data || {}).data || [];
  const map = {};
  rows.forEach((line) => {
    const parts = line.split(" ");
    map[parts[0]] = Number(parts[1]);
  });
  return map;
}

async function loadTodayMinutes() {
  const [cy, bk] = await Promise.all([loadMinuteMap("sz399006"), loadMinuteMap("sz399986")]);
  return Object.keys(cy).filter((t) => bk[t]).sort().map((t) => ({
    time: t,
    cy: cy[t],
    bk: bk[t],
    ratio: cy[t] / bk[t],
  }));
}

async function loadQuotes() {
  const res = await fetch("https://qt.gtimg.cn/q=sz399006,sz399986,sh000001,sh000300");
  const text = new TextDecoder("gbk").decode(await res.arrayBuffer());
  const out = {};
  for (const line of text.split(";")) {
    if (!line.includes("~")) continue;
    const parts = line.split("=")[1].replace(/"/g, "").split("~");
    const code = parts[2];
    const key = code === "399006" ? "cy" : code === "399986" ? "bk" : code === "000001" ? "sh" : code === "000300" ? "hs" : "";
    if (!key) continue;
    const stamp = parts[30] || "";
    out[key] = {
      name: parts[1],
      price: Number(parts[3]),
      prev: Number(parts[4]),
      open: Number(parts[5]),
      high: Number(parts[33]),
      low: Number(parts[34]),
      change: Number(parts[31]),
      pct: Number(parts[32]) / 100,
      date: stamp.slice(0, 4) + "-" + stamp.slice(4, 6) + "-" + stamp.slice(6, 8),
      time: stamp.slice(8, 10) + ":" + stamp.slice(10, 12),
    };
  }
  return out;
}

function paintQuote(key, item) {
  const card = document.querySelector('[data-k="' + key + '"]');
  if (!card || !item) return;
  card.querySelector("strong").textContent = item.price.toFixed(2);
  const cls = item.pct > 0.0005 ? "up" : item.pct < -0.0005 ? "down" : "flat";
  const sign = item.pct > 0 ? "+" : item.pct < 0 ? "−" : "";
  card.querySelector("span").innerHTML = '<span class="' + cls + '">' + sign + Math.abs(item.pct * 100).toFixed(2) + "%</span>";
}

function paintRatio(ratio) {
  const card = document.querySelector('[data-k="ratio"]');
  card.querySelector("strong").textContent = ratio.toFixed(3);
  const pos = Math.min(100, Math.max(0, ((ratio - LO) / (HI - LO)) * 100));
  $("ruler-dot").style.left = pos + "%";
  const now = $("ruler-now");
  now.textContent = ratio.toFixed(3);
  now.style.left = pos + "%";
  now.className = "ruler-now on";
}

function yearName(y, isFirst, isLast) {
  if (isFirst && y.start.slice(5) > "01-10") return y.year + "（" + monthDay(y.start) + "起）";
  if (isLast && y.end.slice(5) < "12-15") return y.year + "（到" + monthDay(y.end) + "）";
  return y.year;
}

function liveBar(q) {
  return { o: q.open || q.price, h: q.high || q.price, l: q.low || q.price, c: q.price };
}

function render(quote, minutes) {
  const rows = history.map((r) => Object.assign({}, r));
  const qDate = quote.cy.date;
  const cyBar = liveBar(quote.cy);
  const bkBar = liveBar(quote.bk);
  if (!rows.length || qDate > rows[rows.length - 1].date) {
    rows.push({
      date: qDate, cy: cyBar.c, bk: bkBar.c,
      cyO: cyBar.o, cyH: cyBar.h, cyL: cyBar.l,
      bkO: bkBar.o, bkH: bkBar.h, bkL: bkBar.l,
    });
  } else if (qDate === rows[rows.length - 1].date) {
    const last = rows[rows.length - 1];
    last.cy = cyBar.c;
    last.bk = bkBar.c;
    last.cyH = Math.max(last.cyH || cyBar.c, cyBar.h);
    last.cyL = Math.min(last.cyL || cyBar.c, cyBar.l);
    last.bkH = Math.max(last.bkH || bkBar.c, bkBar.h);
    last.bkL = Math.min(last.bkL || bkBar.c, bkBar.l);
  }
  maps.sh[qDate] = quote.sh.price;
  maps.hs[qDate] = quote.hs.price;
  maps.cy[qDate] = quote.cy.price;

  const prior = rows.filter((r) => r.date < qDate);
  const entered = Book.replay(prior.length ? prior : rows.slice(0, -1));
  const ratio = quote.cy.price / quote.bk.price;
  const tip = Book.advice(entered.hold || "银行", ratio);
  const book = Book.replay(rows);
  const years = Book.yearly(book);

  const advice = $("advice");
  advice.className = "advice " + (tip.kind === "cy" ? "cy" : tip.kind === "switch" ? "switch" : "");
  $("advice-when").textContent = sessionLabel(qDate) + " · 行情 " + quote.cy.time;
  $("advice-title").textContent = tip.title;
  const sinceText = entered.since ? "从 " + entered.since.slice(0, 4) + "年" + monthDay(entered.since) + "起手里是" + entered.hold + "。" : "";
  const rtxt = ratio.toFixed(3);
  let detail = sinceText;
  if (tip.kind === "switch" && entered.hold === "银行") {
    detail += "比值 " + rtxt + "，已经跌破 0.24。今天把银行全部换成创业板，这 400 元也买创业板。";
  } else if (tip.kind === "switch") {
    detail += "比值 " + rtxt + "，已经收到 0.58。今天把创业板全部换成银行，这 400 元也买银行。";
  } else if (entered.hold === "银行") {
    detail += "比值 " + rtxt + "，还在 0.24 上面。今天的 400 元继续买银行，先不换仓。落到 0.24 以下，再全仓换创业板。";
  } else {
    detail += "比值 " + rtxt + "，还没到 0.58。今天的 400 元继续买创业板，先不换仓。冲过 0.58，再全仓换银行。";
  }
  $("advice-detail").textContent = detail;

  paintQuote("cy", quote.cy);
  paintQuote("bk", quote.bk);
  paintQuote("sh", quote.sh);
  paintQuote("hs", quote.hs);
  paintRatio(ratio);

  const stat = document.querySelectorAll("#stats strong");
  stat[0].textContent = wan(book.mv, 0);
  stat[1].textContent = wan(book.dep, 0);
  stat[2].textContent = wan(book.pnl, 0);
  stat[3].textContent = (book.xirr * 100).toFixed(1) + "%";
  stat[4].textContent = "−" + (book.maxDd * 100).toFixed(1) + "%";
  const firstDay = book.days[0].date;
  const lastDay = book.days[book.days.length - 1].date;
  $("chart-caption").textContent =
    "从" + cnDate(firstDay) + "到" + cnDate(lastDay) + "，创业板指数K线，中证银行K线，二者比值及每日定投400元的资金盈利情况";

  let prevEnd = null;
  const body = document.querySelector("#years tbody");
  body.innerHTML = years
    .map((y, i) => {
      const start = prevEnd || y.start;
      prevEnd = y.end;
      const cells = [y.rate, Book.indexReturn(maps.sh, start, y.end), Book.indexReturn(maps.hs, start, y.end), Book.indexReturn(maps.cy, start, y.end)];
      return "<tr><td>" + yearName(y, i === 0, i === years.length - 1) + "</td>" + cells.map((c) => "<td>" + pct(c) + "</td>").join("") + "</tr>";
    })
    .join("");

  if (window.drawProfit) drawProfit($("profit"), book);
  if (window.drawChart) drawChart($("chart"), rows, book);
  if (window.drawYearRatio) drawYearRatio($("year-ratio"), rows, minutes || []);
}

async function tick() {
  const quote = await loadQuotes();
  let minutes = [];
  try { minutes = await loadTodayMinutes(); } catch (e) { /* 分钟线没取到，左边的一年日线照样画 */ }
  if (!history) return;
  render(quote, minutes);
}

async function main() {
  try {
    loadHistory();
    if (!history.length) throw new Error("empty");
    try { await mergeRecent(); } catch (e) { /* 收录的日线够用，新的几天没取到就先用今天的报价 */ }
    await tick();
    setInterval(() => {
      tick().catch(() => {
        $("advice-when").textContent = "行情刷新失败，过一会儿会再试";
      });
    }, 20000);
  } catch (err) {
    $("advice-title").textContent = "行情没取到";
    $("advice-detail").textContent = "页面要连到腾讯的行情才能算出今天怎么做。打开网络后再刷新一次。";
  }
}

main();
