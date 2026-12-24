# Welding and Loop subdivision. Skin weights are smoothed along with the positions, texture coordinates stay with the triangle corners.
import numpy as np, scipy.sparse as sp
def weld(P,F,W,UV,eps=1e-5):
    k=np.round(P/eps).astype(np.int64); _,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); F=inv.ravel()[F]
    ok=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2]); return P[i],F[ok],W[i],UV[ok]
def loop(P,F,W,UV):
    n=len(P); E=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1); O=np.concatenate([F[:,2],F[:,0],F[:,1]])
    U,inv,cnt=np.unique(E,axis=0,return_inverse=True,return_counts=True); inv=inv.ravel(); m=len(U); X=np.c_[P,W]
    s=np.zeros((m,X.shape[1])); np.add.at(s,inv,X[O]); inner=cnt==2; ed=.5*(X[U[:,0]]+X[U[:,1]]); ed[inner]=.375*(X[U[inner,0]]+X[U[inner,1]])+.125*s[inner]
    adj=lambda e:sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr()
    A=adj(U); val=np.asarray(A.sum(1)).ravel(); b=np.where(val==3,3/16,3/(8*np.maximum(val,1))); new=X*(1-val*b)[:,None]+(A@X)*b[:,None]
    B=U[~inner]; bv=np.unique(B)
    if len(bv): Ab=adj(B); new[bv]=.75*X[bv]+(Ab@X)[bv]/np.maximum(np.asarray(Ab.sum(1)).ravel()[bv],1)[:,None]*.25
    f=len(F); a,b_,c=inv[:f]+n,inv[f:2*f]+n,inv[2*f:]+n; ua,ub,uc=(UV[:,0]+UV[:,1])/2,(UV[:,1]+UV[:,2])/2,(UV[:,2]+UV[:,0])/2
    G=np.concatenate([np.c_[F[:,0],a,c],np.c_[F[:,1],b_,a],np.c_[F[:,2],c,b_],np.c_[a,b_,c]])
    T=np.concatenate([np.stack(q,1) for q in [(UV[:,0],ua,uc),(UV[:,1],ub,ua),(UV[:,2],uc,ub),(ua,ub,uc)]]); X=np.r_[new,ed]; return X[:,:3],G,X[:,3:],T
def normals(P,F):
    n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); v=np.zeros_like(P)
    for q in range(3): np.add.at(v,F[:,q],n)
    return v/(np.linalg.norm(v,axis=1,keepdims=True)+1e-12)
