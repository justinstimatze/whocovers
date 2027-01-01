// Starting prices and the five starter events. Everything here is a first guess the organizer then edits.
// A source that starts with "Guess" is ours alone; every other one names where the number came from. Checked December 2026.
import {MAKERS} from "./engine.js";
export const CHECKED = "December 2026", STALE = Date.UTC(2027, 11, 31);
const MIT = county => `MIT Living Wage, one adult in ${county}, plus a year of inflation`;
const JAY = "Jay Suites weekday day rates", PEER = "US-wide: Peerspace's published range for a day";
const FEES = {feePct: .067, feeFlat: 1.84}; // Eventbrite: 3.7% + $1.79 a ticket, then 2.9% for processing

const CARD = {feePct: .029, feeFlat: .3}; // the usual US card fee, for tuition paid without a ticket seller

// sizes: [most people in the room, dollars a day]
export const PLACES = {
  portland: {name: "Portland, Oregon", wage: 29, wageSrc: MIT("Multnomah County"),
    stage: {sizes: [[40, 350], [100, 880]], lo: .8, hi: 1.4, src: "21ten, Shaking the Tree and NW Children's Theater rates"},
    meeting: {sizes: [[25, 550], [60, 1250], [150, 2500]], lo: .7, hi: 1.4, src: PEER + "; the 150-person price is a guess"}, hotel: 200, hotelSrc: "Guess"},
  oakland: {name: "Oakland and the East Bay", wage: 33.5, wageSrc: MIT("Alameda County"),
    stage: {sizes: [[47, 600], [150, 2300]], lo: .75, hi: 1.4, src: "Pan Theater, Peerspace and Flux hourly rates, as an evening"},
    meeting: {sizes: [[25, 700], [60, 1500], [150, 3000]], lo: .7, hi: 1.4, src: "Guess, a fifth above Peerspace's national range"}, hotel: 230, hotelSrc: "Guess"},
  newyork: {name: "New York City", wage: 39.5, wageSrc: MIT("New York County"),
    stage: {sizes: [[99, 1300]], lo: .73, hi: 1.55, src: "TADA! and Royal Family Productions day rates, $945 to $2,000"},
    meeting: {sizes: [[25, 1200], [40, 2500], [60, 3500], [94, 3800]], lo: .8, hi: 1.25, src: JAY}, hotel: 343, hotelSrc: "Federal travel rate for spring, plus hotel tax"},
  elsewhere: {name: "Somewhere else in the US", wage: 29, wageSrc: "Median US event planner's hourly wage, federal survey, May 2025",
    stage: {sizes: [[50, 700], [100, 1500]], lo: .5, hi: 1.8, src: "Guess"},
    meeting: {sizes: [[25, 550], [60, 1250], [150, 2500]], lo: .7, hi: 1.4, src: PEER + "; the 150-person price is a guess"}, hotel: 180, hotelSrc: "Guess"}};

const line = (name, qty, per, price, kind, lo, hi, src, more = {}) => ({name, qty, per, each: price, lo, hi, kind, by: "", src, ...more});
const work = (P, name, qty, per, lo, hi, more) => line(name, qty, per, P.wage, "work", lo, hi, P.wageSrc, more);
const room = (name, qty, per, r, others = 0) => ({...line(name, qty, per, r.sizes[0][1], "space", r.lo, r.hi, r.src), sizes: (all => all.length ? all : [[1, r.sizes.at(-1)[1]]])(r.sizes.map(([n, d]) => [n - others, d]).filter(s => s[0] > 0))});
const promo = (dollars) => line("Promotion", 1, "once", dollars, "goods", .3, 3, "Guess", {must: true});
const insurance = () => line("Event insurance", 1, "once", 180, "fee", .42, 1.7, "US-wide: Insureon average; others from $75 to $300", {must: true});

// Things people often add. Same shape as any line.
export const EXTRAS = P => [
  line("Photographer, by the hour", 3, "once", 250, "work", .6, 1.6, "Published US event rates, $150 to $400 an hour", {habit: "Ask a guest with a good camera to take ten pictures you name in advance."}),
  line("Sound system with an engineer", 1, "date", 900, "goods", .45, 3.3, "US-wide: BTR price survey for about 150 people"),
  line("Small sound system", 1, "date", 200, "goods", .5, 2.25, "US-wide: BTR price survey for up to 50 people"),
  line("Tables, chairs and linens", 1, "guest", 10, "goods", .5, 1.5, "US-wide: UseCalcPro rental survey, $5 to $15 a guest"),
  line("Coffee and snacks", 1, "visit", 14, "food", .7, 1.4, "US-wide: DiningRated, $8 to $15 plus tax and tip"),
  line("Boxed lunch", 1, "visit", 22, "food", .7, 1.35, "US-wide: DiningRated, $12 to $22 plus tax and tip"),
  line("Drinks and a bartender", 1, "visit", 25, "food", .6, 1.6, "US-wide: DiningRated, $15 to $40 a guest"),
  work(P, "Door and cleanup crew, in hours", 5, "date", .7, 1.6),
  line("Sign language interpreters, by the hour", 4, "date", 95, "fee", .7, 1.6, "Guess", {must: true}),
  line("Paid advertising", 1, "once", 300, "goods", .3, 3, "Guess", {habit: "Ask twenty people to bring one person each first."})];

export const TYPES = {
  theater: {name: "Theater show", blurb: "A small show with a rented room and a cast",
    people: "How many performers?", start: {people: 3, length: 60, guests: 20, dates: 1, price: 30, money: 3500}, same: false, performers: "The performers",
    lines: (P, a) => [
      work(P, "Performers rehearsing, in hours", (a.length ?? 60) * a.people, "once", .4, 1.4, {src: "An hour each per minute on stage, a producers' rule of thumb; " + P.wageSrc}),
      work(P, "Performers on show days, in hours", 2.5 * a.people, "date", .8, 1.6, {must: true}),
      work(P, "Setup crew, in hours", 10, "once", .6, 1.6), work(P, "Crew and door, in hours", 5, 40, .8, 1.6),
      room("The room on show days", 1, "date", P.stage), room("The room for one setup day", 1, "once", P.stage),
      line("Rehearsal room, by the hour", a.length ?? 60, "once", 25, "space", .2, 1.8, "Guess"),
      line("Script and music rights", 1, "date", 100, "fee", 0, 2, "Guess; nothing if you wrote it", {must: true}), promo(200),
      line("Set, props and costumes", 1, "once", 250, "goods", .4, 2.5, "Guess"), insurance(),
      work(P, "Directing, design and producing, in hours", 64, "once", .6, 2, {by: "You"})]},
  conference: {name: "Conference", blurb: "Speakers, a day or two, and lunch", people: "How many speakers?", pay: "What will you pay each speaker?", team: "How many organizers need a hotel and travel?", fly: "How many speakers need a hotel and travel?",
    start: {people: 5, guests: 40, dates: 1, price: 75, money: 5000, fee: 500, team: 0, fly: 2}, same: true, performers: "The speakers",
    lines: (P, a) => { const us = a.people + a.team + (a.team ? 0 : 1); return [
      line("Speaker fees", a.people, "once", a.fee, "work", .8, 1.4, "Your number"),
      room("The room", 1, "date", P.meeting, us), promo(300),
      ...(a.fly ? [line("Speakers' hotel nights", a.fly, "night", P.hotel, "fee", .65, 1.25, P.hotelSrc, {must: true}), line("Speakers' trips", a.fly, "once", 350, "fee", .45, 1.7, "Guess", {must: true})] : []),
      line("Breakfast, lunch and coffee for guests", 1, "visit", 75, "food", .6, 1.45, "US-wide: UseCalcPro, $50 to $100 a day, plus tax and tip"),
      line("The same food for speakers and organizers", us, "date", 75, "food", .6, 1.45, "US-wide: UseCalcPro, $50 to $100 a day, plus tax and tip"),
      ...(a.team ? [line("Organizers' hotel nights", a.team, "night", P.hotel, "fee", .65, 1.25, P.hotelSrc, {must: true}),
        line("Organizers' trips", a.team, "once", 350, "fee", .45, 1.7, "Guess", {must: true}),
        line("Organizers' other meals", a.team, "night", 90, "fee", .6, 1.4, "Federal travel meal rate for New York, less the food already served", {must: true})] : []),
      line("Dinner for speakers and organizers", us, "once", 80, "food", .5, 1.5, "Guess", {habit: "Thank speakers with a long lunch together on the day."}),
      {...line("Microphones and screen", 1, "date", 300, "goods", .3, 3, "US-wide: BTR price survey for up to 50 and about 150 people"), sizes: [[60, 300], [150, 900]]},
      insurance(), line("Badges and signs", 1, "once", 200, "goods", .5, 2, "corporateevents.at, $120 to $350 for basic signs"),
      work(P, "Planning, in hours", 120, "once", .5, 1.7, {by: "You"})]; }},
  workshop: {name: "Workshop or class", blurb: "A teacher, a room and materials", people: "How many teachers?", start: {people: 1, guests: 12, dates: 1, price: 60, money: 300}, same: true, performers: "The teachers",
    lines: (P, a) => [
      work(P, "Teaching, in hours", 4 * a.people, "date", .9, 1.3), work(P, "Preparing the class, in hours", 12 * a.people, "once", .5, 2),
      {...line("The room, by the hour", 5, "date", 75, "space", .4, 2, "US-wide: Peerspace, $75 an hour on average; rooms over 30 are a guess"), sizes: [[30, 75], [60, 150], [150, 300]]},
      line("Materials", 1, "guest", 15, "goods", .3, 2.5, "Guess"), line("Coffee and snacks", 1, "visit", 14, "food", .7, 1.4, "US-wide: DiningRated, $8 to $15 plus tax and tip", {habit: "Ask people to bring a mug and something to share."}),
      insurance(), work(P, "Promotion and sign-ups, in hours", 10, "once", .5, 2, {by: "You"})]},
  fundraiser: {name: "Fundraiser", blurb: "A dinner or party that raises money", people: "How many performers or hosts?", start: {people: 1, guests: 100, dates: 1, price: 100, money: 2000}, same: true, performers: "The performers",
    lines: (P, a) => [
      {...line("The hall", 1, "date", 1000, "space", .5, 1.7, "VolunteerBadge, $3,000 to $8,000 for 200 people; the smaller hall is a guess"), sizes: [[75, 1000], [200, 5000], [400, 9000]]},
      line("Buffet dinner", 1, "visit", 65, "food", .6, 1.7, "US-wide: DiningRated, $30 to $60 with staff, plus tax and tip"),
      line("Tables, chairs and linens", 1, "guest", 10, "goods", .5, 1.5, "US-wide: UseCalcPro rental survey, $5 to $15 a guest"),
      work(P, "Performers or hosts, in hours", 5 * a.people, "date", .8, 1.5), work(P, "Setup, door and cleanup, in hours", 6, 25, .8, 1.5),
      line("Small sound system", 1, "date", 200, "goods", .5, 2.25, "US-wide: BTR price survey"), insurance(),
      line("Printed programs", 1, "guest", 1, "goods", .4, 3, "corporateevents.at print prices", {habit: "Put the program on one poster by the door."}),
      work(P, "Planning, in hours", 80, "once", .5, 2, {by: "You"})],
    income: a => [{name: "Donations on the night", amount: 40, per: "guest", lo: .2, hi: 2.5}, {name: "Sponsors", amount: 1000, lo: 0, hi: 3}]},
  retreat: {name: "Residential class or retreat", blurb: "People live, learn and make things together for days", people: "How many leaders?",
    start: {people: 2, guests: 12, dates: 7, price: 1800, money: 0, beds: 16, board: 700, some: 4, off: 50, swap: 1, trip: 1000, hours: 0, audience: 0}, same: true, performers: "The leaders",
    lines: (P, a) => { const BED = "Our middle of two US retreat centers' 2026 rates: $48 for a bed alone, $146 with meals", FOOD = "One US retreat center charges $34.50 a day; cooking together can cost less"; return [
      line("Beds and meeting rooms for participants", 1, "stay", 90, "space", .55, 1.4, BED), line("Beds for leaders", a.people, "sleep", 90, "space", .55, 1.4, BED, {must: true}),
      line("Meals for participants", 1, "visit", 40, "food", .6, 1.5, FOOD), line("Meals for leaders", a.people, "date", 40, "food", .6, 1.5, FOOD),
      work(P, "Leaders teaching and running the days, in hours", 8 * a.people, "date", .7, 1.5), work(P, "Leaders preparing, in hours", 60 * a.people, "once", .4, 2.5),
      line("Leaders' trips", a.people, "once", 450, "fee", .3, 2.5, "Guess", {must: true}), line("Van and fuel", 1, "date", 100, "goods", .3, 2, "Guess"),
      line("Materials", 1, "guest", a.hours ? 75 : 25, "goods", .3, 2.5, "Guess"), insurance(), promo(300),
      ...(a.audience ? [line("Beds, meals and outings for the audience", a.audience, "once", 900, "fee", .4, 2, "Guess", {must: true})] : []),
      ...(a.hours ? [work(P, "Participants making the work, in hours", a.hours, "guest", .7, 1.5, {by: MAKERS, src: "Your hours; " + P.wageSrc})] : []),
      work(P, "Choosing people and planning, in hours", 120, "once", .5, 2, {by: "You"})]; },
    income: a => a.board ? [{name: "Room and board", amount: a.board, per: "guest", lo: 1, hi: 1}] : []}};

export const FREE = {space: "The room", food: "Food", goods: "Equipment and materials", crew: "Crew and helpers", cast: "The people performing, teaching or speaking"};
export const STARTS = {money: "I have this much money", guests: "I expect this many people", price: "Tickets must cost this much", pay: "Everyone must be paid"};

// Answers to the first questions, turned into a full plan.
export function build(a) {
  const T = TYPES[a.type], P = PLACES[a.place], free = new Set(a.free || []), cast = /^(performers|speaker fees|teaching|preparing|leaders (teaching|preparing))/i, crew = /crew|cleanup/i;
  const lines = T.lines(P, a).map(l => {
    const by = l.by || (l.kind === "space" && free.has("space") ? "The room's owner" : l.kind === "food" && free.has("food") ? "A food sponsor" :
      l.kind === "goods" && !l.must && free.has("goods") ? "Lenders" : l.kind === "work" && cast.test(l.name) && free.has("cast") ? T.performers :
      l.kind === "work" && crew.test(l.name) && free.has("crew") ? "Volunteers" : "");
    return {...l, by};
  });
  const g = a.guests, stay = a.type === "retreat";
  // People apply and are chosen, so the count moves less than an audience does, and it can't pass the beds. How much less is our guess.
  const more = stay ? {trip: a.trip, most: Math.max(1, a.beds - a.people), aid: [Math.min(1, a.some / g), Math.min(1, a.off / 100)]} : {};
  const range = stay ? [Math.max(1, Math.round(g * .85)), g, Math.max(g, Math.min(more.most, Math.round(g * 1.2)))] : [Math.max(1, Math.round(g * .7)), g, Math.round(g * 1.2)];
  return {v: 1, type: a.type, name: a.name || T.name, place: a.place, start: a.start, dates: a.dates, same: T.same,
    guests: range, price: a.price, comp: stay ? Math.min(1, a.swap / g) : .05, ...(stay ? CARD : FEES), ...more, money: a.money, spare: .1,
    lines, income: T.income ? T.income(a) : []};
}
