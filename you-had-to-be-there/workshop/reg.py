# Lays the measured sky over the printed one: projection, then a smooth correction from the printed star marks.
import numpy as np, json, csv, gzip
from scipy.spatial import cKDTree
R=''
e=np.radians(23.4393)
OFF={'north':(315.0,-1),'south':(216.0,1)}
ring={f:np.load(R+f'{f}_ring.npy') for f in OFF}; C={f:json.load(open(R+f'{f}_ring.json'))['c'] for f in OFF}
def ecl(ra,de):
    X=np.c_[np.cos(de)*np.cos(ra),np.cos(de)*np.sin(ra),np.sin(de)]
    return np.c_[X[:,0],X[:,1]*np.cos(e)+X[:,2]*np.sin(e),-X[:,1]*np.sin(e)+X[:,2]*np.cos(e)]
def project(f,E):
    lon=np.arctan2(E[:,1],E[:,0]); lat=np.arcsin(np.clip(E[:,2],-1,1)); o,s=OFF[f]; L=lat if f=='north' else -lat
    th=np.mod(np.radians(o)+s*lon,2*np.pi); r=np.interp(th,ring[f][:,0],ring[f][:,1],period=2*np.pi)*np.tan((np.pi/2-L)/2)
    return np.c_[C[f][0]+r*np.cos(th),C[f][1]+r*np.sin(th)]
def unproject(f,p):
    d=p-np.array(C[f]); th=np.mod(np.arctan2(d[:,1],d[:,0]),2*np.pi); r=np.hypot(d[:,0],d[:,1])/np.interp(th,ring[f][:,0],ring[f][:,1],period=2*np.pi); L=np.pi/2-2*np.arctan(r); o,s=OFF[f]
    lon=s*(th-np.radians(o)); lat=L if f=='north' else -L; return np.c_[np.cos(lat)*np.cos(lon),np.cos(lat)*np.sin(lon),np.sin(lat)]
def load():
    rows=[r for r in csv.DictReader(gzip.open(R+'athyg.csv.gz','rt')) if r['proper']!='Sol' and r['mag'] and r['dist']]
    return rows
if __name__=='__main__':
    rows=[r for r in load() if float(r['mag'])<5.0]; E=ecl(np.radians([float(r['ra'])*15 for r in rows]),np.radians([float(r['dec']) for r in rows])); mag=np.array([float(r['mag']) for r in rows])
    out={}
    for f in OFF:
        g=np.load(R+f'{f}_glyph.npz'); pts=np.r_[g['o'][:,:2],g['a'][:,:2]]; ast=g['a'][:,:2]; T=cKDTree(pts); Ta=cKDTree(ast)
        L=E[:,2] if f=='north' else -E[:,2]; m=L>(-.35 if f=='north' else .02); P=project(f,E[m]); mg=mag[m]; D=np.zeros_like(P)
        for it in range(12):
            rad=70-3*it if it<8 else 40; sig=700 if it<3 else 420 if it<7 else 260
            d,i=T.query(P+D); ok=d<rad; w=np.where(ok,np.exp(-(d/(rad*.5))**2),0)*np.where(mg<3.2,3,1)
            v=pts[i]-P; dist=((P[:,None]-P[None])**2).sum(2); Kn=np.exp(-dist/(2*sig*sig))*w[None]; D=(Kn@np.where(ok[:,None],v,0))/(Kn.sum(1)[:,None]+.3)
        d,i=T.query(P+D); print(f,'stars',len(P),'median miss px',np.median(d[mg<4]).round(1),'mean shift',np.hypot(*D.T).mean().round(1), 'within 25px',(d[mg<4]<25).mean().round(2))
        out[f]=(P,D,w)
        np.savez(R+f'{f}_field.npz',P=P,D=D,w=w)
def field(f,q):
    z=np.load(R+f'{f}_field.npz'); P,D=z['P'],z['D']; k=np.exp(-((q[:,None]-(P+D)[None])**2).sum(2)/(2*160**2)); return (k@D)/(k.sum(1)[:,None]+1e-3)
