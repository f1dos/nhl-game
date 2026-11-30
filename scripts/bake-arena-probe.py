"""Bake a linear RGBE lighting probe for the rink (two diffuse bounces).

The enclosure is a proxy for the ice sheet, boards, bowl and ceiling. Six
rectangular overhead banks use next-event sampling at each diffuse hit.
Run with Python and NumPy from any directory.
"""
from pathlib import Path
import numpy as np

rng = np.random.default_rng(71021)
width, height, samples = 256, 128, 48
lo, hi = np.array([-34.,0.,-17.]), np.array([34.,14.,17.])
banks = np.array([(x,13.98,z) for x in [-19.,0.,19.] for z in [-8.,8.]])
emission = np.array([21.,22.,24.])
y,x = np.mgrid[0:height,0:width].reshape(2,-1)
total = np.zeros((len(x),3))

def norm(v):
    return v/np.maximum(1e-8,np.linalg.norm(v,axis=1,keepdims=True))

for _ in range(samples):
    yaw=((x+rng.random(len(x)))/width-.5)*2*np.pi
    pitch=(.5-(y+rng.random(len(y)))/height)*np.pi
    d=np.column_stack((np.cos(yaw)*np.cos(pitch),np.sin(pitch),np.sin(yaw)*np.cos(pitch)))
    p=np.tile([0.,1.4,0.],(len(x),1))
    weight=np.ones_like(p)
    for bounce in range(3):
        hit=np.where(d>0,hi-p,lo-p)/np.where(np.abs(d)>1e-10,d,1e-10)
        axis=np.argmin(hit,axis=1)
        p=p+d*np.min(hit,axis=1)[:,None]
        n=np.zeros_like(d)
        n[np.arange(len(d)),axis]=-np.sign(d[np.arange(len(d)),axis])
        ceiling=(axis==1)&(d[:,1]>0)
        on_bank=ceiling & (np.abs(np.abs(p[:,2])-8)<.66) & (np.min(np.abs(p[:,0,None]-banks[:,0]),axis=1)<2.6)
        if bounce==0: total+=on_bank[:,None]*emission
        weight[on_bank]=0
        ice=(axis==1)&(n[:,1]>0)
        albedo=np.where(ice[:,None],[.72,.79,.84],np.where((p[:,1]<1.1)[:,None],[.74,.76,.78],[.09,.12,.16]))
        weight*=albedo
        light=banks[rng.integers(0,6,len(x))].copy()
        light[:,0]+=rng.uniform(-2.6,2.6,len(x));light[:,2]+=rng.uniform(-.66,.66,len(x))
        path=light-p;dsq=np.sum(path*path,axis=1);wi=norm(path)
        flux=np.maximum(0,np.sum(wi*n,axis=1))*np.maximum(0,wi[:,1])*6*5.2*1.32/(np.pi*np.maximum(.02,dsq))
        total+=weight*emission*flux[:,None]
        tangent=norm(np.cross(n,np.where((axis==1)[:,None],[1.,0.,0.],[0.,1.,0.])))
        phi=rng.uniform(0,2*np.pi,len(x));r=np.sqrt(rng.random(len(x)))
        d=tangent*(r*np.cos(phi))[:,None]+np.cross(n,tangent)*(r*np.sin(phi))[:,None]+n*np.sqrt(1-r*r)[:,None]
        p+=n*.001

rgb=total/samples
mantissa,exponent=np.frexp(np.maximum(1e-12,rgb.max(axis=1)))
rgbe=np.column_stack((rgb*np.exp2(8-exponent)[:,None],exponent+128)).clip(0,255).astype('uint8')
out=Path(__file__).resolve().parents[1]/'src/assets/match-night/arena-light.hdr'
with out.open('wb') as f:
    f.write(f'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {height} +X {width}\n'.encode())
    for row in rgbe.reshape(height,width,4):
        f.write(bytes([2,2,width>>8,width&255]))
        for channel in row.T:
            for start in range(0,width,120):
                chunk=channel[start:start+120];f.write(bytes([len(chunk)])+chunk.tobytes())
