/** Observation only. Never consumes RNG or affects the next decision. */
export interface EntryReport {
  controlled:number;
  carryChances:number;
  dumps:number;
  recovered:number;
  chipChances:number;
  emptySeconds:number;
  extraShots:number;
  extraGoals:number;
  againstShots:number;
  againstGoals:number;
}

function blank():EntryReport{
  return {controlled:0,carryChances:0,dumps:0,recovered:0,chipChances:0,
    emptySeconds:0,extraShots:0,extraGoals:0,againstShots:0,againstGoals:0};
}

export const ENTRY_WINDOW=8;

export class EntryLog{
  readonly sides=[blank(),blank()];
  private rush?:{side:number;until:number;chip:boolean;held:boolean;sign:number};

  enter(side:number,sign:number,time:number,chip:boolean){
    this.rush={side,sign,chip,held:!chip,until:time+ENTRY_WINDOW};
    if(chip)this.sides[side].dumps++;
    else this.sides[side].controlled++;
  }
  clear(){this.rush=undefined}
  update(time:number,x:number,line:number,penalty:boolean,pulled:boolean[],dt:number){
    const rush=this.rush;
    if(rush && (rush.until<time || x*rush.sign<line || penalty || pulled[0] || pulled[1]))this.clear();
    if(pulled[0])this.sides[0].emptySeconds+=dt;
    if(pulled[1])this.sides[1].emptySeconds+=dt;
  }
  possess(side:number){
    const rush=this.rush;
    if(!rush)return;
    if(side!==rush.side)this.clear();
    else if(!rush.held){
      rush.held=true;
      this.sides[side].recovered++;
    }
  }
  onTarget(side:number,goal:boolean,pulled:boolean[]){
    const rush=this.rush;
    // A rebound cannot turn one entry into two successful entries.
    if(rush && rush.side===side && rush.held){
      if(rush.chip)this.sides[side].chipChances++;
      else this.sides[side].carryChances++;
      this.clear();
    }
    if(pulled[side]){
      this.sides[side].extraShots++;
      if(goal)this.sides[side].extraGoals++;
    }
    if(pulled[1-side]){
      this.sides[1-side].againstShots++;
      if(goal)this.sides[1-side].againstGoals++;
    }
  }
  report(){
    return this.sides.map(s=>({...s,emptySeconds:Math.round(s.emptySeconds*10)/10}));
  }
}
