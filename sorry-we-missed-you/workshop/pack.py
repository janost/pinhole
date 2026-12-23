import os; HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
import numpy as np, json, os, sys
from PIL import Image
from scipy import ndimage as ni
O=HERE+'out/'; D=HERE+'../room/'; os.makedirs(D,exist_ok=True)
CAM=np.array([.25,.35,1.5]); H=np.array([-.35,.02,1.55])
have=lambda n: os.path.exists(O+n+'.npz')
m=np.load(O+'main.npz'); alb,dr,gd,gc,pos,nor=[m[k] for k in('alb','dir','gd','gc','pos','nor')]; h,w=alb.shape[:2]
lum=lambda a:a.mean(-1)
def geo(P,Hh):
    q=P-Hh; d2=(q**2).sum(-1); return q, d2, np.maximum(q[...,1],1e-3)/np.sqrt(d2)
q,d2,cH=geo(pos,H); d=lum(dr)
# calibrate on the bare back wall, where incidence and distance are known
wall=(np.abs(pos[...,1]-5.2)<.002)&(pos[...,0]>.6)&(pos[...,0]<1.5)&(pos[...,2]>1.7)&(pos[...,2]<2.4)
cosP=q[...,1]/np.sqrt(d2); K=np.median((d*d2/(cH*cosP))[wall]); print('K',K,'wall px',wall.sum())
def nv(e,P,Hh):
    _,dd,ch=geo(P,Hh); return np.clip(e*dd/ch/K,0,1.0)
def save(name,*ch,q=80):
    a=np.stack([np.clip(c,0,1) for c in ch],-1); a=a+(np.random.default_rng(1).random(a.shape)-.5)*.5/255; im=Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1')); im.save(D+name+'.avif',quality=q,subsampling='4:4:4',speed=4); print(name,im.size,os.path.getsize(D+name+'.avif')//1024,'KB')
half=lambda a: a[:h//2*2,:w//2*2].reshape(h//2,2,w//2,2,*a.shape[2:]).mean((1,3))
pos=np.load(O+'pos.npz')['pos']; ph=np.load(O+'posh.npz')['pos'][:h//2,:w//2]
G=np.sqrt(np.clip(lum(gd*gc)*d2/cH/K,0,1))
door=None
if have('door'):
    e=lum(np.load(O+'door.npz')['dir']); Hd=np.array([-.35,.02,1.02]); q_,dd_,ch_=geo(ph,H); z=e*dd_/ch_; 
    wd=wall[1:h//2*2:2,1:w//2*2:2]; z=z/np.median(z[wd])*np.median(half(nv(d,pos,H))[wd]); door=np.asarray(Image.fromarray(np.sqrt(np.clip(z,0,1)).astype('f4')).resize((w,h),Image.BICUBIC))
n0=np.sqrt(nv(d,pos,H)); save('dir',n0,G,door if door is not None else n0,q=82)
save('alb',*[np.sqrt(np.clip(alb[...,i],0,1)) for i in range(3)],q=78)
dep=ph[...,1]; lo,hi=.35,5.25; z=((dep-lo)/(hi-lo)*65535).clip(0,65535).astype('u2')&0xfffc
Image.fromarray(np.stack([z>>8,z&255,z*0],-1).astype('u1')).save(D+'dep.png',optimize=True); print('dep',ph.shape,os.path.getsize(D+'dep.png')//1024)
for a,x in enumerate((-1.7,-.35,1.0)):
    ch=[]
    for b,zz in enumerate((.75,1.55,2.3)):
        n=f'tap{a}{b}'; ch.append(np.sqrt(nv(lum(np.load(O+n+'.npz')['dir']),ph,np.array([x,.02,zz]))) if have(n) else half(n0))
    save(f't{a+1}',*ch,q=60)
def nmf(M,k,it=400):
    r=np.random.default_rng(2); n=M.shape[1]; s=M[:,r.integers(0,n,60000)]
    W=np.abs(r.random((M.shape[0],k)))*s.mean(); Q=r.random((k,s.shape[1]))
    wt=1/(s.mean(0,keepdims=True)+s.mean()*.05); sw=s*wt
    for i in range(it*4): Q*=(W.T@s)/(W.T@W@Q+1e-12); W*=(sw@Q.T)/((W@Q*wt)@Q.T+1e-12)
    # solve the full maps with W fixed
    F=np.maximum(np.linalg.lstsq(W,M,rcond=None)[0],1e-6*M.mean())
    WW=W.T@W; WM=W.T@M
    for i in range(120): F*=WM/(WW@F+1e-12)
    e=np.abs(W@F-M).mean()/M.mean(); print('nmf err',e); return W,F
Wt=np.full((9,20),1/20.)
if have('cell43'):
    cells=[np.load(O+f'cell{a}{b}.npz') for a in range(5) for b in range(4)]
    hh,ww=cells[0]['ind'].shape[:2]; print(hh,ww,ph.shape)
    I=np.maximum(np.stack([lum(c['ind']).ravel() for c in cells]),0)/K; gch=half(gc)[:hh,:ww]; R=np.maximum(np.stack([(lum(c['gi'])*lum(gch)).ravel() for c in cells]),0)/K
    for M,k,off,names in((I,6,0,('i1','i2')),(R,3,6,('i3',))):
        W,F=nmf(M,k); mx=np.percentile(F,99.9,axis=1)*1.15; F=F/mx[:,None]; Wt[off:off+k]=(W*mx).T; F=np.sqrt(np.clip(F,0,1)).reshape(k,hh,ww)
        for i,n in enumerate(names): save(n,*F[i*3:i*3+3],q=76)
else:
    s=half(n0)*0+.2; [save(n,s,s,s) for n in('i1','i2','i3')]; Wt*=.0
json.dump({'dep':[lo,hi],'w':[[float(f'{x:.5g}') for x in r] for r in Wt]},open(D+'room.json','w')); os.system(f'du -sh {D}')
