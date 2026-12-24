# Writes the star table, the names and the figure meshes into the piece.
import numpy as np, json, runpy, sys, os, shutil
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
from scipy import ndimage as nd
reg=runpy.run_path(HERE+'reg.py'); rows=reg['load'](); O=sys.argv[1].rstrip('/')+'/'
LY=3.261564
rows=[r for r in rows if 1<float(r['dist'])*LY<20000]; rows.sort(key=lambda r:float(r['absmag'])); print('stars',len(rows))
ra=np.radians([float(r['ra'])*15 for r in rows]); de=np.radians([float(r['dec']) for r in rows]); E=reg['ecl'](ra,de); ly=np.array([float(r['dist'])*LY for r in rows]); mag=np.array([float(r['mag']) for r in rows]); M=mag-5*np.log10(ly/LY/10); ci=np.array([float(r['ci']) if r['ci'] else .6 for r in rows])
a=E/np.abs(E).sum(1)[:,None]; ox,oy=a[:,0].copy(),a[:,1].copy(); n=a[:,2]<0; tx=(1-np.abs(oy))*np.where(ox>=0,1,-1); ty=(1-np.abs(ox))*np.where(oy>=0,1,-1); ox[n]=tx[n]; oy[n]=ty[n]
u16=lambda v:np.clip(np.round(v*65535),0,65535).astype('<u2').tobytes(); u8=lambda v:np.clip(np.round(v),0,255).astype(np.uint8).tobytes()
hip=np.array([int(r['hip']) if r['hip'] else 0 for r in rows],dtype=np.uint32)
open(O+'stars.bin','wb').write(u16(ox*.5+.5)+u16(oy*.5+.5)+u16(np.log2(ly)/15)+hip.astype('<u4').view(np.uint8).reshape(-1,4)[:,:2].tobytes()+u8(hip>>16)+u8((M+12)*9)+u8((ci+.5)*90))
G=dict(And='Andromedae',Ant='Antliae',Aps='Apodis',Aqr='Aquarii',Aql='Aquilae',Ara='Arae',Ari='Arietis',Aur='Aurigae',Boo='Boötis',Cae='Caeli',Cam='Camelopardalis',Cnc='Cancri',CVn='Canum Venaticorum',CMa='Canis Majoris',CMi='Canis Minoris',Cap='Capricorni',Car='Carinae',Cas='Cassiopeiae',Cen='Centauri',Cep='Cephei',Cet='Ceti',Cha='Chamaeleontis',Cir='Circini',Col='Columbae',Com='Comae Berenices',CrA='Coronae Australis',CrB='Coronae Borealis',Crv='Corvi',Crt='Crateris',Cru='Crucis',Cyg='Cygni',Del='Delphini',Dor='Doradus',Dra='Draconis',Equ='Equulei',Eri='Eridani',For='Fornacis',Gem='Geminorum',Gru='Gruis',Her='Herculis',Hor='Horologii',Hya='Hydrae',Hyi='Hydri',Ind='Indi',Lac='Lacertae',Leo='Leonis',LMi='Leonis Minoris',Lep='Leporis',Lib='Librae',Lup='Lupi',Lyn='Lyncis',Lyr='Lyrae',Men='Mensae',Mic='Microscopii',Mon='Monocerotis',Mus='Muscae',Nor='Normae',Oct='Octantis',Oph='Ophiuchi',Ori='Orionis',Pav='Pavonis',Peg='Pegasi',Per='Persei',Phe='Phoenicis',Pic='Pictoris',Psc='Piscium',PsA='Piscis Austrini',Pup='Puppis',Pyx='Pyxidis',Ret='Reticuli',Sge='Sagittae',Sgr='Sagittarii',Sco='Scorpii',Scl='Sculptoris',Sct='Scuti',Ser='Serpentis',Sex='Sextantis',Tau='Tauri',Tel='Telescopii',Tri='Trianguli',TrA='Trianguli Australis',Tuc='Tucanae',UMa='Ursae Majoris',UMi='Ursae Minoris',Vel='Velorum',Vir='Virginis',Vol='Volantis',Vul='Vulpeculae')
gk=dict(zip('Alp Bet Gam Del Eps Zet Eta The Iot Kap Lam Mu Nu Xi Omi Pi Rho Sig Tau Ups Phi Chi Psi Ome'.split(),'αβγδεζηθικλμνξοπρστυφχψω')); sup=str.maketrans('123456789','¹²³⁴⁵⁶⁷⁸⁹')
names={}
for i,r in enumerate(rows):
    b=r['bayer'].split('-'); g=G.get(r['con'])
    if r['proper']: names[i]=r['proper']
    elif r['bayer'] and g and b[0] in gk: names[i]=gk[b[0]]+(b[1].translate(sup) if len(b)>1 else '')+' '+g
    elif r['flam'] and g: names[i]=r['flam']+' '+g
    elif not r['hip']: names[i]=('Gliese '+r['gl'].replace('Gl ','').replace('GJ ','').replace('NN ','').strip()) if r['gl'] else ('HD '+r['hd'] if r['hd'] else 'a star without a name')
json.dump(names,open(O+'names.json','w'),ensure_ascii=False,separators=(',',':')); print('names',len(names),os.path.getsize(O+'names.json'))
# figures
T=json.load(open('tiles.json')); figs=[]; V=[]; I=[]; nv=0
def plane(c,d):  # stereographic about c: conformal, so a figure moved elsewhere keeps its looks
    z=c; x=np.cross([0,0,1.],z); x/=np.linalg.norm(x); y=np.cross(z,x); k=1/(1+d@z); return np.c_[(d@x)*k,(d@y)*k],(x,y,z)
bright=np.where(mag<6.2)[0]
for name,t in T.items():
    f=t['c']; z=np.load(f'fig/{name}.npz'); M0=z['M']; ax,ay=t['x']-int(z['x0']),t['y']-int(z['y0']); m=np.zeros((t['h'],t['w']),bool); sx,sy=max(0,ax),max(0,ay); c=M0[sy:ay+t['h'],sx:ax+t['w']]; m[sy-ay:sy-ay+c.shape[0],sx-ax:sx-ax+c.shape[1]]=c
    ys,xs=np.where(m); cen=np.array([[xs.mean()+t['x'],ys.mean()+t['y']]])
    R0=1915 if f=='north' else 2053; r=np.hypot(*(cen[0]-reg['C'][f]))/R0; pd=R0/2*np.pi/180*(1+r*r); cell=max(12,1.45*pd)
    nx,ny=int(np.ceil(t['w']/cell)),int(np.ceil(t['h']/cell)); gx=np.linspace(0,t['w'],nx+1); gy=np.linspace(0,t['h'],ny+1)
    fat=nd.binary_dilation(m,iterations=3); used=-np.ones((ny+1,nx+1),int); quads=[]
    for j in range(ny):
        for i in range(nx):
            if fat[int(gy[j]):int(np.ceil(gy[j+1])),int(gx[i]):int(np.ceil(gx[i+1]))].any(): quads.append((i,j))
    vs=[]
    for i,j in quads:
        for a,b in ((i,j),(i+1,j),(i,j+1),(i+1,j+1)):
            if used[b,a]<0: used[b,a]=len(vs); vs.append((gx[a],gy[b]))
    vs=np.array(vs); q=vs+[t['x'],t['y']]; q=q-reg['field'](f,q); d=reg['unproject'](f,q)
    cq=cen-reg['field'](f,cen); cd=reg['unproject'](f,cq)[0]; p,(x,y,zz)=plane(cd,d)
    uv=np.c_[(t['X']+vs[:,0]*t['W']/t['w'])/4096,(t['Y']+vs[:,1]*t['H']/t['h'])/4096]
    for i,j in quads:
        a,b,c_,e=used[j,i],used[j,i+1],used[j+1,i],used[j+1,i+1]; I+= [a+nv,b+nv,c_+nv,b+nv,e+nv,c_+nv] if (i+j)%2 else [a+nv,b+nv,e+nv,a+nv,e+nv,c_+nv]
    # its own stars: the brightest inside the outline, not too close together
    P=reg['project'](f,E[bright]); P=P+reg['field'](f,P); px,py=np.round(P[:,0]-t['x']).astype(int),np.round(P[:,1]-t['y']).astype(int); near=nd.distance_transform_edt(~m); pad=0
    ok=(px>=0)&(py>=0)&(px<t['w'])&(py<t['h'])&(E[bright]@cd>0); ok[ok]=near[py[ok],px[ok]]<.9*pd; CON={'Centaurus':'Cen','Argo':'Car Vel Pup','Scorpius':'Sco','Taurus':'Tau','Piscis Austrinus':'PsA','Aquila':'Aql','Eridanus':'Eri','Lyra':'Lyr','Cygnus':'Cyg','Gemini':'Gem','Hydra':'Hya','Pegasus':'Peg','Sagittarius':'Sgr','Virgo':'Vir','Leo':'Leo','Auriga':'Aur','Orion':'Ori','Ophiuchus':'Oph'}.get(name,'').split()
    wide=np.array([rows[b]['con'] in CON and mag[b]<2.3 for b in bright]); far=(px>=0)&(py>=0)&(px<t['w'])&(py<t['h']); lost=wide&(E[bright]@cd>0)&~ok; lost[lost&far]=near[py[lost&far],px[lost&far]]<3.2*pd; lost&=far; ok|=lost
    if lost.any(): print('  reached for',[rows[b]['proper'] for b in bright[lost]])
    cand=bright[ok]; cand=cand[np.argsort(mag[cand])]
    pick=[]
    size=np.hypot(*(p.max(0)-p.min(0)))
    for s in cand:
        if len(pick)>=16 or (mag[s]>5 and len(pick)>=5): break
        if all(np.arccos(np.clip(E[s]@E[o],-1,1))>np.radians(1.7) for o in pick): pick.append(int(s))
    sp,_=plane(cd,E[pick]); 
    # a few points inside, to tell whether a place in the sky is taken
    step=max(6,int(np.sqrt(m.sum()/60))); yy,xx=np.where(m[step//2::step,step//2::step]); qq=np.c_[xx*step+step//2+t['x'],yy*step+step//2+t['y']].astype(float); body,_=plane(cd,reg['unproject'](f,qq-reg['field'](f,qq)))
    figs.append(dict(name=name,v=nv,n=len(vs),c=[round(float(v),5) for v in cd],stars=pick,at=np.round(sp,4).tolist(),body=np.round(body,3).tolist(),i=0))
    figs[-1]['i']=[sum(g['i'][1] for g in figs[:-1]),len(quads)*6]
    V.append(np.c_[uv,p]); nv+=len(vs); print(name,len(vs),len(pick),'spread',ly[pick].round().astype(int).tolist())
V=np.concatenate(V).astype('<f4'); I=np.array(I,'<u2' if nv<65536 else '<u4'); print('verts',nv,'tris',len(I)//3)
open(O+'mesh.bin','wb').write(V.tobytes()+I.tobytes()); json.dump(dict(verts=nv,indices=len(I),stars=len(rows),figures=figs),open(O+'figures.json','w'),separators=(',',':'))
for a in('ink.webp','paint.webp'): shutil.copy(a,O+a)
