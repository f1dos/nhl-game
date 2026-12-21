# Домашние арены сезона 2026/27

Площадку в матче выбирает клуб хозяев. В 3D-эпизоде клавиша **5** даёт вид с нижнего яруса у синей линии, **6** показывает панораму зала. Эти же ракурсы доступны в меню камер.

## Как устроены арены

В [профиле клуба](../src/ui/homeRinks.ts) заданы цвет кресел, форма углов, наклон и вынос верхнего яруса, габариты видеокуба, высота перекрытий и тип конструкции. [Генератор интерьера](../src/ui/homeInterior.ts) строит зал из геометрии игры. Размеры художественные. У всех площадок общие границы игровой зоны, скамейки и система координат шайбы. Новые ракурсы не влияют на симуляцию.

За основу взяты [список арен НХЛ](https://en.wikipedia.org/wiki/List_of_National_Hockey_League_arenas), опубликованные клубами и аренами схемы и описания. Отдельные ориентиры — [два экрана в Сиэтле](https://www.nhl.com/news/seattle-kraken-arena-set-for-home-opener-327062794), [мосты в Нью-Йорке](https://www.msg.com/msg-english-follow-along-tour-guide), [профиль крыши в Калгари](https://wsmtp.cpci.ca/en/about_us/project_month/january_2013/), [крепость в Вегасе](https://www.nhl.com/goldenknights/tickets/single-game-member) и [особенности залов по обзору НХЛ](https://www.nhl.com/news/stanley-cup-playoff-arenas-each-has-unique-feature-343578704). Для «Калгари» используется [последний сезон в Saddledome](https://www.nhl.com/flames/news/flames-release-2026-27-season-schedule). Точное количество мест, планировка отдельных рядов и рекламные макеты в игре условны. При запуске матча для постройки зала не требуется подключаться к сайтам арен.

## Открытые источники по клубам

Клуб | Арена и ссылка на источник
--- | ---
ANA | [Honda Center](https://www.hondacenter.com/hondacenter/plan-your-visit/arena-info)
BOS | [TD Garden](https://www.tdgarden.com/plan-your-visit/seating)
BUF | [KeyBank Center](https://www.keybankcenter.com/plan-your-visit/faqs)
CAR | [Lenovo Center](https://www.nhl.com/hurricanes/news/know-before-you-go-2026-27-season-at-lenovo-center)
CBJ | [Nationwide Arena](https://www.nationwidearena.com/events-tickets/seating)
CGY | [Scotiabank Saddledome](https://scotiabanksaddledome.com/seating-map/)
CHI | [United Center](https://www.unitedcenter.com/scoreboard/)
COL | [Ball Arena](https://www.ballarena.com/events-tickets/seating-charts/)
DAL | [American Airlines Center](https://www.americanairlinescenter.com/home/seating-maps)
DET | [Little Caesars Arena](https://www.nhl.com/redwings/arena/a-z-guide)
EDM | [Rogers Place](https://www.nhl.com/oilers/arena/rogers-place-seating-map)
FLA | [Amerant Bank Arena](https://www.amerantbankarena.com/events/seating-charts)
LAK | [Crypto.com Arena](https://www.cryptoarena.com/teams/detail/kings)
MIN | [Grand Casino Arena](https://www.grandcasinoarena.com/events/seating-chart)
MTL | [Centre Bell](https://www.nhl.com/canadiens/tickets/ice-rental)
NJD | [Prudential Center](https://www.prucenter.com/seating)
NSH | [Bridgestone Arena](https://www.bridgestonearena.com/events/seating-charts)
NYI | [UBS Arena](https://ubsarena.com/venue-maps/)
NYR | [Madison Square Garden](https://www.msg.com/msg-english-follow-along-tour-guide)
OTT | [Canadian Tire Centre](https://www.canadiantirecentre.com/plan-your-visit-1/arena-map)
PHI | [Xfinity Mobile Arena](https://www.xfinitymobilearena.com/events/seating)
PIT | [PPG Paints Arena](https://www.ppgpaintsarena.com/plan_your_visit/a_to_z_guide)
SEA | [Climate Pledge Arena](https://climatepledgearena.com/arena-maps/)
SJS | [SAP Center](https://www.nhl.com/sharks/news/sharks-sports-entertainment-and-city-of-san-jose-extend-sap-center-lease-agreement)
STL | [Enterprise Center](https://www.enterprisecenter.com/events/seating-information)
TBL | [Benchmark International Arena](https://www.benchmarkintlarena.com/arena-guide/)
TOR | [Scotiabank Arena](https://www.scotiabankarena.com/events-and-tickets/seating)
UTA | [Delta Center](https://www.deltacenter.com/events/utah-mammoth-vs-carolina-hurricanes/)
VAN | [Rogers Arena](https://rogersarena.com/wp-content/uploads/2024/01/2324-FAN-CAN-Booklet-1128913030-REV2.pdf#page=20)
VGK | [T-Mobile Arena](https://www.t-mobilearena.com/arena-information)
WPG | [Canada Life Centre](https://www.canadalifecentre.ca/seating/)
WSH | [Capital One Arena](https://www.capitalonearena.com/plan-your-visit/seating-charts)
