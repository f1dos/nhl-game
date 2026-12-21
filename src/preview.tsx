import {createRoot} from "react-dom/client";
import {useMemo,useState} from "react";
import {newGame} from "./engine/database";
import KeyMatch from "./ui/KeyMatch";

import {createClubMatch} from "./engine/careerMatch";
function Preview(){
  const [round,change]=useState(0);
  const p=new URLSearchParams(location.search);
  const game=useMemo(()=>newGame("TOR",260027+7919*round),[round]);
  const home=game.teams.find(t=>t.id===p.get("home"))??game.teams.find(t=>t.id==="TOR")!;
  const away=game.teams.find(t=>t.id===(p.get("away")??"MTL")&&t.id!==home.id)??game.teams.find(t=>t.id!==home.id)!;
  const match=()=>createClubMatch(home,away,game.seed,false,false);
  return <KeyMatch key={round} createMatch={match} ru={p.get("lang")!=="en"} again={()=>change(round+1)}/>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);


import "./ui/transitionPanel.css";
import "./ui/keyMatch.css";
import "./ui/keyBench.css";
import "./ui/frequency.css";
import "./ui/highlightReview.css";
