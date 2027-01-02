// Bake full-rink blade grooves and displaced snow in physical rink coordinates.
// Rows run from -13.2 to 13.2 m, columns from -30.5 to 30.5 m. No tiling.
import fs from 'node:fs'
import path from 'node:path'
import {deflateSync,inflateSync} from 'node:zlib'
const root=process.argv[2], folder=path.join(root,'Ice')
fs.mkdirSync(folder,{recursive:true})
const clubs=JSON.parse(fs.readFileSync(path.join(root,'clubs.json'),'utf8'))
const w=4096,h=1772
function surface(club){
  let seed=127
  for(const c of club.id+club.rink.name+club.players.join(',')) seed=Math.imul(seed^c.charCodeAt(0),16777619)
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const spread=a=>(rand()*2-1)*a
  const data=Buffer.alloc(w*h*2)
  function score(i,p){
    if(data[i]<p)data[i]=p
  }
  function mark(x,z,channel,p){
    if(x<0||x>=w-1||z<0||z>=h-1)return
    const a=x|0,b=z|0,fx=x-a,fz=z-b,i=(b*w+a)*2+channel
    score(i,p*(1-fx)*(1-fz));score(i+2,p*fx*(1-fz))
    score(i+2*w,p*(1-fx)*fz);score(i+2*w+2,p*fx*fz)
  }
  function carve(x,z,angle,length,bend,load,brake=false){
    const count=Math.ceil(length*82),step=length*67.15/count,edge=rand()<.5?-1:1
    x=x*w/61+w/2;z=z*h/26.4+h/2
    for(let i=0;i<count;i++){
      const t=i/count,head=angle+bend*t,dx=Math.cos(head),dz=Math.sin(head)
      const pressure=load*Math.min(1,t*6,(1-t)*5)*(.8+.2*rand())
      mark(x,z,0,pressure)
      const ridge=edge*(brake?1+rand()*3:1.13)
      mark(x-dz*ridge,z+dx*ridge,1,pressure*(brake?.95:.53))
      if(brake&&rand()<.75){
        const d=edge*rand()*11
        mark(x-dz*d,z+dx*d,1,pressure*.6*rand())
      }
      x+=dx*step;z+=dz*step
    }
  }
  // Alternate pushes in transit followed by short crossovers in the attacking zone.
  for(let i=0;i<1150;i++){
    let x=spread(25),z=spread(12),a=(rand()<.5?0:Math.PI)+spread(.82)
    for(let j=0;j<5;j++){
      const side=j%2?1:-1,k=side*(.18+rand()*.32)
      const d=1.1+rand()*2.9
      carve(x,z+side*.16,a+k,d,-k+spread(.35),90+rand()*164)
      a+=spread(.31);x+=Math.cos(a)*d;z+=Math.sin(a)*d
      if(Math.abs(x)>28||Math.abs(z)>12)break
    }
  }
  for(const side of [-1,1]){
    for(let i=0;i<1250;i++){
      const a=spread(Math.PI),x=side*(19+spread(10)),z=spread(12)
      carve(x,z,a,.5+rand()*3.5,spread(1.7),74+rand()*181,i%6===0)
    }
    for(let i=0;i<280;i++){
      const x=side*(25.6+spread(1.2)),z=spread(1.85)
      carve(x,z,-Math.sign(z)*Math.PI/2+spread(.65),rand()*1.45+.2,spread(.85),140+rand()*115,true)
    }
    for(const x of [-21,-6.8,6.8,21]){
      for(let i=0;i<112;i++){
        const a=spread(Math.PI),r=.7+rand()*3.8
        carve(x+r*Math.cos(a),side*6.7+r*Math.sin(a),a+1.57,.4+rand()*2.2,spread(1.1),100+rand()*155,true)
      }
    }
    for(let i=0;i<380;i++)carve(spread(27),side*(11+rand()*2),rand()<.5?0:Math.PI,rand()*3+.6,spread(.8),87+rand()*168,true)
  }
  return data
}
let n=0,bytes=0
for(const club of clubs){
  if(process.argv[3]&&process.argv[3]!==club.id)continue
  const file=path.join(folder,(club.id==='CON'?'_CON':club.id)+'.bin')
  const data=surface(club),packed=deflateSync(data,{level:3})
  if(!inflateSync(packed).equals(data))throw Error(file)
  fs.writeFileSync(file,packed)
  bytes+=packed.length
  if(++n%25===0)console.log(n,bytes)
}
console.log('Complete',n,bytes)
