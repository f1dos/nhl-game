"""Prepare dry rink effects and per-club indoor horn responses."""
from pathlib import Path
import numpy as np
from scipy import signal
import soundfile as sf
from hashlib import sha256
import sys,json
library=Path(sys.argv[1])
out=library/'Sound'
out.mkdir(exist_ok=True,parents=True)
rate=32000
def take(name,stereo=False):
    data,sr=sf.read(library/(name+'.wav'),dtype='float32',always_2d=True)
    if not stereo: data=data.mean(1)
    z=signal.resample_poly(data,rate,sr,axis=0)
    return signal.sosfilt(signal.butter(2,48,btype='highpass',fs=rate,output='sos'),z,axis=0)
def save(name,data,fade=.025,loop=False):
    v=data.copy()
    if name in ('pass','trap','shot','wall','glass','mitt','stride','drive','carve','brake','net','draw','pad','bench'):
        # Retain a 4 ms lead so the event makes contact on the audible onset.
        start=np.flatnonzero(abs(v)>.125*np.max(abs(v)))[0]
        v=v[max(0,start-round(.004*rate)):]
    if not loop:
        head=min(round(.002*rate),len(v)//4)
        tail=min(round(fade*rate),len(v)//3)
        v[:head]*=np.linspace(0,1,head)
        v[-tail:]*=np.linspace(1,0,tail)
    peak=np.max(np.abs(v))
    assert np.isfinite(peak) and peak>.002
    sf.write(out/(name+'.wav'),v*(.85/peak),rate,subtype='PCM_16')
crowd=take('stands',True)
# Phase-independent overlap with equal power, cut *after* overlap: end and
# beginning are consecutive samples from the same real recording.
over=rate*3
w=np.linspace(0,np.pi/2,over)[:,None]
crowd[-over:]=crowd[-over:]*np.cos(w)+crowd[:over]*np.sin(w)
save('seats',crowd[over:],loop=True)
save('roar',take('cheers'),.9)
for source,clips in [('edges',[('stride',0,.52),('drive',.54,1.08),('carve',2.45,3.8),('brake',4,5.92)]),('shots',[('pass',.18,.79),('shot',1.64,2.50),('trap',3.31,4.35)]),('boards',[('hit',0,1.85)])]:
    audio=take(source)
    for name,l,r in clips:save(name,audio[int(l*rate):int(r*rate)],.09)
for key in ['wall','glass','mitt','gasp','net','draw','pad','bench']:save(key,take(key),.22 if key=='gasp' else .08)
horn=take('goal')
clubs=json.loads((library/'clubs.json').read_bytes())
def stadium(club):
    # Pitch / echo time and early reflections are a club sound design, not
    # a sample of the actual club recording. Derive time of flight from bowl size.
    key=club['id']
    seed=int.from_bytes(sha256(key.encode()).digest()[:4],'little')
    rng=np.random.default_rng(seed)
    spec=club.get('rink') or {}
    height=spec.get('roof',19+(seed%104)*.07)
    stretch=round((.76+(seed%75)/149)*100)
    blast=signal.resample_poly(horn,stretch,100)
    tail=1.1+height*.046
    z=np.arange(int(rate*tail))/rate
    echo=rng.standard_normal(len(z))*np.exp(-7*z/tail)
    echo=signal.sosfilt(signal.butter(1,2500,fs=rate,output='sos'),echo)
    echo*=.34/np.linalg.norm(echo)
    echo[0]=1.
    for delay,vol in ((height*2/343,.30),(height*2.35/343,.19),(height*3.4/343,.12)):
        echo[int(rate*delay)]+=vol
    # Layered low-pressure air horn resonator with the same envelope.
    layer=signal.resample_poly(blast,77+(seed//97)%19,100)
    blast[:len(layer)]+=layer*.41
    save("horn-"+key,signal.fftconvolve(blast,echo)[:int(rate*(len(blast)/rate+.79))],.29)
for club in clubs:stadium(club)
print('Prepared',len(clubs),'club horns and 18 rink effects')

