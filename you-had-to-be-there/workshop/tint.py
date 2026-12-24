# Lets the paint run from its seeds until it meets a line.
import numpy as np, runpy, os, sys
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
seeds=runpy.run_path(HERE+'seeds.py')['seeds']; mk=runpy.run_path(HERE+'mask.py'); F=mk['F']; cut=mk['cut']
K='sabcghwk'  # classes 1..8
os.makedirs('fig',exist_ok=True)
def run(name):
    c,x0,y0,M,ink=cut(name); s=2; H,W=M.shape; h,w=H//s,W//s
    m=M[:h*s,:w*s].reshape(h,s,w,s).mean((1,3))>.3; i=ink[:h*s,:w*s].reshape(h,s,w,s).max((1,3))
    cost=1+60*np.clip(i*1.3-.2,0,1)**2; cost[~m]=1e4
    idx=np.arange(h*w).reshape(h,w); R=[];C=[];V=[]
    for dy,dx,l in ((0,1,1),(1,0,1),(1,1,1.414),(1,-1,1.414)):
        a=idx[:h-dy,max(0,-dx):w-max(0,dx)]; b=idx[dy:,max(0,dx):w+min(0,dx)]; v=(cost.ravel()[a]+cost.ravel()[b])/2*l; R.append(a.ravel());C.append(b.ravel());V.append(v.ravel())
    G=coo_matrix((np.concatenate(V),(np.concatenate(R),np.concatenate(C))),(h*w,h*w)).tocsr()
    S=seeds(name); src=[]; cl=[]
    for k,x,y in S:
        X,Y=int((x-x0)/s),int((y-y0)/s)
        if not(0<=X<w and 0<=Y<h) or not m[Y,X]: print('  seed outside',name,k,x,y); continue
        src.append(idx[Y,X]); cl.append(K.index(k)+1)
    d,p,so=dijkstra(G,directed=False,indices=src,return_predecessors=True,min_only=True)
    lut=np.zeros(h*w,np.uint8); lut[src]=cl; L=np.where(so>=0,lut[np.maximum(so,0)],0).reshape(h,w)
    L=nd.grey_dilation(L,3)*(L==0)+L
    np.savez_compressed(f'fig/{name}.npz',x0=x0,y0=y0,M=M,ink=(ink*255).astype(np.uint8),L=L.astype(np.uint8),c=c); return name
if __name__=='__main__':
    from multiprocessing import Pool
    names=[a for a in sys.argv[1:]] or list(F)
    with Pool(6) as p: p.map(run,names)
