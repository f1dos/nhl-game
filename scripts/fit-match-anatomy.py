"""Fit an unadjusted Match Night character GLB, preserving both hand and skate sockets.

Usage: python scripts/fit-match-anatomy.py input.glb output.glb
Requires NumPy. Operates on the packed export, before the game loads its clips.
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np


def fit(source, destination):
    raw = Path(source).read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20+size])
    if doc["asset"].get("extras", {}).get("anatomicalFit"):
        raise ValueError("This asset already contains the fitted skeleton.")
    blob = bytearray(raw[28+size:])

    def array(index):
        a = doc["accessors"][index]
        view = doc["bufferViews"][a["bufferView"]]
        assert not view.get("byteStride")
        dims = {"SCALAR":1, "VEC2":2, "VEC3":3, "VEC4":4, "MAT4":16}[a["type"]]
        dtype = {5126:"<f4",5123:"<u2",5125:"<u4",5121:"u1"}[a["componentType"]]
        offset = view.get("byteOffset",0)+a.get("byteOffset",0)
        return np.frombuffer(blob,dtype,offset=offset,count=a["count"]*dims).reshape(-1,dims)

    def bounds(index, values):
        a=doc["accessors"][index]
        if "min" in a: a["min"]=values.min(0).tolist()
        if "max" in a: a["max"]=values.max(0).tolist()

    skin=doc["skins"][0]
    nodes=skin["joints"]
    names=[doc["nodes"][j]["name"] for j in nodes]
    ix=names.index
    goalie="Pad.L" in names
    inv=array(skin["inverseBindMatrices"]).reshape(-1,4,4).transpose(0,2,1)
    bind=np.linalg.inv(inv.astype(float))
    rest=bind[:,:3,3].copy()
    target=rest.copy()
    # Raise the hips inside the pants and shorten the lumbar section. Keep the
    # neck, boot soles and shaft in their authored places.
    for name,lift in [("Pelvis",.054),("Thigh.L",.054),("Thigh.R",.054),("Spine",.025)]:
        target[ix(name),1]+=lift
    for side in ["L","R"]:
        shoulder=ix("UpperArm."+side)
        target[shoulder,0]+=(1 if side=="L" else -1)*.008
        target[shoulder,1]-=.010
        target[shoulder,2]-=.005

    def bend(start,mid,end,length1,length2):
        a,b,c=map(ix,(start,mid,end))
        line=target[c]-target[a]
        distance=np.linalg.norm(line)
        axis=line/distance
        pole=rest[b]-rest[a]
        pole-=np.dot(pole,axis)*axis
        pole/=np.linalg.norm(pole)
        if not abs(length1-length2)<distance<length1+length2:
            raise ValueError(f"{mid} cannot reach its socket")
        along=(length1**2-length2**2+distance**2)/(2*distance)
        target[b]=target[a]+axis*along+pole*np.sqrt(max(0,length1**2-along**2))

    for side in ["L","R"]:
        bend("UpperArm."+side,"Forearm."+side,"Hand."+side,.321,.272)
        bend("Thigh."+side,"Shin."+side,"Foot."+side,.465,.445)

    # The joint frames retain their orientations. Translation tracks in the
    # authored clips need the same parent-local correction as the rest pose.
    parents={child:parent for parent,node in enumerate(doc["nodes"]) for child in node.get("children",[])}
    by_node={node:j for j,node in enumerate(nodes)}
    offsets={}
    for j,node in enumerate(nodes):
        parent=by_node.get(parents.get(node))
        delta=target[j]-rest[j]
        if parent is not None:
            delta=np.linalg.solve(bind[parent,:3,:3],delta-(target[parent]-rest[parent]))
        offsets[node]=delta
        if np.any(delta):
            item=doc["nodes"][node]
            item["translation"]=(np.array(item.get("translation",[0,0,0]))+delta).tolist()
    updated={}
    for clip in doc.get("animations",[]):
        for channel in clip["channels"]:
            dest=channel["target"]
            if dest["path"]!="translation" or dest["node"] not in offsets: continue
            delta=offsets[dest["node"]]
            if not np.any(delta): continue
            sampler=clip["samplers"][channel["sampler"]]
            out=sampler["output"]
            if out in updated:
                assert np.allclose(delta,updated[out])
                continue
            updated[out]=delta
            values=array(out)
            samples=values[1::3] if sampler.get("interpolation")=="CUBICSPLINE" else values
            samples+=delta
            bounds(out,values)
    bind[:,:3,3]=target
    inv[:]=np.linalg.inv(bind)

    # Align padded limb sections to the new centerlines. The radial fit is
    # independent of length, which keeps a bent elbow or knee from ballooning.
    transforms=np.tile(np.eye(3),(len(nodes),1,1))
    for side in ["L","R"]:
        for start,end,radius in [("UpperArm","Forearm",.85 if not goalie else .94),
                                 ("Forearm","Hand",.84 if not goalie else .94),
                                 ("Thigh","Shin",.95),("Shin","Foot",.96)]:
            j=ix(start+"."+side);k=ix(end+"."+side)
            old=rest[k]-rest[j];new=target[k]-target[j]
            unit=old/np.linalg.norm(old);axis=new/np.linalg.norm(new)
            v=np.cross(unit,axis)
            skew=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]])
            rotation=np.eye(3)+skew+skew@skew/(1+np.dot(unit,axis))
            axial=np.outer(unit,unit)
            transforms[j]=rotation@(axial*(np.linalg.norm(new)/np.linalg.norm(old))+(np.eye(3)-axial)*radius)
    # Keep chest depth under the pads. Pull the oversized apron up over the
    # pants; its upper edge and the neck stay fixed.
    for prim in doc["meshes"][0]["primitives"]:
        attrs=prim["attributes"]
        xyz=array(attrs["POSITION"])
        original=xyz.astype(float)
        normals=array(attrs["NORMAL"])
        baseNormals=normals.astype(float)
        joints=array(attrs["JOINTS_0"])
        weights=array(attrs["WEIGHTS_0"]).astype(float)
        if doc["accessors"][attrs["WEIGHTS_0"]].get("normalized"):
            weights/=np.iinfo(array(attrs["WEIGHTS_0"]).dtype).max
        weights/=weights.sum(1,keepdims=True)
        newpos=np.zeros_like(original);newnorm=np.zeros_like(original)
        normalMatrices=np.linalg.inv(transforms).transpose(0,2,1)
        for slot in range(weights.shape[1]):
            j=joints[:,slot];weight=weights[:,slot,None]
            newpos+=weight*(target[j]+np.einsum("nij,nj->ni",transforms[j],original-rest[j]))
            newnorm+=weight*np.einsum("nij,nj->ni",normalMatrices[j],baseNormals)
        torso=((joints<=ix("Chest"))*weights).sum(1)
        y=original[:,1]
        hem=np.clip((1.32-y)/.45,0,1)*np.clip((y-.77)/.09,0,1)
        mat=doc["materials"][prim["material"]]["name"]
        if " Cloth " in mat or mat.endswith(("Jersey","Roster lettering")):
            newpos[:,1]+=.052*hem*torso
            # Give the ribs some room over the obliques without pinching the waist.
            rib=np.exp(-((y-1.30)/.145)**2)*torso
            newpos[:,0]+=(original[:,0]+.035)*.045*rib
        if mat.endswith("Equipment") and not goalie:
            colors=array(attrs["COLOR_0"]).astype(float)
            if colors.max()>1: colors/=65535
            gloved=(abs(colors[:,0]-.105)<.001)&(colors[:,2]>.30)&(colors[:,2]<.55)
            axis=np.array([1.022,-1.257,.052]);axis/=np.linalg.norm(axis)
            rel=newpos[gloved]-[-.248,1.294,.351]
            newpos[gloved]-=.16*(rel-np.outer(rel@axis,axis))
        normals[:]=newnorm/np.maximum(np.linalg.norm(newnorm,axis=1,keepdims=True),1e-8)
        xyz[:]=newpos
        bounds(attrs["POSITION"],xyz)
    doc["asset"].setdefault("extras",{})["anatomicalFit"]=True
    header=json.dumps(doc,separators=(",",":")).encode()
    header+=b" "*(-len(header)%4)
    Path(destination).write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(header)+len(blob),len(header),0x4e4f534a)+header+struct.pack("<II",len(blob),0x004e4942)+blob)

if __name__=="__main__":
    fit(*sys.argv[1:])
