# Cuts a figure out along its ink.
import numpy as np, runpy, os
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
from PIL import Image, ImageDraw
from scipy import ndimage as nd
F=runpy.run_path(HERE+'figures.py')['F']
A={f:np.load(f'{f}_art.npy') for f in ('north','south')}
yy,xx=np.mgrid[-14:15,-14:15]; disk=lambda r:(yy[14-r:15+r,14-r:15+r]**2+xx[14-r:15+r,14-r:15+r]**2)<=r*r+.5
ZONE={'Ursa Major':(28,14)}
def cut(name):
    c,mode,polys,*holes=F[name]; holes=holes[0] if holes else []
    pts=np.array([p for q in polys for p in q]); x0,y0=(pts.min(0)-24).astype(int); x1,y1=(pts.max(0)+24).astype(int); im=Image.new('L',(x1-x0,y1-y0)); d=ImageDraw.Draw(im)
    for q in polys: d.polygon([(x-x0,y-y0) for x,y in q],fill=255)
    for q in holes: d.polygon([(x-x0,y-y0) for x,y in q],fill=0)
    P=np.asarray(im)>0; ink=np.zeros(P.shape,np.float32); a=A[c]; sy,sx=max(0,y0),max(0,x0); s=a[sy:y1,sx:x1]; ink[sy-y0:sy-y0+s.shape[0],sx-x0:sx-x0+s.shape[1]]=s/255
    r=13 if mode=='t' else 0; Z=ZONE.get(name,(14,12)); r=max(r,Z[0]-4) if r else 0
    D=nd.binary_dilation(P,disk(14),iterations=1) if Z[0]<=14 else nd.binary_dilation(P,disk(14),iterations=2) if r else P; core=nd.binary_erosion(P,disk(13),iterations=1+2*(Z[0]>14)) if r else np.zeros_like(P)
    k=3 if mode=='t' else 5
    blk=ink>.4; wall=nd.binary_dilation(blk,disk(k))|nd.binary_erosion(nd.binary_dilation(blk,disk(9)),disk(9))|core
    free=~wall|~D; lab,n=nd.label(free); ids=np.unique(lab[~D]); ids=ids[ids>0]; bg=np.isin(lab,ids)
    M=~nd.binary_dilation(bg,disk(k))&D
    if mode=='t': M&=nd.binary_dilation(P,disk(Z[1]))
    M=nd.binary_opening(M,disk(2)); lab,n=nd.label(M); ar=np.bincount(lab.ravel()); ar[0]=0; keep=np.zeros(n+1,bool); keep[np.unique(lab[core&M])]=True; keep[0]=False; M=np.isin(lab,np.where((ar>1500)&(keep|(mode!='t')))[0]); M=nd.binary_fill_holes(M) if not holes else M
    return c,x0,y0,M,ink
