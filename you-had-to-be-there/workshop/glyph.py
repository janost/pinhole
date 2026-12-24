# Finds the printed marks for the stars: small circles, and asterisks for the bright ones.
import numpy as np, json
from scipy import ndimage as nd
for f in ('north','south'):
    ink=np.load(f'{f}_ink.npy').astype(np.float32)/255
    c=json.load(open(f'{f}_ring.json'))['c']; ring=np.load(f'{f}_ring.npy')
    white=ink<.45
    lab,n=nd.label(white); area=np.bincount(lab.ravel()); idx=np.where((area>=28)&(area<=300))[0]; idx=idx[idx>0]
    sl=nd.find_objects(lab); out=[]
    for i in idx:
        s=sl[i-1]; h=s[0].stop-s[0].start; w=s[1].stop-s[1].start
        if max(h,w)>1.75*min(h,w)+2 or area[i]<.58*h*w: continue
        cy,cx=(s[0].start+s[0].stop-1)/2,(s[1].start+s[1].stop-1)/2
        # ring of ink around: average ink at radius rr
        rr=(h+w)/4+3; t=np.linspace(0,2*np.pi,24,endpoint=False)
        ring_i=nd.map_coordinates(ink,[cy+rr*np.sin(t),cx+rr*np.cos(t)],order=1); out2=nd.map_coordinates(ink,[cy+(rr+6)*np.sin(t),cx+(rr+6)*np.cos(t)],order=1)
        out.append((cx,cy,(h+w)/2,ring_i.min(),out2.mean()))
    out=np.array(out); good=out[(out[:,4]<.45)]
    d=nd.distance_transform_edt(ink>.5); mx=(d==nd.maximum_filter(d,31))&(d>5.2); ys,xs=np.where(mx); ast=[]
    t=np.linspace(0,2*np.pi,64,endpoint=False)
    for x,y in zip(xs,ys):
        a=nd.map_coordinates(ink,[y+15*np.sin(t),x+15*np.cos(t)],order=1); b=nd.map_coordinates(ink,[y+30*np.sin(t),x+30*np.cos(t)],order=1)
        tr=((a>.5)&(np.roll(a,1)<=.5)).sum(); ast.append((x,y,d[y,x],tr,b.mean()))
    ast=np.array(ast); ast=ast[(ast[:,3]>=6)&(ast[:,4]<.4)]
    print(f,len(out),len(good),'ast',len(ast)); np.savez(f'{f}_glyph.npz',o=good,a=ast)
