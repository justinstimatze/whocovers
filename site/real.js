// What real events cost, from the organizers' own published accounts or tax filings. Every figure was read at its source in December 2026.
// cost: dollars that year, leaving out what LEFT_OUT and each note name. Consumer prices (US city average, BLS) bring it to November 2026.
const CPI = {2017: 246.663, 2018: 252.885, 2022: 298.012, 2023: 307.671, 2024: 315.664, 2025: 324.122}, NOW = 336.04; // October each year, except November for 2025
const IRS = "https://www.irs.gov/charities-non-profits/form-990-series-downloads";
const row = (type, name, year, guests, days, cost, note, url) => ({type, name, year, guests, days, cost, note, url, head: cost * NOW / CPI[year] / guests / days});
export const REAL = [
  row("conference", "RubyConf, San Diego", 2023, 573, 3, 414000, "Catered, with paid staff and a production crew", "https://rubycentral.org/news/a-look-back-at-rubyconf-2023-featuring-the-brand-new-community-day/"),
  row("conference", "Library Publishing Forum, Minneapolis", 2024, 154, 2, 46179, "Breakfasts, box lunches and a reception; staff left out", "https://librarypublishing.org/lpforum24-finances-report-out/"),
  row("conference", "WordCamp Atlanta", 2023, 181, 2, 39439, "Run by volunteers", "https://make.wordpress.org/community/2023/11/14/events-of-the-month-october/"),
  row("conference", "Recovery is the Answer, Vermont", 2022, 200, 1, 18295, "Prizes left out", IRS),
  row("conference", "Raptor Research conference, Albuquerque", 2023, 323, 5, 121314, "Hotel catering and one dinner out", "https://raptorresearchfoundation.org/wp-content/uploads/2024/05/RRF-2023-Albuquerque-RRF-Conference-Final-Report.pdf"),
  row("conference", "WordCamp Phoenix", 2024, 224, 2, 30350, "Run by volunteers", "https://make.wordpress.org/community/2024/03/27/events-of-the-month-february-2024/"),
  row("conference", "WordCamp Rochester", 2023, 79, 1, 5100, "Run by volunteers", "https://make.wordpress.org/community/2023/10/18/events-of-the-month-september/"),
  row("conference", "The Perl Conference, near Washington", 2017, 245, 6, 72342, "Some space was free, but unfilled hotel rooms cost $10,657", "https://news.perlfoundation.org/2017/08/tpcna-2017-finance-report.html"),
  row("conference", "Rust Belt Rust, Ann Arbor", 2018, 130, 2, 10073, "Snacks and drinks, no meals", "https://www.integer32.com/2018/11/29/2018-rust-belt-rust-finance-report.html"),
  row("conference", "Commit Your Code, near Dallas", 2025, 860, 2, 63679, "No room rent in the accounts, and fast food for lunch", "https://www.commityourcode.com/financial-transparency-2025"),
  row("fundraiser", "Delgado College gala, New Orleans", 2022, 500, 1, 112647, "Held in a museum", IRS),
  row("fundraiser", "Stone Crab Fest, Tampa", 2022, 1200, 1, 176286, "Seafood was most of it", IRS),
  row("fundraiser", "Hoedown for Heroes, Colorado Springs", 2022, 400, 1, 53672, "Dinner and a speaker", IRS),
  row("fundraiser", "Rockin' the Cain's, Tulsa", 2022, 320, 1, 28041, "Dinner in a music hall", IRS),
  row("fundraiser", "DiscarDisco fashion show, Chicago", 2023, 222, 1, 13542, "Ballroom, light food", IRS),
  row("fundraiser", "Witches Night Out, Glen Carbon", 2023, 500, 1, 20516, "Outdoors in a park, with vendors", IRS)].sort((a, b) => b.head - a.head);
export const LEFT_OUT = {conference: "speakers' pay or travel", fundraiser: "prizes or the group's own staff"};
// Theater accounts rarely give a head count, so these stand as they are.
export const SHOWS = [
  {text: "Lightkeeper, New York, 2026: a 75-minute show, two performances, $7,462. Pay was about two thirds of it, and part of the rehearsal space was given.", url: "https://arttimemoney.substack.com/p/special-episode-time-is-fake-but"},
  {text: "my utopias, New York, 2026: seven actors, five performances, $37,825 with no rent. Each actor got about $2,500 for five weeks at about 25 hours a week.", url: "https://invitations.substack.com/p/invitation-004-you-cant-make-art"}];
export const middle = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
