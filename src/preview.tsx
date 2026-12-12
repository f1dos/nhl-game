import {createRoot} from "react-dom/client";
import {useMemo,useState} from "react";
import {newGame} from "./engine/database";
import KeyMatch from "./ui/KeyMatch";

function Preview(){
  const [round,change]=useState(0);
  const p=new URLSearchParams(location.search);
  const game=useMemo(()=>newGame("TOR",260027+7919*round),[round]);
  const home=game.teams.find(t=>t.id===p.get("home"))??game.teams.find(t=>t.id==="TOR")!;
  const away=game.teams.find(t=>t.id===(p.get("away")??"MTL")&&t.id!==home.id)??game.teams.find(t=>t.id!==home.id)!;
  return <KeyMatch key={round} home={home} away={away} seed={game.seed} again={()=>change(round+1)}/>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
