// Copying to and from Excel, Google Sheets and Numbers. They all put tab-separated text on the clipboard; CSV files work too.
import {amount, each, units} from "./engine.js";

const PER = {once: "once", date: "each date", guest: "each guest", visit: "each guest, each date", night: "each hotel night", sleep: "each night of the stay", stay: "each guest, each night of the stay"};
export const perName = per => PER[per] || `every ${per} guests`;
const readPer = s => { const t = s.trim().toLowerCase(), n = t.match(/^every (\d+) guests?$/); return n ? Math.min(10000, Math.max(1, +n[1])) : Object.keys(PER).find(k => PER[k] === t); };
const HEAD = ["Item", "How many", "For", "Price each", "Total", "Lowest total", "Highest total", "Who covers it", "Kind"];
const round = x => Math.round(x * 100) / 100;
// Text that a spreadsheet would run as a formula gets a leading apostrophe. Tabs and line breaks can't break the grid.
const cell = v => { if (typeof v === "number") return String(v); const s = v.replace(/[\t\r\n]+/g, " "); return /^[=+\-@]/.test(s) ? "'" + s : s; };

export function toRows(p) {
  const rows = p.lines.map(l => { const t = amount(p, l); return [l.name, l.qty, perName(l.per), round(each(l, p.guests[1])), round(t), round(t * l.lo), round(t * l.hi), l.by || "Cash", l.kind]; });
  const cash = p.lines.reduce((s, l) => s + (l.by ? 0 : amount(p, l)), 0), gift = p.lines.reduce((s, l) => s + (l.by ? amount(p, l) : 0), 0);
  return [HEAD, ...rows, ["Total cash, before spare", "", "", "", round(cash)], ["Total given", "", "", "", round(gift)]];
}
export const toTSV = p => toRows(p).map(r => r.map(cell).join("\t")).join("\n");
export const toCSV = p => toRows(p).map(r => r.map(v => { const s = cell(v); return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n");

export function split(text) { // tab-separated if there is a tab anywhere, otherwise comma-separated; quoted cells may hold line breaks
  const sep = text.includes("\t") ? "\t" : ",", rows = [[]]; let cur = "", q = false, i = 0;
  for (; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && cur === "") q = true;
    else if (c === sep) { rows[rows.length - 1].push(cur); cur = ""; }
    else if (c === "\n") { rows[rows.length - 1].push(cur.replace(/\r$/, "")); cur = ""; rows.push([]); }
    else cur += c; }
  rows[rows.length - 1].push(cur.replace(/\r$/, ""));
  return rows.map(r => r.map(x => x.replace(/\s+/g, " ").trim()));
}
export function money(s) { // "$1,200.50" -> 1200.5; words, percentages and negatives -> null
  const t = s.replace(/(US|USD)?\s*\$|USD|\s/gi, ""); return /^\d{1,3}(,\d{3})+(\.\d+)?$|^\d*\.?\d+$|^\d+\.$/.test(t) ? parseFloat(t.replace(/,/g, "")) : null;
}
const NAMES = [["name", /^(item|description|line item|expense|name|category|what)s?$/], ["qty", /^(how many|qty|quantity|units?|count|number|hours|#)$/], ["per", /^(for|per|basis)$/],
  ["each", /^(price each|unit (price|cost)|price|rate|cost each|cost per( unit| person)?|each|per unit)$/], ["total", /^(total( cost)?|amount|budget(ed)?|estimate[d]?( cost)?|projected|subtotal|cost)$/],
  ["low", /^lowest total$/], ["high", /^highest total$/], ["by", /^(who covers it|covered by|paid by)$/], ["kind", /^kind$/]];
const KINDS = [["space", /venue|room|hall|theat|studio|space|rent$/i], ["food", /food|cater|lunch|dinner|breakfast|coffee|snack|drink|bar\b|meal/i],
  ["work", /hour|fee|staff|crew|wage|honorar|speaker|perform|teach|photograph|design|labor|actor|usher|security/i], ["fee", /insur|permit|licen|tax|royalt/i]];

function columns(rows) { // find a header row in the first five, or guess from the shape of the numbers
  for (let i = 0; i < Math.min(5, rows.length); i++) { const at = {};
    rows[i].forEach((c, j) => { const t = c.toLowerCase().replace(/[:*()$]/g, "").trim(), hit = NAMES.find(([k, re]) => !(k in at) && re.test(t)); if (hit) at[hit[0]] = j; });
    // "Cost" next to a "Total" means the price of one
    const heads = rows[i].map(c => c.toLowerCase().trim()), cost = heads.indexOf("cost"), total = heads.findIndex(c => /^(total|amount|subtotal)$/.test(c));
    if (cost >= 0 && total >= 0) { at.total = total; if (!("each" in at)) at.each = cost; }
    if (!("name" in at) && Object.keys(at).length) { const j = rows[i].findIndex((c, k) => !Object.values(at).includes(k)); if (j === 0) at.name = 0; }
    if ("name" in at && ("total" in at || "each" in at)) return {at, from: i + 1}; }
  const width = Math.max(...rows.map(r => r.length)), nums = [...Array(width).keys()].filter(j => { const v = rows.map(r => r[j] || "").filter(Boolean); return v.length && v.filter(x => money(x) !== null).length > v.length / 2; });
  const name = [...Array(width).keys()].find(j => !nums.includes(j) && rows.some(r => r[j])); if (name === undefined || !nums.length) return null;
  if (nums.length >= 3) { const [a, b, c] = nums, full = rows.filter(r => [a, b, c].every(j => money(r[j] || "") !== null));
    if (full.length && full.every(r => Math.abs(money(r[a]) * money(r[b]) - money(r[c])) < .05 * Math.max(1, money(r[c])))) return {at: {name, qty: a, each: b, total: c}, from: 0}; }
  return {at: {name, total: nums[nums.length - 1]}, from: 0};
}

// Pasted text -> lines for the plan, plus every row that was left out and why, so nothing disappears quietly.
export function fromText(text, p) {
  if (text.length > 500_000) throw Error("That's more than we can read at once. Paste only the budget rows.");
  const rows = split(text).filter(r => r.some(Boolean)), c = rows.length ? columns(rows) : null, lines = [], skipped = [], income = [], fixed = []; let earning = false;
  if (!c) throw Error("We couldn't find a column of names next to a column of amounts. Copy both columns and try again.");
  const {at, from} = c, get = (r, k) => k in at ? r[at[k]] || "" : "";
  for (const r of rows.slice(from)) {
    const name = get(r, "name").replace(/^'(?=[=+\-@])/, "").slice(0, 120), total = money(get(r, "total")), price = money(get(r, "each")); let qty = money(get(r, "qty").replace(/\s*(hours?|hrs?|people|days?|nights?|x)$/i, ""));
    if (!name) { skipped.push([r.filter(Boolean).join(" "), "no name"]); continue; }
    if (/^(grand |sub ?)?total\b|\btotal$/i.test(name)) { skipped.push([name, "a total; we add it up ourselves"]); continue; }
    if (/^(net|gross) .*(revenue|income|proceeds)$/i.test(name)) { skipped.push([name, "a total; we add it up ourselves"]); continue; }
    if (/^(total )?(expenses?|expenditures?|costs?|spending|outgoings?|money out)$/i.test(name)) { earning = false; skipped.push([name, "a heading; we add it up ourselves"]); continue; }
    if (total === null && price === null) {
      const odd = [get(r, "total"), get(r, "each")].find(Boolean); if (!odd && /^(income|revenue|funding|money in|sources?)\b/i.test(name)) earning = true;
      skipped.push([name, odd ? `we couldn't read "${odd.slice(0, 30)}"` : "a heading or a row with no amount"]); continue; }
    if (earning || /^(ticket (sales|income|revenue)( \(.*)?|((corporate|individual|additional|other|cash) )?(donations?|grants?|sponsors?(hips?)?)( (income|revenue))?)$/i.test(name)) {
      if (/ticket|admission|registration|box office/i.test(name)) skipped.push([name, "we work out ticket money from the price and guests"]); else if (income.length < 50) income.push({name, amount: Math.min(1e9, total ?? price * (qty ?? 1)), lo: 1, hi: 1}); continue; }
    let per = readPer(get(r, "per")), cost = price;
    if (cost === null) { cost = qty ? total / qty : total; if (!qty) qty = 1; } else if (qty === null) qty = !price || total === null ? 1 : total / price / (per ? Math.max(1, units(p, {qty: 1, per})) : 1);
    if (!per && price !== null && total !== null && qty > 0 && Math.abs(qty * price - total) > Math.max(1, total * .01)) { cost = total / qty; fixed.push(name); } // a column we don't know, such as days: the row's own total wins
    let match = false; if (!per) { per = "once"; if (qty === p.guests[1] && qty > 1 && (p.same || p.dates === 1)) { per = "guest"; qty = 1; match = true; } }
    if (lines.length >= 300 || cost > 1e7 || qty > 1e6) { skipped.push([name, "too large, or past 300 lines"]); continue; }
    const by = get(r, "by").replace(/^'(?=[=+\-@])/, "").slice(0, 60), kind = get(r, "kind").toLowerCase();
    const l = {name, qty, per, each: cost, lo: 1, hi: 1, kind: ["work", "space", "food", "goods", "fee"].includes(kind) ? kind : (KINDS.find(k => k[1].test(name)) || ["goods"])[0], by: /^cash$/i.test(by) ? "" : by, src: "Your spreadsheet"};
    const likely = units(p, l) * cost, lo = money(get(r, "low")), hi = money(get(r, "high"));
    if (likely > 0 && lo !== null && hi !== null && lo <= likely + .01 && hi >= likely - .01) { l.lo = Math.min(1, lo / likely); l.hi = Math.min(100, Math.max(1, hi / likely)); }
    if (match) l.match = true; lines.push(l);
  }
  if (!lines.length && !income.length) throw Error("We found the columns but no rows with both a name and an amount.");
  return {lines, skipped, income, fixed};
}
