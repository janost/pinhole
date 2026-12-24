# Takes out the twelve straight lines and the graduated circle, and joins the drawing up again where the circle cut it.
import numpy as np, json
from PIL import Image
from scipy import ndimage as nd
def dpline(S):
    n,m=S.shape; acc=S.copy(); back=np.zeros((n,m),np.int8)
    for i in range(1,n):
        p=acc[i-1]; c=np.stack([np.r_[-1e9,p[:-1]]-.25,p,np.r_[p[1:],-1e9]-.25]); k=c.argmax(0); back[i]=k-1; acc[i]=S[i]+c[k,np.arange(m)]
    j=int(acc[-1].argmax()); path=np.zeros(n,int)
    for i in range(n-1,-1,-1): path[i]=j; j+=int(back[i][j])
    return path
for f in ('north','south'):
    ink=np.load(f'{f}_ink.npy').astype(np.float32)/255; J=json.load(open(f'{f}_ring.json')); c=J['c']; gap=J['gap']; ring=np.load(f'{f}_ring.npy')
    H,W=ink.shape; out=ink.copy()
    base=(315-6.77-0) if f=='north' else (216+6.77)
    # radial lines: theta = off -+ (30k + 6.77)
    kill=np.zeros_like(ink)
    for k in range(12):
        th=np.radians((315-(30*k+6.77)) if f=='north' else (216+30*k+6.77)); R=np.interp(th%(2*np.pi),ring[:,0],ring[:,1],period=2*np.pi)
        r=np.arange(12,R-2,1.); o=np.arange(-26,27,1.); ux,uy=np.cos(th),np.sin(th)
        X=c[0]+r[:,None]*ux-o*uy; Y=c[1]+r[:,None]*uy+o*ux
        P=nd.map_coordinates(ink,[Y,X],order=1); S=nd.gaussian_filter1d(nd.gaussian_filter1d(P,1.5,axis=1),6,axis=0)
        p=nd.gaussian_filter1d(dpline(S).astype(float),8); q=np.arange(len(r)); print(f,k,'score',P[q,p.round().astype(int)].mean().round(2),'offset',p.min()-26,p.max()-26)
        near=lambda d:nd.map_coordinates(P,[q,p+d],order=1,mode='nearest')
        side=lambda s:np.maximum(np.maximum(near(s*7),near(s*8)),near(s*9))
        a,b=side(1),side(-1); a=nd.maximum_filter1d(a,5); b=nd.maximum_filter1d(b,5); cross=np.minimum(a,b)>.5
        keep=nd.maximum_filter1d(cross.astype(float),3)
        # paint the line out, one pixel at a time
        for d in np.arange(-6,6.01,.5):
            xx=c[0]+r*ux-(p+d-26)*uy; yy=c[1]+r*uy+(p+d-26)*ux
            i=keep<.5; kill[yy[i].round().astype(int),xx[i].round().astype(int)]=1
    out=np.where(nd.maximum_filter(kill,3)>0,0,out)
    if f=='north':
        # the graduated circle: cut it out and join up the lines on either side of it
        N=int(2*np.pi*1930); th=np.arange(N)/N*2*np.pi; R=np.interp(th,ring[:,0],ring[:,1],period=2*np.pi); r0=R-7; r1=R+gap+8
        def prof(rr): return np.mean([nd.map_coordinates(ink,[c[1]+(rr+e)*np.sin(th),c[0]+(rr+e)*np.cos(th)],order=1) for e in (-1,0,1)],0)
        def strokes(p):
            on=np.r_[0,(p>.45).astype(int),0]; a=np.where(np.diff(on)==1)[0]; b=np.where(np.diff(on)==-1)[0]; return [((x+y)/2,min(y-x,5.5)) for x,y in zip(a,b) if y-x<17]
        A,B=strokes(prof(r0-1)),strokes(prof(r1+1)); print('strokes',len(A),len(B))
        n,m=len(A),len(B); INF=1e9; D=np.full((n+1,m+1),INF); K=np.zeros((n+1,m+1),np.int8); D[0]=np.arange(m+1)*13; D[:,0]=np.arange(n+1)*13; SK=13
        K[0]=2; K[:,0]=1
        for i in range(1,n+1):
            jj=np.arange(1,m+1); d=np.array([abs(A[i-1][0]-b[0])+.5*abs(A[i-1][1]-b[1]) for b in B]); d[d>34]=INF
            for j in range(max(1,int(m*i/n)-160),min(m,int(m*i/n)+160)+1):
                o=(D[i-1,j-1]+d[j-1],D[i-1,j]+SK,D[i,j-1]+SK); k=int(np.argmin(o)); D[i,j]=o[k]; K[i,j]=k
        i,j=n,m; pairs=[]; ua=[]; ub=[]
        while i>0 or j>0:
            k=K[i,j]
            if i>0 and j>0 and k==0: pairs.append((i-1,j-1)); i-=1; j-=1
            elif i>0 and (k==1 or j==0): ua.append(i-1); i-=1
            else: ub.append(j-1); j-=1
        print('pairs',len(pairs),len(ua),len(ub))
        yy,xx=np.mgrid[0:H,0:W]; dx,dy=xx-c[0],yy-c[1]; rr=np.hypot(dx,dy); aa=np.mod(np.arctan2(dy,dx),2*np.pi); Rr=np.interp(aa,ring[:,0],ring[:,1],period=2*np.pi)
        band=(rr>Rr-7)&(rr<Rr+gap+8)&(rr<2000)
        bt=np.zeros_like(ink); ys,xs=np.where(band); u=(aa[ys,xs]/(2*np.pi)*N); v=(rr[ys,xs]-(Rr[ys,xs]-7))/(gap+15)
        val=np.zeros(len(u)); order=np.argsort(u); us=u[order]
        def draw(p0,w0,p1,w1,v0,v1):
            lo,hi=min(p0,p1)-12,max(p0,p1)+12; s=order[np.searchsorted(us,lo):np.searchsorted(us,hi)]; vv=v[s]; pos=p0+(p1-p0)*vv; w=(w0+(w1-w0)*vv)/2; w=np.minimum(w,7)
            d=np.abs(u[s]-pos)-w; q=np.clip(.5-d/1.4,0,1)*((vv>=v0)&(vv<=v1)); val[s]=np.maximum(val[s],q)
        for a,b in pairs: draw(*A[a],*B[b],0,1)
        for a in ua:
            if A[a][1]<16: draw(A[a][0],A[a][1],A[a][0],0,0,.45)
        for b in ub:
            if B[b][1]<16: draw(B[b][0],0,B[b][0],B[b][1],.55,1)
        out[ys,xs]=val
    np.save(f'{f}_clean.npy',(out*255).astype(np.uint8)); Image.fromarray(255-(out*255).astype(np.uint8)).save(f'{f}_clean.png')
