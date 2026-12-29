// Original game artwork when the club has no usable image. Never derive the
// monogram from a game ID (which may contain collision suffixes or digits).
const outlines=[
  "M50 4 91 15V46Q91 76 50 96Q9 76 9 46V15Z",
  "M50 4A46 46 0 1 1 49.99 4Z",
  "M50 3 93 27 86 73 50 97 14 73 7 27Z",
  "M9 10Q27 14 50 5Q73 14 91 10L87 58Q84 80 50 96Q16 80 13 58Z",
  "M16 20 50 4 84 20 94 52 50 96 6 52Z"
];
const symbols = {
  crown:"M28 20 40 27 50 15 60 27 72 20 67 34H33Z",
  star:"M50 12 54 21 65 21 57 27 60 36 50 30 40 36 43 27 35 21 46 21Z",
  range:"M24 33 41 16 48 24 56 13 76 33H61L56 23 51 31 40 24 35 33Z",
  wings:"M22 18H39L50 28 61 18H78L71 24H63L55 32 65 27H72L63 34H37L28 27H35L45 32 37 24H29Z",
  bolt:"M49 13H63L52 22H64L39 37 47 26H37Z",
  horns:"M26 14Q27 26 40 23L50 20 60 23Q73 26 74 14Q79 28 62 30L58 35 50 31 42 35 38 30Q21 28 26 14Z",
  cross:"M45 15H55V20H62V28H55V34H45V28H38V20H45Z",
};
const symbolFor:Record<string,keyof typeof symbols>={
  ZUB:"horns",MAR:"wings",SOR:"wings",HSF:"wings",FAL:"wings",YAS:"wings",
  AVI:"wings",DUE:"wings",QUE:"crown",RYS:"horns",RYT:"crown",KA0:"range",
  VAL:"range",TR1:"range",SKI:"range",HAA:"cross",GYE:"range",TEA:"star",TBU:"star",
  DNE:"horns",SPS:"star",BUD:"crown",FEH:"bolt",RIG:"star",SHC:"bolt",
};
const lettering:Record<string,string>={
  AVI:"AB",MAR:"M",SOR:"ST",QUE:"QN",VAL:"VD",TR1:"TIK",SKI:"SKI",BUD:"BJA",
  DEA:"DEAC",FEH:"FA19",GYE:"GHK",HAA:"HÁ",SAP:"S23",SPS:"SS",DUE:"DUE",BEZ:"БС",
  DIM:"ДО",DNE:"ДЛ",ORS:"ЛО",MEV:"МВ",NEF:"НХ",PRG:"ПГ",RYS:"РГ",RYT:"РЛ",
  TEA:"U17",TBU:"U18",YAS:"ЯП",YUM:"ЮМ",ZUB:"ЗБ",BR1:"BK",DID:"HD",HSF:"HF",
  FAL:"HF2",RIG:"R17",LIJ:"LJ",PR0:"PR2",ZEJ:"ZJ",DEI:"DE2",MAC:"MAC",
  UGE:"ETO",FTI:"FTC",BAJ:"BH",SP0:"SC",EGE:"ET",LIZ:"LV",TIS:"TV",VAS:"VS",
};
type Club={name:string;color:string;accent:string};
export function clubInsignia(c:Club,key:string) {
  const name=c.name.toUpperCase().replace(/[^\p{L}\p{N} ]/gu," ").split(/ +/).filter(Boolean);
  const initials=lettering[key]??(name.length>1?name.map(w=>w[0]).join("").slice(0,3):name[0]?.slice(0,2)??"HC");
  const index=[...key].reduce((acc,char)=>acc*31+char.charCodeAt(0),0);
  const outline=outlines[index%outlines.length];
  const icon=symbols[symbolFor[key]]??Object.values(symbols)[Math.floor(index/5)%7];
  const primary=c.color,trim=c.accent;
  const scale=initials.length>3?22:initials.length>2?28:34;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="216" height="216" viewBox="0 0 100 100">
    <defs><clipPath id="in"><path d="${outline}"/></clipPath></defs>
    <path d="${outline}" fill="${primary}" stroke="#f8f6e8" stroke-width="4"/>
    <g clip-path="url(#in)">
      <path d="M0 0H50V100H0Z" fill="#061326" opacity=".23"/>
      <path d="M0 48 100 30V51L0 69ZM0 72 100 54V57L0 75Z" fill="${trim}" opacity=".28"/>
      <path d="${outline}" transform="translate(5 5)scale(.9)" fill="none" stroke="${trim}" stroke-width="3"/>
      <path d="${icon}" fill="${trim}" stroke="#081427" stroke-width="1"/>
      <path d="M26 69H74L69 73H31ZM35 76H65L60 79H40Z" fill="${trim}"/>
      <path d="M46 81H54L50 86Z" fill="#fff"/>
    </g>
    <path d="${outline}" fill="none" stroke="#101c2c" stroke-width="1.8"/>
    <text x="50" y="63" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900"
      font-size="${scale}" letter-spacing="-1" fill="#fff" stroke="#0a1828" stroke-width="4"
      paint-order="stroke" transform="rotate(-6 50 50)">${initials}</text>
  </svg>`;
}
