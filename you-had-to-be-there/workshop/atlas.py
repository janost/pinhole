# Packs the figures into one sheet: ink at 4096, paint and outline at 2048. Writes the tables the page needs.
import numpy as np, runpy, json, os
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
from PIL import Image
from scipy import ndimage as nd
F=list(runpy.run_path(HERE+'figures.py')['F']); N=4096
Z={n:np.load(f'fig/{n}.npz') for n in F}
box={}
for n in F:
    M=Z[n]['M']; ys,xs=np.where(M); box[n]=(xs.min()-6,ys.min()-6,xs.max()+7,ys.max()+7)
reg=runpy.run_path(HERE+'reg.py')
def pxdeg(n):
    b=box[n]; c=str(Z[n]['c']); q=np.array([(b[0]+b[2])/2,(b[1]+b[3])/2]); r=np.hypot(*(q+[int(Z[n]['x0']),int(Z[n]['y0'])]-np.array(reg['C'][c])))/(1915 if c=='north' else 2053); return (1915 if c=='north' else 2053)/2*np.pi/180*(1+r*r)
PD={n:pxdeg(n) for n in F}
def sc(n,k): return min(1,k/PD[n])
def pack(k):
    r=sorted(((int(np.ceil((b[3]-b[1])*sc(n,k)/2))*2+8,int(np.ceil((b[2]-b[0])*sc(n,k)/2))*2+8,n) for n,b in box.items()),reverse=True)
    # skyline packing, tallest first
    sky=[(0,0,N)]; pos={}
    for h,w,n in r:
        best=None
        for i in range(len(sky)):
            x=sky[i][0]; y=0; ww=w; j=i
            if x+w>N: continue
            while ww>0 and j<len(sky): y=max(y,sky[j][1]); ww-=sky[j][2]; j+=1
            if y+h<=N and (best is None or (y+h,x)<best[:2]): best=(y+h,x,y)
        if best is None: return None
        _,x,y=best; pos[n]=(x,y); new=[]
        for a,b,c in sky:
            if a+c<=x or a>=x+w: new.append((a,b,c)); continue
            if a<x: new.append((a,b,x-a))
            if a+c>x+w: new.append((x+w,b,a+c-x-w))
        new.append((x,y+h,w)); new.sort(); sky=[]
        for q in new:
            if sky and sky[-1][1]==q[1] and sky[-1][0]+sky[-1][2]==q[0]: sky[-1]=(sky[-1][0],q[1],sky[-1][2]+q[2])
            else: sky.append(q)
    return pos
k=26.
while (p:=pack(k)) is None: k-=.2
print('px per degree',k)
ink=np.zeros((N,N),np.uint8); cls=np.zeros((N//2,N//2),np.uint8); cov=np.zeros((N//2,N//2),np.uint8); T={}
for n in F:
    x0,y0,x1,y1=box[n]; z=Z[n]; H,W=z['M'].shape
    def crop(a,fill=0):
        o=np.full((y1-y0,x1-x0),fill,a.dtype); sx,sy=max(0,x0),max(0,y0); c=a[sy:y1,sx:x1]; o[sy-y0:sy-y0+c.shape[0],sx-x0:sx-x0+c.shape[1]]=c; return o
    M=crop(z['M'].astype(np.uint8)*255); L=np.kron(z['L'],np.ones((2,2),np.uint8)); l=np.zeros((H,W),np.uint8); l[:min(H,L.shape[0]),:min(W,L.shape[1])]=L[:H,:W]; l=crop(l)
    i=crop(z['ink']); i=np.where(nd.binary_dilation(M>0,iterations=2),i,0).astype(np.uint8)
    # paint runs on past the outline so that it never shows a gap there
    d,(iy,ix)=nd.distance_transform_edt(l==0,return_indices=True); l=l[iy,ix]
    s=sc(n,k); w,h=int(np.ceil((x1-x0)*s/2))*2,int(np.ceil((y1-y0)*s/2))*2; X,Y=p[n][0]+4,p[n][1]+4
    a=Image.fromarray(i).resize((w,h),Image.LANCZOS); ink[Y:Y+h,X:X+w]=np.asarray(a)
    cov[Y//2:Y//2+h//2,X//2:X//2+w//2]=np.asarray(Image.fromarray(M).resize((w//2,h//2),Image.BOX)); cls[Y//2-2:Y//2+h//2+2,X//2-2:X//2+w//2+2]=np.pad(np.asarray(Image.fromarray(l).resize((w//2,h//2),Image.NEAREST)),2,mode='edge')
    T[n]=dict(c=str(z['c']),x=int(z['x0'])+int(x0),y=int(z['y0'])+int(y0),w=int(x1-x0),h=int(y1-y0),X=X,Y=Y,W=w,H=h)
Image.fromarray(ink).save('ink.webp',quality=82,method=6); Image.fromarray(np.stack([cls*24,cov,np.zeros_like(cov)],2)).save('paint.webp',lossless=True,method=6)
json.dump(T,open('tiles.json','w'))
print(os.path.getsize('ink.webp'),os.path.getsize('paint.webp'))
