# Why now, for whom and against what

Desk research checked on 22 December 2026. "Source" means we read the page. "Our inference" means we did not find it written anywhere. No school, kitchen or lunch secretary has been interviewed yet. Questions for the first interviews are in [user-tests.md](user-tests.md).

## The problem in one paragraph

From 1 January 2027 Taiwan bans feeding food waste to pigs, which closes one outlet for kitchen waste. Schools in Taipei and Tainan already record how much lunch waste they produce. One total does not tell anyone what to change. A kilogram left in the serving tray points to headcount and batch size. A kilogram left on plates points to portions, menu or time to eat. PlateWise keeps the two apart and turns them into tomorrow's quantities.

## What the sources say

| Fact | Source | Read it with care |
| --- | --- | --- |
| A full ban on feeding food waste to pigs starts in 2027, after a transition year | [Focus Taiwan, 4 Dec 2025](https://focustaiwan.tw/politics/202512040014). The agriculture ministry said the date of 1 January 2027 had not changed, [reported 17 Jul 2026](https://life.tw/article/%E4%B8%8D%E6%98%AF%E6%81%A2%E5%BE%A9%E5%BB%9A%E9%A4%98%E9%A4%8A%E8%B1%AC-%E8%BE%B2%E6%A5%AD%E9%83%A8%E8%AA%AA%E6%98%8E-%E5%BE%AA%E7%92%B0%E5%8E%9F%E6%96%99%E9%A3%BC%E6%96%99-%E6%96%B0%E5%88%B6%E5%BA%A6-2027-3093227) | Household waste stopped earlier. Check for a new notice before quoting it in January |
| About 1.53 million students eat school lunch each day | [Public Television Service, 8 Jan 2026](https://news.pts.org.tw/article/789776) | The report gives no origin for the figure |
| Campus lunch produces about 210 tonnes of kitchen waste a day, about 110 g per person | [Foodnext, 24 Jun 2026](https://www.foodnext.net/news/newstrack/paper/6091173929), citing the environment ministry | An estimate from surveys in some counties. It includes staff and raw preparation scraps, so it is not all uneaten food |
| Tainan reports a fall from 60 g to between 32 and 34 g per person per day since November 2025 | [Tainan City Government, 17 Jun 2026](https://www.tainan.gov.tw/News_Content.aspx?n=13370&s=8819672) | The city's own figure. The page does not explain how it was measured. PlateWise had no part in it |
| In Taipei the caterer weighs lunch waste and school staff record the weight | [Central News Agency, 10 Sep 2026](https://cna.com.tw/news/aloc/202609100234.aspx) | A councillor said teachers were pushed to police leftovers. The city denies setting any target |
| In Tainan a councillor said schools upload weights daily and are compared on reductions, and parents said children were told to take leftovers home | [United Daily News, 30 Apr 2026](https://udn.com/news/story/7326/9472814) | The city denies asking students to take food home |
| Lunch secretaries are mostly teachers who also teach, with longer hours than other teachers | [Harvest Magazine in United Daily News, 10 May 2026](https://udn.com/news/story/123535/9488603) | A magazine report without a survey |
| Composting contracts run from NT$3,000 to NT$10,000 a tonne | [Central News Agency, 12 Jun 2026](https://www.cna.com.tw/news/ahel/202606120066.aspx) | One restaurant group's observation, not a school price |

## Who decides

| Person | What they control | What PlateWise gives them |
| --- | --- | --- |
| Lunch secretary, often a teacher | Headcounts and contact with the kitchen or caterer | An estimated headcount for tomorrow and the last lunches like it |
| Nutritionist or kitchen lead | Menu, batch size and portions | A suggested quantity, how often it would have run short, and which bin the waste came from |
| Student weighers | Two bins after lunch | Tare, weigh, done. No photos of people and no names |

The first school should cook on site and be able to change batch sizes. Where a caterer's contract fixes the number of meals, the useful part is the portion side, not the batch suggestion. This is our inference and the first thing to ask.

## What exists already

| Option | What it does well | What it leaves open for a school |
| --- | --- | --- |
| [Winnow](https://aws.amazon.com/marketplace/pp/prodview-daodgjgx7t5vg) | Camera and scale for commercial kitchens, listed at US$10,000 per site per year | Price and hardware |
| [Leanpath](https://www.leanpath.com/products/) | Tracks kitchen waste, plate waste and donations. [An FAO directory](https://agritechobservatory.review.fao.org/zh/leanpath) lists US$1,200 a month | Price and hardware |
| [Orbisk](https://agritechobservatory.review.fao.org/es/orbisk) | Automatic recognition, about EUR 7,000 a year on average | Price and hardware |
| [KITRO](https://www.kitro.ch/pricing) | Automatic bin monitoring, price on request | Price and hardware |
| [FamilyMart discounts](https://nevent.family.com.tw/cherishfood/) and similar retail offers | Sell food close to its date | Do not cover school lunch |
| [Food banks](https://www.foodbank-taiwan.org.tw/wheres-the-food) | Match and move donated food | Take suitable donations, do not reduce what is cooked |
| A spreadsheet or the city's reporting form | Free and familiar | Holds a total. Someone still has to split it, compare similar days and decide |

**The gap, by our inference.** Leanpath already separates plate waste, so separating it is not new. We found no free tool made for a Taiwanese school that takes the weighing some schools already do, splits it into two causes, works offline on a phone and carries the result into tomorrow's quantities. We did not search every local supplier.

## Surplus food is a side path in Taiwan

- Taipei said it has [no plan to give leftover lunches to disadvantaged groups or welfare organisations](https://www.cna.com.tw/news/aloc/202608060098.aspx) (6 Aug 2026).
- Kinmen's [guideline](https://law.kinmen.gov.tw/LawContent.aspx?id=GL000885) (24 Apr 2026) treats leftovers as waste, apart from approved take-home for students in need. It is a county reference, not a national rule.

So Rescue covers only food that never reached the serving line, checked by staff, where local rules allow it. Preventing the surplus comes first.

## Our own survey

Before this hackathon the student team surveyed 284 families in Taiwan during clean-plate challenges. Almost all said they care about climate change and 19% still threw away food every week. The earlier entry printed 95.6%, but no whole number of families out of 284 gives that figure (271 is 95.4%, 272 is 95.8%). Do not quote it until the team has checked the original count. The survey does not show why families waste food and says nothing about school kitchens. It is earlier work that the submission must disclose.

## What would prove us wrong

- Kitchens cannot change the batch, or already get an accurate headcount in the morning.
- Staff can only collect one mixed bin.
- The two-bin routine takes longer than the school accepts.

Each has a question in [user-tests.md](user-tests.md).
