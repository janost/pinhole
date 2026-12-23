"""Mesh helpers for hands.py: reading the source mesh, subdividing it, and a small software renderer for previews."""
import numpy as np, numba as nb
from PIL import Image
D = ''   # folder with base.obj, set by hands.py
def load():
    V=[];G={};g=None
    for l in open(D+'base.obj'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '): g=l.split()[1]; G.setdefault(g,[])
        elif l.startswith('f '): G[g].append([int(t.split('/')[0])-1 for t in l.split()[1:]])
    return np.array(V),G
def compact(V,F):
    F=np.array([list(f)+([f[2]] if len(f)==3 else []) for f in F]);u,i=np.unique(F,return_inverse=True)
    return V[u],i.reshape(F.shape),u
def catmull(V,F,attrs=None):
    # quads only; boundary handled
    n=len(V);fp=V[F].mean(1)
    E=np.concatenate([np.stack([F[:,k],F[:,(k+1)%4]],1) for k in range(4)]);fi=np.tile(np.arange(len(F)),4)
    Es=np.sort(E,1);u,inv,cnt=np.unique(Es,axis=0,return_inverse=True,return_counts=True);inv=inv.ravel()
    ef=np.zeros((len(u),3));np.add.at(ef,inv,fp[fi]);mid=V[u].mean(1)
    b=cnt==1;ep=np.where(b[:,None],mid,(V[u].sum(1)+ef)/4)
    val=np.zeros(n);np.add.at(val,u[:,0],1);np.add.at(val,u[:,1],1)
    R=np.zeros((n,3));np.add.at(R,u[:,0],mid);np.add.at(R,u[:,1],mid);R/=val[:,None]
    Q=np.zeros((n,3));qc=np.zeros(n)
    for k in range(4): np.add.at(Q,F[:,k],fp);np.add.at(qc,F[:,k],1)
    Q/=qc[:,None];m=val[:,None];nv=(Q+2*R+(m-3)*V)/m
    bv=np.zeros(n,bool);bv[u[b].ravel()]=1;S=np.zeros((n,3))
    np.add.at(S,u[b][:,0],V[u[b][:,1]]);np.add.at(S,u[b][:,1],V[u[b][:,0]]);nv[bv]=(6*V[bv]+S[bv])/8
    NV=np.concatenate([nv,ep,fp]);fe=inv.reshape(4,-1).T+n;fc=np.arange(len(F))+n+len(u)
    NF=np.concatenate([np.stack([F[:,k],fe[:,k],fc,fe[:,(k-1)%4]],1) for k in range(4)])
    return NV,NF
def tri(F): return np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]) if F.shape[1]==4 else F
def normals(V,T):
    n=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]);N=np.zeros_like(V)
    for k in range(3): np.add.at(N,T[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-20)
@nb.njit(fastmath=True)
def raster(P,A,T,W,H):
    zb=np.full((H,W),1e9);out=np.zeros((H,W,A.shape[1]));
    for t in range(len(T)):
        a,b,c=P[T[t,0]],P[T[t,1]],P[T[t,2]]
        d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(d)<1e-12: continue
        x0=max(0,int(min(a[0],b[0],c[0])));x1=min(W-1,int(max(a[0],b[0],c[0]))+1);y0=max(0,int(min(a[1],b[1],c[1])));y1=min(H-1,int(max(a[1],b[1],c[1]))+1)
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                u=((b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x))/d;v=((c[0]-x)*(a[1]-y)-(c[1]-y)*(a[0]-x))/d;w=1-u-v
                if u<-1e-9 or v<-1e-9 or w<-1e-9: continue
                z=u*a[2]+v*b[2]+w*c[2]
                if z<zb[y,x]:
                    zb[y,x]=z
                    for k in range(A.shape[1]): out[y,x,k]=u*A[T[t,0],k]+v*A[T[t,1],k]+w*A[T[t,2],k]
    return zb,out
def view(V,T,N,R,ctr,scale,W=700,H=900,col=None,ss=2):
    # R rows = camera right, up, back
    W*=ss;H*=ss;scale=scale*ss
    Q=(V-ctr)@R.T;P=np.stack([W/2+Q[:,0]*scale,H/2-Q[:,1]*scale,-Q[:,2]],1);n=N@R.T
    A=n if col is None else np.concatenate([n,col],1)
    zb,o=raster(P,A,T.astype(np.int64),W,H);n=o[...,:3]/np.maximum(np.linalg.norm(o[...,:3],axis=2,keepdims=True),1e-9)
    L=np.array([-.6,.65,.45]);L/=np.linalg.norm(L);L2=np.array([.8,-.1,.2]);d=np.clip(n@L,0,1)*.9+np.clip(n@L2,0,1)*.12+.06
    Hh=L+np.array([0,0,1]);Hh/=np.linalg.norm(Hh);s=np.clip(n@Hh,0,1)**60*.25
    c=np.ones((H,W,3))*np.array([.93,.9,.86]) if col is None else o[...,3:6]
    im=np.where(zb[...,None]<1e8,c*d[...,None]+s[...,None],np.array([.10,.11,.13]))
    im=np.clip(im,0,1)**(1/2.2);im=im.reshape(H//ss,ss,W//ss,ss,3).mean((1,3))
    return (im*255).astype(np.uint8)
