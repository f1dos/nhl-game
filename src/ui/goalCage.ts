import * as THREE from "three";
import cageData from "../assets/match-night/goal-cage.json";
import { RINK } from "../engine/rink";
import { unpack } from "./matchArt";

const parts = unpack<Record<string,[number[],number[]]>>(cageData);

export function installGoals(parent: THREE.Group, own: <T extends {dispose():void}>(item:T)=>T) {
  const ends = [-1,1].map(side => {
    const group = new THREE.Group();
    group.rotation.y = side < 0 ? Math.PI : 0;
    group.position.x = side * RINK.goalLine;
    parent.add(group);
    return {group, age:{value:2}, point:{value:new THREE.Vector2()}};
  });
  for (const [name,[coordinates,indices]] of Object.entries(parts)) {
    const geometry = own(new THREE.BufferGeometry());
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(coordinates.map(n=>n/10000),3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    for (const end of ends) {
      const cord = name==="Net" || name==="Roof";
      const material = own(new THREE.MeshStandardMaterial({
        color:name==="Enamel" ? "#b61c27" : name==="Support" ? "#849095" : "#f6f3e5",
        roughness:cord ? .88 : .47, metalness:name==="Enamel" ? .26 : 0,
      }));
      if (cord) material.onBeforeCompile = shader => {
        shader.uniforms.impactTime=end.age;
        shader.uniforms.impactPoint=end.point;
        shader.vertexShader="uniform float impactTime; uniform vec2 impactPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          float radius=length(position.zy-impactPoint);
          float t=max(0.,impactTime-radius*.075);
          float pins=smoothstep(.035,.34,position.x)*smoothstep(.04,.22,position.y);
          transformed.x+=.32*pins*exp(-4.4*t-1.7*radius)*sin(23.*t);
        `);
      };
      end.group.add(new THREE.Mesh(geometry,material));
    }
  }
  return {
    impact(x:number,z:number,height:number) {
      const end=ends[x<0 ? 0 : 1];
      end.point.value.set(THREE.MathUtils.clamp(z*Math.sign(x),-.90,.90),THREE.MathUtils.clamp(height,.06,1.18));
      end.age.value=0;
    },
    advance(dt:number) {
      for(const end of ends) end.age.value=Math.min(3,end.age.value+dt);
    }
  };
}
