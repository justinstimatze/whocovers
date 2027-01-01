// Plans arriving from a link or a file are treated as hostile: size-capped while unpacking, then rebuilt field by field.
// Anything unknown is dropped and anything malformed throws, so the page only ever sees a plan of the right shape.
const MAX = 200_000;
const fail = m => { throw Error(m); };
const text = (v, max = 120) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, max) : fail("a name is missing");
const num = (v, lo, hi) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : fail("a number is out of range");
const whole = (v, lo, hi) => Number.isInteger(num(v, lo, hi)) ? v : fail("a count isn't a whole number");
const oneOf = (v, all) => all.includes(v) ? v : fail("an option isn't one we know");
const list = (v, max) => Array.isArray(v) && v.length <= max ? v : fail("a list is too long or missing");
const spread = r => ({lo: num(r.lo, 0, 1), hi: num(r.hi, 1, 100)});

export function clean(p) {
  if (!p || typeof p !== "object" || p.v !== 1) fail("this isn't a plan we can read");
  const g = list(p.guests, 3).map(x => whole(x, 1, 20000)); if (g.length !== 3 || g[0] > g[1] || g[1] > g[2]) fail("the guest numbers don't make sense");
  const aid = p.aid === undefined ? null : list(p.aid, 2).map(x => num(x, 0, 1)); if (aid && (aid.length !== 2 || aid[0] + num(p.comp, 0, 1) > 1 + 1e-9)) fail("more people get help than are coming");
  return {v: 1, type: oneOf(p.type, ["theater", "conference", "workshop", "fundraiser", "retreat"]), name: text(p.name), place: oneOf(p.place, ["portland", "oakland", "newyork", "elsewhere"]),
    start: oneOf(p.start, ["money", "guests", "price", "pay"]), dates: whole(p.dates, 1, 1000), same: p.same === true, guests: g,
    price: num(p.price, 0, 1e6), comp: num(p.comp, 0, 1), feePct: num(p.feePct, 0, .5), feeFlat: num(p.feeFlat, 0, 1000), money: num(p.money, 0, 1e9), spare: num(p.spare, 0, 1), ...(aid ? {aid} : {}), ...(p.trip === undefined ? {} : {trip: num(p.trip, 0, 1e6)}), ...(p.most === undefined ? {} : {most: whole(p.most, 1, 20000)}),
    lines: list(p.lines, 300).map(l => ({name: text(l.name), qty: num(l.qty, 0, 1e6), per: typeof l.per === "number" ? whole(l.per, 1, 10000) : oneOf(l.per, ["once", "date", "guest", "visit", "night", "sleep", "stay"]),
      each: num(l.each, 0, 1e7), ...spread(l), kind: oneOf(l.kind, ["work", "space", "food", "goods", "fee"]), by: text(l.by, 60), src: text(l.src, 160),
      ...(l.sizes ? {sizes: sizes(l.sizes)} : {}), ...(l.must === true ? {must: true} : {}), ...(l.habit ? {habit: text(l.habit, 200)} : {})})),
    income: list(p.income, 50).map(r => ({name: text(r.name), amount: num(r.amount, 0, 1e9), ...spread(r), ...(r.per === "guest" ? {per: "guest"} : {})}))};
}
function sizes(v) {
  const out = list(v, 20).map(s => [whole(list(s, 2)[0], 1, 20000), num(s[1], 0, 1e7)]);
  if (!out.length || out.some((s, i) => i && s[0] <= out[i - 1][0])) fail("the room sizes don't make sense");
  return out;
}

async function pump(stream, cap) { // read a stream, giving up as soon as it passes the cap
  const reader = stream.getReader(), parts = []; let size = 0;
  for (;;) { const {done, value} = await reader.read(); if (done) break; size += value.length; if (size > cap) { reader.cancel().catch(() => {}); fail("this plan is too big"); } parts.push(value); }
  const out = new Uint8Array(size); let at = 0; for (const x of parts) { out.set(x, at); at += x.length; } return out;
}
const through = (bytes, t) => new Blob([bytes]).stream().pipeThrough(t);

export async function pack(p) {
  const z = await pump(through(new TextEncoder().encode(JSON.stringify(clean(p))), new CompressionStream("deflate-raw")), MAX);
  let s = ""; for (const b of z) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function unpack(code) {
  if (!/^[\w-]{1,60000}$/.test(code)) fail("this link is damaged or cut short");
  let raw; try { const s = atob(code.replace(/-/g, "+").replace(/_/g, "/")); raw = Uint8Array.from(s, c => c.charCodeAt(0)); } catch { fail("this link is damaged or cut short"); }
  let bytes; try { bytes = await pump(through(raw, new DecompressionStream("deflate-raw")), MAX); } catch (e) { fail(/too big/.test(e.message) ? e.message : "this link is damaged or cut short"); }
  return read(new TextDecoder().decode(bytes));
}
export function read(json) {
  if (json.length > MAX) fail("this plan is too big");
  let p; try { p = JSON.parse(json); } catch { fail("this isn't a plan we can read"); } return clean(p);
}
