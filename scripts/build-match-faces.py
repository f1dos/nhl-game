"""Bake the match head surfaces and atlas from local headshots.
Usage: python scripts/build-match-faces.py --photos PATH --model face_landmarker.task
Build dependencies: MediaPipe Tasks, NumPy and OpenCV. No runtime inference.
"""
import argparse
import base64
import json
import struct
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python.vision.face_landmarker import FaceLandmarksConnections as Topology

ASSETS = Path(__file__).resolve().parents[1] / "src/assets"
SIZE, COLUMNS = 128, 32
INNER_LIP = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]
# Bind-space bounds in metres, shared by both roles. UV occupies the last two channels.
LOW = np.array([-.145, 1.55, .235, 0, 0])
HIGH = np.array([.071, 1.81, .465, 1, 1])


def mesh_indices(points):
    edges = Topology.FACE_LANDMARKS_TESSELATION
    surface = [(edges[i].start, edges[i].end, edges[i+1].end) for i in range(0, len(edges), 3)]
    def facing(t):
        a,b,c = points[list(t), :2]
        return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    if np.median([facing(t) for t in surface]) < 0:
        surface = [(a,c,b) for a,b,c in surface]
    patches = []
    for loop, center in [(Topology.FACE_LANDMARKS_RIGHT_EYE,468), (Topology.FACE_LANDMARKS_LEFT_EYE,469)]:
        patches.extend((e.start,e.end,center) for e in loop)
    patches.extend((a,b,470) for a,b in zip(INNER_LIP, INNER_LIP[1:]+INNER_LIP[:1]))
    surface.extend((a,b,c) if facing((a,b,c)) >= 0 else (b,a,c) for a,b,c in patches)
    return np.array(surface, dtype="<u2")


def register(photo, p):
    eyes = (p[468] + p[473]) * .5
    eye_axis = p[473] - p[468]
    gaze = eye_axis / np.linalg.norm(eye_axis)
    # Keep the actual width, chin and nose relationships while fitting one helmet size.
    down = np.array([0., 1., 0.]) - gaze * gaze[1]
    down /= np.linalg.norm(down)
    coord = (p - eyes) @ np.array([gaze, down, np.cross(gaze, down)]).T
    width = coord[454,0] - coord[234,0]
    scale = .153 / width
    yscale = .114 / coord[152,1]
    xyz = coord * [scale, -(.62*scale + .38*yscale), -scale]
    # Bring the lips together for the neutral game expression. Photographic UVs
    # are kept intact; only the narrow strip between the inner lips is compressed.
    gap = max(0., xyz[13,1]-xyz[14,1]-.001)
    mid = (xyz[13]+xyz[14])*.5
    if gap > 0:
        sx = np.maximum(0., 1 - ((xyz[:,0]-mid[0])/.039)**2)
        sy = np.exp(-((xyz[:,1]-mid[1])/.017)**2)
        xyz[:,1] += np.clip((mid[1]-xyz[:,1])/gap, -.5,.5)*gap*sx*sy
    xyz += [-.037, 1.705, .381]
    source = np.float32(p[[468,473,152],:2])
    half_span = .46*np.linalg.norm(eye_axis)/width
    dest = np.float32([[.5-half_span,.354],[.5+half_span,.354],[.5,.967]])
    matrix = cv2.getAffineTransform(source, dest)
    uv = cv2.transform(p[None,:,:2].astype(np.float32), matrix)[0]
    tile = cv2.warpAffine(photo, matrix*(SIZE-1), (SIZE,SIZE), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    surface = np.c_[xyz,uv]
    surface = np.vstack((surface[:468],surface[[468,473]],(surface[13]+surface[14])*.5))
    return tile, surface


def build(photos, model):
    generated = []
    for name in ("regen-portraits.json", "regen-portraits-expansion.json"):
        generated.extend(json.loads((ASSETS / name).read_text()))
    sources = {p.stem: p for p in sorted(photos.glob("*")) if p.suffix.lower() in (".png", ".jpg") and p.stat().st_size}
    sources.update({f"r{i}": value for i,value in enumerate(generated)})
    folder = ASSETS / "match-night"
    keys = sorted((key for key in sources if key.isdigit()), key=int)
    keys.extend(f"r{i}" for i in range(len(generated)))
    rows = (len(keys) + COLUMNS-1)//COLUMNS
    atlas = np.zeros((rows*SIZE, COLUMNS*SIZE, 3), np.uint8)
    profiles, packed, indices = {}, bytearray(), None
    options = mp.tasks.vision.FaceLandmarkerOptions(base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),
        min_face_detection_confidence=.35, min_face_presence_confidence=.35)
    with mp.tasks.vision.FaceLandmarker.create_from_options(options) as landmark:
        for i,key in enumerate(keys):
            source = sources[key]
            data = source.read_bytes() if isinstance(source,Path) else base64.b64decode(source.split(",")[1])
            photo = cv2.imdecode(np.frombuffer(data,np.uint8),cv2.IMREAD_COLOR)
            result = landmark.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(photo,cv2.COLOR_BGR2RGB)))
            if not result.face_landmarks:
                raise ValueError(f"No usable facial landmarks for {key}")
            h,w = photo.shape[:2]
            points=np.array([[m.x*w,m.y*h,m.z*w] for m in result.face_landmarks[0]])
            tile, surface=register(photo,points)
            if indices is None:
                indices=mesh_indices(surface)
            packed.extend(np.rint(np.clip((surface-LOW)/(HIGH-LOW),0,1)*255).astype("u1").tobytes())
            y,x = i//COLUMNS*SIZE,i%COLUMNS*SIZE
            atlas[y:y+SIZE,x:x+SIZE] = tile
            cheeks=np.concatenate((tile[60:68,31:39],tile[60:68,89:97]))
            rgb=np.median(cheeks.reshape(-1,3),axis=0)[::-1]/255
            profiles[key]=[i,*[round(float(v),4) for v in rgb]]
    assert cv2.imwrite(str(folder/"player-faces.webp"),atlas,[cv2.IMWRITE_WEBP_QUALITY,90])
    (folder/"player-faces.json").write_text(json.dumps(dict(columns=COLUMNS,rows=rows,profiles=profiles),separators=(",",":")))
    (folder/"player-heads.bin").write_bytes(struct.pack("<HH",len(surface),indices.size)+indices.tobytes()+packed)
    print(f"Baked {len(keys)} heads, {len(surface)} vertices per face, {len(indices)} triangles")


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--photos",type=Path,required=True)
    parser.add_argument("--model",type=Path,required=True)
    args=parser.parse_args()
    build(args.photos,args.model)
