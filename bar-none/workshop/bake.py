#!/usr/bin/env python3
# bake.py <folder with mesh/ anim/ tex/> <output folder> [name ...]
# Turns a 0 A.D. mesh, one walk cycle and a painted skin into one small file the page can pose on the graphics card.
import sys,json,struct,numpy as np; from pathlib import Path; from PIL import Image
sys.path.insert(0,str(Path(__file__).parent)); from dae import Doc,N,load,skin; from geo import *
#          mesh, animation, skin, subdivisions, frames
CAST=dict(
 tiger=('tiger','feline_walk','animal_tiger.png',2,24), elephant=('elephant_african_bush','elephant_african_bush_walk','animal-elephant-base.dds',1,20),
 horse=('horse','horse_gallop','horse_white.png',1,20), hawk=('hawk','hawk_flight','animal_hawk.png',2,24), croc=('Croc','Croc_walk','animal_crocodile.png',1,24),
 giraffe=('giraffe_adult','giraffe_adult_walk','animal_giraffe.png',2,20), whale=('whale_fin','whale_fin_idle_a','animal_whale_fin.png',1,24), bear=('bear','bear_walk','animal_bear_white.png',1,20),
 deer=('deer_mesh','deer_walk_01','animal_deer_01.png',2,24), shark=('shark','shark_walk','animal_shark.dds',2,20),
 calf=('elephant_african_baby','elephant_infant_walk','animal-elephant-base-baby.dds',1,20), rabbit=('rabbit_01','rabbit_walk','animal_rabbit_01.png',2,24), sheep=('sheep','sheep_walk','animal_sheep_no_player_color_a.dds',2,16), man=('m_dress','walk_relax_m','support_citizen_male_01.png',2,24))
HEAD=dict(man=('dude_head','hele_b.dds','prop-head')) # people come without a head, it is a separate mesh carried by a point of the skeleton
def swim(P,nf,tail=.075,head=.012,links=12):
    # the whale only came with six coarse poses. This gives her a chain of links along the body and sends a slow wave down it.
    y=P[:,1]; s=(y-y.min())/np.ptp(y); L=np.ptp(y); c=np.linspace(0,1,links); W=np.clip(1-np.abs(s[:,None]-c)*(links-1),0,None); W/=W.sum(1,keepdims=True); fr=np.zeros((nf,links,4,4)); amp=lambda q:L*(head+(tail-head)*max(q,0)**1.8)
    for f in range(nf):
        z=lambda q:amp(q)*np.sin(2*np.pi*(f/nf-q*.55))
        for j,q in enumerate(c):
            a=np.arctan2(z(q+.01)-z(q-.01),.02*L); m=np.eye(4); m[1:3,1:3]=[[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]]; o=np.array([0,y.min()+q*L,0]); m[:3,3]=o-m[:3,:3]@o+[0,0,z(q)]; fr[f,j]=m
    return W,fr
def bake(src,out,name):
    m,a,t,sub,nf=CAST[name]; head=HEAD.get(name); M,fr,info=load(f'{src}/mesh/{m}.dae',f'{src}/anim/{a}.dae',nf,head and head[2]); P,F,W,UV=weld(M['P'],M['F'],M['W'],M['UV']); im=Image.open(f'{src}/tex/{t}').convert('RGBA')
    for _ in range(sub): P,F,W,UV=loop(P,F,W,UV)
    if name=='whale': W,fr=swim(P,nf)
    if head:
        D=Doc(f'{src}/mesh/{head[0]}.dae'); p,f,uv=D.triangles(next(D.r.iter(N+'geometry'))); p,f,w,uv=weld(p,f,np.ones((len(p),1)),uv)
        for _ in range(2): p,f,w,uv=loop(p,f,w,uv)
        F=np.r_[F,f+len(P)]; P=np.r_[P,p]; W=np.block([[W,np.zeros((len(W),1))],[np.zeros((len(p),W.shape[1])),w]]); UV=np.r_[UV*[.5,1],uv*[.5,1]+[.5,0]]; fr=np.concatenate([fr,info['path'][:,None]],1)
        flat=lambda q,g: Image.alpha_composite(Image.new('RGBA',(512,512),(g,g,g,255)),q.convert('RGBA').resize((512,512))) # clothes are see-through where a team's colour goes, heads where the hair goes
        both=Image.new('RGBA',(1024,512)); both.paste(flat(im,95),(0,0)); both.paste(flat(Image.open(f'{src}/tex/{head[1]}'),18),(512,0)); im=both
    A=np.concatenate([skin(P,W,f) for f in fr]); lo,hi=A.min(0),A.max(0); c=(lo+hi)/2; k=1/max(hi-lo)
    S=np.diag([k,k,k,1.]); S[:3,3]=-c*k; NV=normals(P,F); fr=np.einsum('ab,fjbc->fjac',S,fr)
    top=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,top,1); w/=w.sum(1,keepdims=True)+1e-12
    # one vertex for each pair of point and texture coordinate
    key=np.c_[F.reshape(-1,1),np.round(UV.reshape(-1,2)*8192)].astype(np.int64); u,i,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); vi=u[:,0]; uv=UV.reshape(-1,2)[i]
    s=np.abs(P).max(); V=np.zeros(len(vi),dtype=[('p','<i2',4),('t','<f4',2),('n','i1',4),('j','u1',4),('w','u1',4)])
    V['p'][:,:3]=np.round(P[vi]/s*32767); V['t']=uv; V['n'][:,:3]=np.round(NV[vi]*127); V['j']=top[vi]; V['w']=np.round(w[vi]*255)
    used=np.unique(V['j'][V['w']>0]); re=np.zeros(256,int); re[used]=np.arange(len(used)); V['j']=np.where(V['w']>0,re[V['j']],0); B=fr[:,used,:3,:].astype('<f4')
    im.thumbnail((1024 if head else 512,512)); a=np.asarray(im).astype(float); L=a[...,:3]@[.3,.59,.11]
    o=np.asarray(Image.fromarray(np.dstack([L,L,L,a[...,3]]).round().astype('uint8'),'RGBA')); Image.fromarray(o,'RGBA').save(f'{out}/{name}.webp',quality=82,alpha_quality=60,exact=True)
    idx=inv.astype('<u2' if len(vi)<65536 else '<u4'); head=dict(v=len(vi),i=len(idx),wide=int(idx.itemsize==4),joints=len(used),frames=nf,scale=float(s),lo=[float(x) for x in (lo-c)*k],hi=[float(x) for x in (hi-c)*k])
    h=json.dumps(head).encode(); h+=b' '*(-(len(h)+4)%4); body=struct.pack('<I',len(h))+h+V.tobytes()+B.tobytes()+idx.tobytes(); Path(f'{out}/{name}.bin').write_bytes(body)
    print(f'{name:9} {len(vi):6} points {len(idx)//3:6} triangles {len(used):3} bones {len(body)//1024:4} KB  size {np.round((hi-lo)*k,2)}  seconds {info["t"][1]-info["t"][0]:.2f} missing {info["missing"]}  alpha {a[...,3].min():.0f}-{a[...,3].mean():.0f}')
if __name__=='__main__':
    src,out=sys.argv[1:3]
    for n in sys.argv[3:] or CAST: bake(src,out,n)
