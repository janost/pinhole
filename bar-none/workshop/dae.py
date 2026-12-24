# Collada reader: mesh with skin weights, and a skeleton posed by an animation file.
import xml.etree.ElementTree as ET, numpy as np
N='{http://www.collada.org/2005/11/COLLADASchema}'
def floats(e): return np.array(e.text.split(),dtype=float)
def rot(a):
    x,y,z,d=a; d=np.radians(d); n=np.sqrt(x*x+y*y+z*z) or 1; x,y,z=x/n,y/n,z/n; c,s=np.cos(d),np.sin(d); C=1-c
    m=np.eye(4); m[:3,:3]=[[x*x*C+c,x*y*C-z*s,x*z*C+y*s],[y*x*C+z*s,y*y*C+c,y*z*C-x*s],[z*x*C-y*s,z*y*C+x*s,z*z*C+c]]; return m
def step(tag,v):
    if tag=='matrix': return v.reshape(4,4)
    m=np.eye(4)
    if tag=='translate': m[:3,3]=v
    elif tag=='scale': m[0,0],m[1,1],m[2,2]=v
    elif tag=='rotate': m=rot(v)
    return m
class Doc:
    def __init__(s,path):
        s.r=ET.parse(path).getroot(); s.src={x.get('id'):x for x in s.r.iter(N+'source')}
    def arr(s,ref):
        e=s.src[ref.lstrip('#')]; a=e.find(N+'float_array'); st=e.find(N+'technique_common/'+N+'accessor')
        if a is not None: return floats(a).reshape(-1,int(st.get('stride') or 1))
        a=e.find(N+'Name_array'); a=a if a is not None else e.find(N+'IDREF_array'); return a.text.split()
    def triangles(s,g):
        m=g.find(N+'mesh'); inp={i.get('semantic'):i.get('source') for i in m.find(N+'vertices')}; P=s.arr(inp['POSITION']); F=[]; UV=[]
        for t in list(m.iter(N+'triangles'))+list(m.iter(N+'polylist')):
            st=max(int(i.get('offset')) for i in t.findall(N+'input'))+1; at={i.get('semantic'):i for i in reversed(t.findall(N+'input'))}
            raw=np.array(t.find(N+'p').text.split(),dtype=int).reshape(-1,st); p=raw[:,int(at['VERTEX'].get('offset'))]; ti=at.get('TEXCOORD')
            uv=s.arr(ti.get('source'))[raw[:,int(ti.get('offset'))]][:,:2] if ti is not None else np.zeros((len(p),2))
            vc=t.find(N+'vcount'); vc=[3]*(len(p)//3) if vc is None else [int(x) for x in vc.text.split()]; k=0
            for n in vc:
                for j in range(1,n-1): F.append((p[k],p[k+j],p[k+j+1])); UV.append((uv[k],uv[k+j],uv[k+j+1]))
                k+=n
        return P,np.array(F),np.array(UV)
    def mesh(s):
        best=None
        for c in s.r.iter(N+'controller'):
            sk=c.find(N+'skin'); P,F,UV=s.triangles(next(g for g in s.r.iter(N+'geometry') if g.get('id')==sk.get('source')[1:]))
            bs=sk.find(N+'bind_shape_matrix'); bs=floats(bs).reshape(4,4) if bs is not None else np.eye(4)
            js={i.get('semantic'):i.get('source') for i in sk.find(N+'joints')}; J=s.arr(js['JOINT']); IB=s.arr(js['INV_BIND_MATRIX']).reshape(-1,4,4)
            vw=sk.find(N+'vertex_weights'); off={i.get('semantic'):(int(i.get('offset')),i.get('source')) for i in vw.findall(N+'input')}; wv=s.arr(off['WEIGHT'][1]).ravel()
            vc=[int(x) for x in vw.find(N+'vcount').text.split()]; v=np.array(vw.find(N+'v').text.split(),dtype=int).reshape(-1,2); W=np.zeros((len(P),len(J))); k=0
            for i,n in enumerate(vc):
                for a in v[k:k+n]: W[i,a[off['JOINT'][0]]]+=wv[a[off['WEIGHT'][0]]]
                k+=n
            W/=np.maximum(W.sum(1,keepdims=True),1e-9)
            P=(np.c_[P,np.ones(len(P))]@bs.T)[:,:3]
            if best is None or len(P)>len(best['P']): best=dict(P=P,F=F,UV=UV,J=J,IB=IB,W=W)
        return best
    def skeleton(s):
        # list of (sid keys, parent index, [(tag, sid, value)])
        out=[]
        def go(n,par):
            i=len(out); out.append((n.get('id'),n.get('sid'),n.get('name'),par,[(x.tag.replace(N,''),x.get('sid'),floats(x)) for x in n if x.tag.replace(N,'') in('matrix','translate','rotate','scale')]))
            for k in n.findall(N+'node'): go(k,i)
        for v in s.r.iter(N+'visual_scene'):
            for n in v.findall(N+'node'): go(n,-1)
        return out
    def anim(s):
        ch=[]; samp={x.get('id'):x for x in s.r.iter(N+'sampler')}
        for c in s.r.iter(N+'channel'):
            i={x.get('semantic'):x.get('source') for x in samp[c.get('source')[1:]]}; t=s.arr(i['INPUT']).ravel(); v=s.arr(i['OUTPUT']); ch.append((*c.get('target').split('/',1),t,v.reshape(len(t),-1)))
        return ch
    def pose(s,sk,ch,t):
        over={}
        for node,path,ts,v in ch:
            if not path: continue
            k=np.interp(t,ts,np.arange(len(ts))); a=int(k); b=min(a+1,len(ts)-1); over[(node,path)]=v[a]*(1-(k-a))+v[b]*(k-a)
        G=[]
        for (id_,sid,name,par,xs) in sk:
            m=np.eye(4)
            for tag,xsid,val in xs:
                val=val.copy(); full=over.get((id_,xsid))
                if full is not None: val=full if len(full)==len(val) else val
                if tag=='rotate' and (id_,f'{xsid}.ANGLE') in over: val[3]=over[(id_,f'{xsid}.ANGLE')][0]
                if tag in('translate','scale'):
                    for q,ax in enumerate('XYZ'):
                        if (id_,f'{xsid}.{ax}') in over: val[q]=over[(id_,f'{xsid}.{ax}')][0]
                m=m@step(tag,val)
            G.append(m if par<0 else G[par]@m)
        return G
# the mesh, the bone matrices of n moments of the loop, and the path of one more point of the skeleton if asked for
def load(meshf,animf,n=16,point=None):
    M=Doc(meshf).mesh(); A=Doc(animf); sk=A.skeleton(); ch=A.anim(); ts=np.concatenate([c[2] for c in ch]); t0,t1=ts.min(),ts.max()
    names={}
    for i,(id_,sid,name,_,_) in enumerate(sk):
        for k in(id_,name,sid):
            if k: names.setdefault(k,i); names.setdefault(k.replace('.','_'),i)
    def find(j):
        for k in(j,j.replace('.','_')):
            if k in names: return names[k]
        c=[i for k,i in names.items() if k.endswith(j) or j.endswith(k)]
        return c[0] if c else None
    idx=[find(j) for j in M['J']]; miss=[j for j,i in zip(M['J'],idx) if i is None]
    frames=[]; path=[]
    for f in range(n):
        G=A.pose(sk,ch,t0+(t1-t0)*f/n); frames.append([G[i]@ib if i is not None else np.eye(4) for i,ib in zip(idx,M['IB'])]); path.append(G[names[point]] if point else np.eye(4))
    return M,np.array(frames),dict(path=np.array(path),t=(t0,t1),keys=len(ch[0][2]),missing=miss)
def skin(P,W,mats): # vertices posed by one frame's bone matrices
    H=np.c_[P,np.ones(len(P))]; return np.einsum('vj,jab,vb->va',W,mats,H)[:,:3]
