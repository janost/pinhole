# Takes out the small circles and the catalogue numbers next to them.
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
for f in ('north','south'):
    ink=np.load(f'{f}_clean.npy').astype(np.float32)/255
    lab,n=nd.label(ink>.4,np.ones((3,3))); sl=nd.find_objects(lab); area=np.bincount(lab.ravel())
    g=np.load(f'{f}_glyph.npz'); O=g['o'][:,:2]; Ast=g['a'][:,:2]
    cen=np.zeros((n+1,2)); size=np.zeros(n+1); mn=np.zeros(n+1)
    for i,s in enumerate(sl,1):
        h,w=s[0].stop-s[0].start,s[1].stop-s[1].start; cen[i]=((s[1].start+s[1].stop)/2,(s[0].start+s[0].stop)/2); size[i]=max(h,w); mn[i]=min(h,w)
    # which components are the little circles themselves
    circ=np.zeros(n+1,bool)
    for x,y in O:
        xi,yi=int(round(x)),int(round(y)); w=lab[yi-14:yi+15,xi-14:xi+15]; ids=np.unique(w[w>0])
        for i in ids:
            if size[i]<=30 and np.hypot(*(cen[i]-(x,y)))<6: circ[i]=True
    C=cen[circ]; T=cKDTree(np.r_[C,Ast]); d,_=T.query(cen)
    # digits: chunky, near a circle; fur is thin
    dt=nd.distance_transform_edt(ink>.4); thick=nd.maximum(dt,lab,np.arange(n+1))
    fill=area/np.maximum(1,size*mn)
    dig=(d<64)&(size<=52)&(mn>=6)&(size>=14)&~circ&(area>60)&(thick>2.1)
    small=(d<64)&(size<14)&~circ
    kill=circ|dig|small; kill[0]=False
    m=nd.binary_dilation(kill[lab],iterations=2)
    keep=(lab>0)&~kill[lab]
    out=np.where(m&~nd.binary_dilation(keep,iterations=1),0,ink); np.save(f'{f}_art.npy',(out*255).astype(np.uint8)); Image.fromarray(255-(out*255).astype(np.uint8)).save(f'{f}_art.png'); print(f,circ.sum(),dig.sum())
    if f=='north': out[2735:2775,1680:1716]=ink[2735:2775,1680:1716]; np.save('north_art.npy',(out*255).astype(np.uint8))   # the bear needs both eyes
