# Finds the graduated circle on each chart. The paper has stretched, so its radius is followed all the way round.
import numpy as np, json
from PIL import Image
from scipy import ndimage as nd
C={'north':(2471,3025.5,1870,1990),'south':(2668.7,2894.7,1980,2200)}
def dp(S,step=1):
    # S[theta, r]: best closed path maximizing the sum with |dr|<=step
    n,m=S.shape; S2=np.concatenate([S,S,S]); acc=np.zeros_like(S2); back=np.zeros(S2.shape,np.int8); acc[0]=S2[0]
    for i in range(1,len(S2)):
        p=acc[i-1]; c=np.stack([np.r_[-1e9,p[:-1]]-.06,p,np.r_[p[1:],-1e9]-.06]); k=c.argmax(0); back[i]=k-1; acc[i]=S2[i]+np.take_along_axis(c,k[None],0)[0]
    j=int(acc[-1].argmax()); path=np.zeros(len(S2),int)
    for i in range(len(S2)-1,-1,-1): path[i]=j; j+=int(back[i][j])
    return path[n:2*n]
for f,(cx,cy,a,b) in C.items():
    ink=np.load(f'{f}_ink.npy').astype(np.float32)/255
    N=3600; th=np.linspace(0,2*np.pi,N,endpoint=False); r=np.arange(a,b,1.)
    P=nd.map_coordinates(ink,[cy+np.outer(np.sin(th),r),cx+np.outer(np.cos(th),r)],order=1)
    Image.fromarray((255-P*255).astype(np.uint8)).resize((len(r)*3,1800)).rotate(90,expand=True).save(f'{f}_polar.png')
    best=None
    for d in range(16,60):
        S=P.copy()[:,:-d]+P[:,d:]; S=nd.gaussian_filter1d(S,2,axis=0,mode='wrap')
        p=dp(S); sc=S[np.arange(N),p].mean()
        if best is None or sc>best[0]: best=(sc,d,p)
    sc,d,p=best; print(f,'score',sc,'gap',d,'r',a+p.min(),a+p.max())
    np.save(f'{f}_ring.npy',np.c_[th,a+p])
    json.dump({'gap':d,'c':[cx,cy]},open(f'{f}_ring.json','w'))
    R=a+p; A=np.c_[np.ones(N),np.cos(th),np.sin(th),np.cos(2*th),np.sin(2*th)]; s=np.linalg.lstsq(A,R,rcond=None)[0]; print(s.round(1),'res',np.abs(R-A@s).mean())
