"""Turns OpenStreetMap extracts and terrain tiles into rome.bin.gz: every building, tree and street, with the year it goes up and comes down.
Only today's city is on the map. The ancient and medieval ones are packed in around the roads, walls and sites I know about."""
import json, math, sys, gzip, struct, random
import numpy as np, numba as nb
from shapely.geometry import Polygon, Point, LineString, MultiPoint
from shapely.ops import polygonize, unary_union, linemerge
from shapely import prepare, contains_xy
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from geo import *
import os
TILES=os.environ.get('DEM','dem'); OUT=os.environ.get('OUT','..'); DBG=os.environ.get('DBG')
rng=np.random.default_rng(753); random.seed(753)
sites=json.load(open('sites.json'))
NEVER=2100

# ---------- river ----------
riv=[]
for e in load('river.json'):
    if e['type']=='relation':
        ls=[LineString([P(q['lat'],q['lon']) for q in m['geometry']]) for m in e['members'] if m.get('geometry') and m['role']=='outer' and len(m['geometry'])>1]
        inn=[LineString([P(q['lat'],q['lon']) for q in m['geometry']]) for m in e['members'] if m.get('geometry') and m['role']=='inner' and len(m['geometry'])>1]
        # the extract is clipped, so close open outlines with a straight edge
        g=linemerge(ls) if len(ls)>1 else ls[0]
        for l in (g.geoms if hasattr(g,'geoms') else [g]):
            if len(l.coords)>3:
                p=Polygon(l.coords).buffer(0)
                for i in inn:
                    if len(i.coords)>3: p=p.difference(Polygon(i.coords).buffer(0))
                riv.append(p)
    elif e['tags'].get('natural')=='water':
        c=[P(q['lat'],q['lon']) for q in e['geometry']]
        if len(c)>3: riv.append(Polygon(c).buffer(0))
river=unary_union(riv); print('river',river.area/1e6,river.bounds)

# ---------- rasters over the centre, 2 m a pixel ----------
R=3400; N=R  # covers -3400..3400
def topx(x,y): return (x+R)/2,(R-y)/2
def fillpoly(img,geom,v):
    d=ImageDraw.Draw(img)
    for p in (geom.geoms if hasattr(geom,'geoms') else [geom]):
        if p.is_empty or p.geom_type!='Polygon': continue
        d.polygon([topx(*c[:2]) for c in p.exterior.coords],fill=v)
        for i in p.interiors: d.polygon([topx(*c[:2]) for c in i.coords],fill=0)
im=Image.new('L',(N,N),0); fillpoly(im,river,1); RIV=np.array(im)>0
def rect(x,y,w,d,a):
    c,s=math.cos(a),math.sin(a)
    return [(x+c*u*w/2-s*v*d/2,y+s*u*w/2+c*v*d/2) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))]
def siteshape(s,m=0):
    if s.get('round'): return [(s['x']+math.cos(t)*(s['w']/2+m)*math.cos(math.radians(s['a']))-math.sin(t)*(s['d']/2+m)*math.sin(math.radians(s['a'])), s['y']+math.cos(t)*(s['w']/2+m)*math.sin(math.radians(s['a']))+math.sin(t)*(s['d']/2+m)*math.cos(math.radians(s['a']))) for t in np.linspace(0,2*math.pi,40)]
    return rect(s['x'],s['y'],s['w']+2*m,s['d']+2*m,math.radians(s['a']))
# per site: (from,to) painted as separate layers; a building may stand only outside [from,to]
siteP=[(Polygon(siteshape(s,3)),s['from'],s['to'],s['id']) for s in sites]
siteim=np.zeros((N,N),np.uint8)
im=Image.new('L',(N,N),0)
for p,*_ in siteP: fillpoly(im,p,1)
SITE=np.array(im)>0
def sitewindow(x,y,w,d,a,b,e):
    """clip [b,e] so it misses every site interval that the building overlaps"""
    if not SITE[tuple(min(N-1,max(0,int(q))) for q in topx(x,y)[::-1])] and max(w,d)<14: return b,e
    q=Polygon(rect(x,y,w,d,a))
    for p,f,t,_ in siteP:
        if p.intersects(q) and p.intersection(q).area>.08*q.area:
            if b<f: e=min(e,f-1)
            elif b<=t: b=t+int(rng.integers(5,60)) if t<2050 else 9999
    return b,e

# ---------- today's walls: the ring the Aurelian wall follows ----------
wallways=[[P(q['lat'],q['lon']) for q in e['geometry']] for e in load('walls.json') if e.get('geometry') and 'Aurelian' in e['tags'].get('name','')]
# gates and corners, clockwise from Porta del Popolo, for the stretches that are gone
ring=[(-640,1925),(-330,1890),(60,1850),(420,1960),(620,1900),(900,1770),(1277,1644),(1560,1560),(1680,1620),(1990,1500),(2110,1130),(1920,1000),(1960,780),(2157,333),(2560,-140),(2630,-333),(2760,-640),(2700,-790),(2380,-880),(2148,-966),(1880,-1150),(1640,-1330),(1760,-1640),(1800,-1880),(1660,-2170),(1518,-2320),(1100,-2230),(760,-2330),(520,-2190),(250,-1990),(-149,-2021),(-260,-2010),(-560,-2230),(-840,-2250),(-1010,-1900),(-900,-1560),(-813,-1188),(-1180,-960),(-1808,-666),(-1560,-300),(-1390,30),(-1400,500),(-1400,790),(-1050,980),(-800,1120),(-690,1500)]
WALL=Polygon(ring).buffer(0)

# ---------- ancient roads ----------
aroads=[
 [(-40,120),(-300,950),(-597,1921),(-990,3300),(-1377,4553),(-1500,7000)],
 [(330,-60),(800,50),(1200,60),(1480,140),(1830,240),(2157,333),(3600,900),(6500,2200)],
 [(1480,140),(2000,-80),(2630,-333),(4200,-900),(7800,-2100)],
 [(700,20),(880,300),(990,440),(1400,900),(1700,1200)],
 [(300,50),(600,430),(900,800),(1200,1300)],
 [(200,420),(560,740),(860,1080),(1277,1644),(2937,3158),(5200,5400)],
 [(110,-190),(280,-290),(430,-430),(560,-520)],
 [(560,-520),(640,-800),(746,-1110),(1100,-1700),(1518,-2320),(2400,-3600),(4200,-6400),(6000,-9200)],
 [(720,-590),(1174,-640),(1700,-900),(2148,-966),(3600,-2400),(6200,-5200)],
 [(-100,-700),(-170,-1000),(-180,-1500),(-149,-2021),(-420,-3000),(-600,-4200),(-1700,-7200)],
 [(-1350,720),(-900,650),(-600,690),(-300,760)],
 [(-400,-560),(-1000,-560),(-1808,-666),(-2700,-420),(-4200,-300),(-7500,-400)],
 [(-700,-700),(-813,-1188),(-1300,-2100),(-1800,-3300),(-2400,-5200)],
 [(-1418,980),(-1700,920),(-2130,860)],
 [(1200,1300),(1500,2200),(2100,3500),(2800,5200),(3200,7600)],
 [(-150,60),(-700,190),(-1100,420),(-1390,740)],
 [(-250,-420),(-500,-60),(-900,380),(-1050,900)],
 [(560,-520),(780,-290),(1174,-560),(1700,-640),(2630,-333)],
 [(700,-1050),(420,-1500),(-20,-1500),(-180,-1300)],
 [(-250,-380),(-330,-640),(-520,-900),(-700,-1250)],
]
def tangents(lines,step=40):
    o=[]
    for l in lines:
        L=LineString(l); n=max(2,int(L.length/step))
        for i in range(n):
            a=L.interpolate(i/n,normalized=True);b=L.interpolate((i+1)/n,normalized=True); o.append((a.x,a.y,math.atan2(b.y-a.y,b.x-a.x)))
    return np.array(o)
TAN=tangents(aroads)
def orient(x,y):
    d2=(TAN[:,0]-x)**2+(TAN[:,1]-y)**2+900; w=1/d2**1.5
    c=(w*np.cos(4*TAN[:,2])).sum(); s=(w*np.sin(4*TAN[:,2])).sum()
    return math.atan2(s,c)/4
im=Image.new('L',(N,N),0); d=ImageDraw.Draw(im)
for l in aroads: d.line([topx(*p) for p in l],fill=1,width=5,joint='curve')
AROAD=np.array(im)>0

# ---------- decomposing footprints into rectangles ----------
@nb.njit(cache=True)
def largest(m):
    H,W=m.shape; h=np.zeros(W+1,np.int32); best=(0,0,0,0,0)
    st=np.zeros(W+2,np.int32)
    for y in range(H):
        for x in range(W): h[x]=h[x]+1 if m[y,x] else 0
        h[W]=0; n=0
        for x in range(W+1):
            while n>0 and h[st[n-1]]>=h[x]:
                n-=1; hh=h[st[n]]; l=st[n-1]+1 if n>0 else 0; a=hh*(x-l)
                if a>best[0]: best=(a,l,y-hh+1,x-l,hh)
            st[n]=x; n+=1
    return best
def decompose(poly,maxn=7,mincover=.93):
    r=poly.minimum_rotated_rectangle
    if r.geom_type!='Polygon': return []
    c=list(r.exterior.coords); a,b=math.dist(c[0],c[1]),math.dist(c[1],c[2])
    if min(a,b)<3: return []
    ang=math.atan2(c[1][1]-c[0][1],c[1][0]-c[0][0]); 
    if poly.area/(a*b)>.86 or max(a,b)<15: return [(r.centroid.x,r.centroid.y,a,b,ang,poly.area)]
    cell=max(2.,max(a,b)/60); nx,ny=max(1,round(a/cell)),max(1,round(b/cell)); cs,sn=math.cos(ang),math.sin(ang)
    ii,jj=np.meshgrid((np.arange(nx)+.5)*a/nx-a/2,(np.arange(ny)+.5)*b/ny-b/2); cx,cy=r.centroid.x,r.centroid.y
    m=contains_xy(poly,cx+cs*ii-sn*jj,cy+sn*ii+cs*jj); tot=m.sum(); out=[]; got=0
    while len(out)<maxn and tot and got<mincover*tot:
        ar,x,y,w,h=largest(m)
        if ar<=0: break
        m[y:y+h,x:x+w]=False; got+=ar
        W,H=w*a/nx,h*b/ny
        if min(W,H)<4.5: continue
        u,v=(x+w/2)*a/nx-a/2,(y+h/2)*b/ny-b/2
        out.append((cx+cs*u-sn*v,cy+sn*u+cs*v,W,H,ang,W*H))
    return out
def wings(r,depth):
    """a block too deep to roof in one go gets a courtyard"""
    x,y,w,d,a,_=r
    if min(w,d)<depth*2.7: return [r]
    c,s=math.cos(a),math.sin(a); o=[]
    for u,v,W,H in ((0,d/2-depth/2,w,depth),(0,-d/2+depth/2,w,depth),(w/2-depth/2,0,depth,d-2*depth),(-w/2+depth/2,0,depth,d-2*depth)):
        o.append((x+c*u-s*v,y+s*u+c*v,W,H,a,W*H))
    if min(w,d)>depth*5.2:  # and the big ones a wing across
        o.append((x,y,depth,d-2*depth,a,1) if w>d else (x,y,w-2*depth,depth,a,1))
    return o

# ---------- when each quarter was built ----------
quarters=np.array([(-700,300,1560),(-900,-560,1640),(-1900,850,1580),(-400,1300,1610),(-150,900,1640),(250,700,1660),(700,100,1690),(-450,-150,1600),(-150,-1250,1912),(-600,-1900,1890),(-650,-2250,1905),(1600,150,1883),(1700,1100,1885),(1000,700,1878),(650,1500,1889),(1200,500,1882),(-1500,1500,1894),(-1100,1250,1896),(-2600,900,1680),(-2400,1800,1914),(2200,-1100,1926),(2650,700,1889),(-800,2600,1916),(-1200,3100,1926),(300,3300,1932),(1700,2300,1917),(2300,1700,1911),(-200,-3000,1916),(250,-3700,1927),(2600,-2300,1937),(1800,-2900,1955),(-1900,-1500,1929),(-1500,-1300,1905),(-2400,-2500,1952),(-1300,-3300,1958),(4000,-2500,1953),(3600,-900,1934),(4200,1000,1950),(3300,2200,1948),(-3700,3000,1956),(-3600,500,1955),(-2900,-600,1950),(1000,-1400,1910),(1000,-800,1890),(400,-1500,1925),(-1500,-600,1750),(2900,3200,1938),(-1000,-6500,1952),(4300,5200,1932),(6000,3000,1962),(7500,-1000,1968),(6500,-4500,1966),(3000,-6500,1970),(-5500,-2500,1968),(-6500,1500,1970),(-5000,6000,1974),(1500,7500,1968),(8000,6000,1980),(-9000,-6000,1984),(9500,-7000,1982),(-8000,8000,1985),(9000,9000,1988)],float)
def quarter(x,y):
    d2=(quarters[:,0]-x)**2+(quarters[:,1]-y)**2+120**2; w=1/d2**2
    return float((w*quarters[:,2]).sum()/w.sum())
nz=ndi.gaussian_filter(rng.normal(size=(256,256)),2.2); nz/=nz.std()
def noise(x,y): return nz[int(y/90)%256,int(x/90)%256]

rows=[]   # x,y,w,d,ang,h,birth,death,style,seed,ruin,order
def add(x,y,w,d,a,h,b,e,style,ruin=0):
    rows.append((x,y,w,d,a%math.pi,h,int(b),int(e),style,int(rng.integers(256)),ruin))
HUT,REP,IMP,MED,BAR,UMB,MOD=0,1,2,3,4,5,6
FLAT=7 # sheds, warehouses, stations
churches=[]
abitato=Polygon([(-1420,760),(-1050,900),(-560,960),(-180,820),(-60,420),(-60,60),(-180,-60),(-150,-520),(-420,-420),(-640,-240),(-1000,-60),(-1330,180)]).buffer(30)
trast=Polygon([(-620,-420),(-420,-800),(-640,-1010),(-1000,-900),(-1260,-600),(-1180,-300)])
borgo=Polygon([(-1480,780),(-1480,1010),(-2200,1040),(-2260,640),(-1800,640)])
monti=Polygon([(200,60),(420,300),(980,420),(1250,60),(700,-60),(420,-60)])
MEDZ=unary_union([abitato,trast,borgo]); prepare(MEDZ); prepare(monti)
drop=('Colosseo','Pantheon','Basilica di San Pietro','Castel Sant','Teatro di Marcello','Colonnato','Piramide di','Mausoleo di Augusto','Basilica di San Giovanni in Laterano','Basilica di Santa Maria Maggiore','Palazzo di Giustizia','Palazzo della Civilt','Tempio di','Arco di','Vittoriano','Monumento','Gazometro','Stadio Olimpico','Santa Maria degli Angeli')
late=np.full((N,N),NEVER,np.int16)   # first year anything medieval or later stands on a pixel
def paint_min(arr,x,y,w,d,a,v,m=0):
    pts=np.array([topx(*p) for p in rect(x,y,w+2*m,d+2*m,a)]); x0,y0=np.floor(pts.min(0)).astype(int); x1,y1=np.ceil(pts.max(0)).astype(int)
    if x0<0 or y0<0 or x1>=N or y1>=N: return
    jj,ii=np.mgrid[y0:y1+1,x0:x1+1]; X=ii*2-R-x; Y=R-jj*2-y; c,s=math.cos(a),math.sin(a)
    m_=(np.abs(c*X+s*Y)<=w/2+m+.7)&(np.abs(-s*X+c*Y)<=d/2+m+.7); sub=arr[y0:y1+1,x0:x1+1]; sub[m_]=np.minimum(sub[m_],v)
nmed=0
def osm_polys(e):
    if e['type']=='way':
        c=[P(q['lat'],q['lon']) for q in e['geometry']]
        return [Polygon(c).buffer(0)] if len(c)>3 else []
    o=[LineString([P(q['lat'],q['lon']) for q in m['geometry']]) for m in e['members'] if m.get('geometry') and m['role']!='inner' and len(m['geometry'])>1]
    i=[LineString([P(q['lat'],q['lon']) for q in m['geometry']]) for m in e['members'] if m.get('geometry') and m['role']=='inner' and len(m['geometry'])>1]
    O=unary_union(list(polygonize(unary_union(o)))) if o else Polygon(); I=unary_union(list(polygonize(unary_union(i)))) if i else Polygon()
    return [O.difference(I)]
seen=set()
print('inner buildings')
for e in load('bin.json'):
    t=e['tags']; n=t.get('name',''); k=t['building']
    if any(n.startswith(q) for q in drop) or k in ('no','ruins','temple','kiosk','greenhouse','roof','triumphal_arch','arch','quadrifrons','shed','podium','tower','pyramid'): continue
    for poly in osm_polys(e):
        for poly in (poly.geoms if hasattr(poly,'geoms') else [poly]):
            if poly.is_empty or poly.geom_type!='Polygon' or poly.area<45: continue
            c=poly.centroid; x,y=c.x,c.y
            if any(p.contains(c) and t_>2050 and id_ not in('circus','caracalla','palatine') for p,f,t_,id_ in siteP) : continue
            q=quarter(x,y); seed=noise(x,y); old=q<1800
            inmed=bool(contains_xy(MEDZ,x,y)); inmonti=bool(contains_xy(monti,x,y))
            b=q+(seed*45+rng.normal()*45 if old else seed*7+rng.normal()*6)
            if old: b=min(max(b,1440),1868)
            b=int(b)
            if k in('church','basilica','cathedral','chapel','oratory','synagogue') and poly.area>220:
                r=poly.minimum_rotated_rectangle; cc=list(r.exterior.coords); a_,b_=math.dist(cc[0],cc[1]),math.dist(cc[1],cc[2]); ii=0 if a_>=b_ else 1
                an=math.atan2(cc[ii+1][1]-cc[ii][1],cc[ii+1][0]-cc[ii][0])
                churches.append((r.centroid.x,r.centroid.y,max(a_,b_),min(a_,b_),an%math.pi,b if q>1800 else min(b+20,1760),n))
                paint_min(late,r.centroid.x,r.centroid.y,a_,b_,math.atan2(cc[1][1]-cc[0][1],cc[1][0]-cc[0][0]),b); 
                if not inmed: continue
            lv=None
            try: lv=float(t.get('building:levels','').split(';')[0])
            except: pass
            try: h=float(t['height'].replace('m',''))
            except: h=lv*3.4+2 if lv else None
            if h is None:
                h=(rng.normal(16.5,2.2) if old else rng.normal(23,1.6) if q<1915 else rng.normal(21,3.5))
                if poly.area<130: h*=.55
                if k in('garage','garages','service','industrial','warehouse','hangar'): h=rng.uniform(5,9)
            h=min(max(h,4),62)
            style=BAR if old else UMB if b<1918 else MOD
            if k in('industrial','warehouse','hangar','train_station','retail','supermarket','garage','garages'): style=FLAT
            parts=decompose(poly)
            if k not in('church','basilica','cathedral','chapel','oratory','synagogue'):
              for r in parts:
                for w in wings(r,13 if q<1915 else 14):
                    b2,e2=sitewindow(*w[:5],b,NEVER)
                    if b2>2030: continue
                    if e2<NEVER: e2=NEVER if e2<b2 else e2
                    add(*w[:5],h+rng.normal()*.8,b2,e2,style); paint_min(late,*w[:5],b2)
            # what stood there before the palazzo
            if old and (inmed or inmonti) and poly.area>60:
                core=min(math.hypot(x+780,y-330)/620,math.hypot(x+900,y+560)/360,math.hypot(x+1850,y-830)/360)
                keep=.92*math.exp(-max(0,core-.75)*1.5)*(1 if inmed else .4)
                for r in parts:
                    X,Y,W,H,A,_=r
                    if W<H: W,H,A=H,W,A+math.pi/2
                    nu=max(1,round(W/rng.uniform(9,14))); nv=max(1,round(H/14)); 
                    for iu in range(nu):
                        for iv in range(nv):
                            if rng.random()>keep: continue
                            u=(iu+.5)/nu*W-W/2; v=(iv+.5)/nv*H-H/2; c_,s_=math.cos(A),math.sin(A)
                            x2,y2=X+c_*u-s_*v,Y+s_*u+c_*v
                            mb=int(1000+rng.normal()*150+core*190) if rng.random()<.72 else int(rng.uniform(560,1000))
                            mb=min(mb,1420); w2,d2=W/nu*rng.uniform(.8,1),H/nv*rng.uniform(.75,1)
                            mb,me=sitewindow(x2,y2,w2,d2,A,mb,b-2)
                            if me-mb<15: continue
                            add(x2,y2,w2,d2,A+rng.normal()*.05,rng.uniform(6,12.5),mb,me,MED); paint_min(late,x2,y2,w2,d2,A,mb); nmed+=1
print(len(rows),'today and medieval; medieval',nmed,'churches',len(churches))

# towers: every family had to have one
for i in range(230):
    while True:
        x,y=rng.uniform(-1400,1250),rng.uniform(-950,980)
        if (contains_xy(MEDZ,x,y) or contains_xy(monti,x,y)) and not RIV[int((R-y)/2),int((x+R)/2)]: break
    b,e=sitewindow(x,y,8,8,0,int(rng.uniform(1040,1240)),int(1257 if rng.random()<.55 else rng.uniform(1300,1650)))
    if e-b>20: add(x,y,rng.uniform(6,9.5),rng.uniform(6,9.5),orient(x,y),rng.uniform(24,46),b,e,MED,ruin=1)

# the quarter that Mussolini knocked down for his road, and the spina of the Borgo
for (cx,cy,w,d,a,b0,b1,e0,e1) in ((235,-20,430,190,-42,1560,1600,1924,1932),(-1790,868,560,34,2,1460,1560,1936,1938),(-1790,905,520,24,2,1460,1560,1936,1938),(-70,20,120,120,17,1500,1600,1885,1888)):
    A=math.radians(a); c_,s_=math.cos(A),math.sin(A); nu,nv=int(w//17),max(1,int(d//19))
    for i in range(nu):
        for j in range(nv):
            if (i%5==4 or j%3==2) and nv>1: continue
            u=(i+.5)/nu*w-w/2; v=(j+.5)/nv*d-d/2; x,y=cx+c_*u-s_*v,cy+s_*u+c_*v
            b,e=int(rng.uniform(b0,b1)),int(rng.uniform(e0,e1))
            if any(p.contains(Point(x,y)) and f<b and t>b for p,f,t,_ in siteP): continue
            add(x,y,16.5,17,A,rng.uniform(11,18),b,e,BAR); paint_min(late,x,y,16.5,17,A,b)

# ---------- ancient Rome ----------
occ=(RIV|AROAD).copy()
wallim=Image.new('L',(N,N),0); ImageDraw.Draw(wallim).line([topx(*p) for p in ring+[ring[0]]],fill=1,width=7); occ|=np.array(wallim)>0
anc=np.zeros((N,N),bool)
@nb.njit(cache=True)
def place(occ,x,y,w,d,a,R,stamp):
    N=occ.shape[0]; c,s=math.cos(a),math.sin(a); r=math.hypot(w,d)/2+2
    x0=int((x-r+R)/2);x1=int((x+r+R)/2)+1;y0=int((R-y-r)/2);y1=int((R-y+r)/2)+1
    if x0<0 or y0<0 or x1>=N or y1>=N: return False
    for j in range(y0,y1+1):
        for i in range(x0,x1+1):
            X=i*2-R-x;Y=R-j*2-y
            if abs(c*X+s*Y)<=w/2 and abs(-s*X+c*Y)<=d/2:
                if stamp: occ[j,i]=True
                elif occ[j,i]: return False
    return True
SITEA=[(p,f,t) for p,f,t,_ in siteP if f<350]
prepare(WALL)
def step(v,w): return .5+.5*math.tanh(v/w)
def ancient_birth(x,y):
    r=min(math.hypot(x-300,(y+420)*1.05),math.hypot(x+100,y+200)*1.1)
    r+=350*step(-420-x,160)*step(y+300,120)   # the Campus Martius stayed a field for a long time
    r+=700*step(-560-x,120)*step(-300-y,120)  # so did the far bank
    return -640+470*(max(0,r-150)/1500)**.95, r
nA=0; tries=0
def fires(x,y):
    gaul=math.hypot(x-150,y+260)<620; nero=(math.hypot((x-480),(y+600)*1.05)<760 or math.hypot(x-800,y)<330) and x>-250
    return gaul,nero
for pas,(tr,smin,smax) in enumerate(((60000,22,38),(120000,14,24),(200000,9,15))):
    for _ in range(tr):
        r=abs(rng.normal())*1500 if rng.random()<.8 else rng.uniform(0,3300); th=rng.uniform(0,2*math.pi); x,y=200+r*math.cos(th),-150+r*math.sin(th)
        if abs(x)>3300 or abs(y)>3300: continue
        inside=contains_xy(WALL,x,y)
        if not inside:
            dr=np.sqrt(((TAN[:,0]-x)**2+(TAN[:,1]-y)**2).min())
            if dr>130 or rng.random()>.10*math.exp(-dr/50): continue
        a=orient(x,y)
        if rng.random()<.5: a+=math.pi/2
        a+=rng.normal()*.035
        w=rng.uniform(smin,smax); d=w*rng.uniform(.55,.95)
        if not place(occ,x,y,w+5,d+5,a,R,False): continue
        b,rr=ancient_birth(x,y); b+=rng.normal()*55
        if rr>2500 and rng.random()<.55: continue
        b=max(b,-640)
        # sites that existed first
        ok=True
        e=int(rng.normal(520,90)-(rr>1300)*60+ (rng.random()<.3)*120+130*step(-350-x,260)*step(y+100,200)); e=min(max(e,400),1000)
        q=None
        if SITE[int((R-y)/2),int((x+R)/2)] or w>18:
            b2,e2=sitewindow(x,y,w,d,a,b,e)
            if b2>e2-20 or b2>400: ok=False
            clipped=e2<e; b,e=b2,e2
        else: clipped=False
        if not ok: continue
        place(occ,x,y,w,d,a,R,True); place(anc,x,y,w,d,a,R,True)
        # cleared before anything later goes up
        x0,x1,y0,y1=int((x-w/2+R)/2),int((x+w/2+R)/2)+1,int((R-y-w/2)/2),int((R-y+w/2)/2)+1
        lt=int(late[max(0,y0):y1,max(0,x0):x1].min()); 
        if lt-8<e: e=max(b+20,lt-8); clipped=True
        ruin=0 if clipped else int(min(rng.uniform(120,520),lt-8-e))
        h=(rng.uniform(5,8) if b<-300 else rng.uniform(7,12)) if inside else rng.uniform(4,8)
        hi=(rng.uniform(13,22) if w>15 else rng.uniform(9,16)) if inside and rr<2300 else h
        gaul,nero=fires(x,y); cuts=[b]
        segs=[]; cur=b
        if gaul and cur<-392<e: segs.append((cur,-390,h*.8,REP)); cur=int(-388+rng.uniform(0,14))
        reb=int(rng.uniform(-180,30))
        if cur<reb-30 and reb<e-30: segs.append((cur,reb,h,REP)); cur=reb+1
        if nero and cur<62<e-20: segs.append((cur,64,hi if cur>-180 else h,IMP if cur>-60 else REP)); cur=int(66+rng.uniform(0,16))
        segs.append((cur,e,hi if cur>-190 else h,IMP if cur>-60 else REP))
        for i,(b_,e_,h_,s_) in enumerate(segs):
            if e_-b_>8: add(x,y,w,d,a,h_,b_,e_,s_,ruin=min(255,ruin//4) if i==len(segs)-1 else 255 if e_ in(64,-390) else 0); nA+=1
print('ancient',nA)
# huts
hills=[(330,-640,130),(-120,-240,60),(300,560,120),(1000,120,150),(900,-880,120),(-40,-1250,130),(700,560,110)]
for i in range(330):
    k=0 if i<120 else int(rng.integers(len(hills))); hx,hy,hr=hills[k]; x,y=hx+rng.normal()*hr*.75,hy+rng.normal()*hr*.75
    b=-752+int(abs(rng.normal())*(14 if k==0 else 45)+(0 if k==0 else 12)); add(x,y,rng.uniform(5,8),rng.uniform(4.5,6.5),rng.uniform(0,math.pi),rng.uniform(3.2,4.4),b,int(rng.uniform(-660,-560)),HUT)

# ---------- the rest of the city, further out: one box a building ----------
print('outer'); nO=0
for i in range(6):
    f=f'bout{i}.json'
    if not os.path.exists(D+f): print('missing',f); continue
    for e in load(f):
        k=e['tags'].get('building')
        if k in('no','roof','greenhouse','ruins','kiosk','shed'): continue
        c=np.array([P(q['lat'],q['lon']) for q in e['geometry']])
        if len(c)<4: continue
        p=Polygon(c)
        if p.area<170: continue
        r=MultiPoint(c).minimum_rotated_rectangle
        if r.geom_type!='Polygon': continue
        cc=list(r.exterior.coords); a_,b_=math.dist(cc[0],cc[1]),math.dist(cc[1],cc[2])
        x,y=r.centroid.x,r.centroid.y; fill=p.area/(a_*b_)
        q=quarter(x,y); b=int(min(2018,q+noise(x,y)*9+rng.normal()*8))
        lv=None
        try: lv=float(e['tags'].get('building:levels','').split(';')[0])
        except: pass
        h=min(60,lv*3.3+2) if lv else (rng.normal(22,4) if p.area>260 else rng.uniform(7,11))
        if k in('industrial','warehouse','hangar','retail','supermarket'): h=rng.uniform(8,12)
        sc=math.sqrt(max(.5,fill)); add(x,y,min(127,a_*sc),min(127,b_*sc),math.atan2(cc[1][1]-cc[0][1],cc[1][0]-cc[0][0]),h,b,NEVER,FLAT if k in('industrial','warehouse','hangar') else MOD if b>1916 else UMB); nO+=1
print('outer',nO)

# ---------- trees ----------
greens=[]
for e in load('parks.json'):
    g=e.get('geometry')
    if g and len(g)>3:
        p=Polygon([P(q['lat'],q['lon']) for q in g]).buffer(0)
        if p.area>1500: greens.append((p,e['tags']))
    elif e['type']=='relation':
        o=[LineString([P(q['lat'],q['lon']) for q in m['geometry']]) for m in e['members'] if m.get('geometry') and m['role']!='inner' and len(m['geometry'])>1]
        for p in polygonize(unary_union(o)) if o else []: greens.append((p,e['tags']))
im=Image.new('L',(N,N),0)
for p,t in greens: fillpoly(im,p,1)
GREEN=np.array(im)>0
urbanish=ndi.binary_dilation(late<NEVER,iterations=2)
ancd=ndi.binary_dilation(anc,iterations=1)
allA=np.full((N,N),NEVER,np.int16); goneA=np.full((N,N),-900,np.int16)
for r in rows:
    if r[8] in(REP,IMP) and abs(r[0])<R-60 and abs(r[1])<R-60: paint_min(allA,*r[:5],r[6],1)
neg=np.full((N,N),900,np.int16)
for r in rows:
    if r[8] in(REP,IMP) and abs(r[0])<R-60 and abs(r[1])<R-60: paint_min(neg,*r[:5],-(r[7]+(r[10]*4 if r[10]<255 else 0)),1)
goneA=-neg
trees=[]
def tree(x,y,s,k,b,e): trees.append((x,y,s,k,int(b),int(e),int(rng.integers(256))))
for i in range(46000):
    if i<30000: x,y=rng.uniform(-3300,3300,2)
    else: x,y=rng.normal()*900+200,rng.normal()*900-300
    if abs(x)>3300 or abs(y)>3300: continue
    j,i_=int((R-y)/2),int((x+R)/2)
    if RIV[j,i_]: continue
    w=noise(x*1.0,y)+rng.normal()*.6
    a=int(allA[j,i_]); g=int(goneA[j,i_]); l=int(late[j,i_])
    ins=[(f,t) for p,f,t in SITEA+[(p,f,t) for p,f,t,_ in siteP if f>=350] if p.contains(Point(x,y))] if SITE[j,i_] else []
    kind=int(rng.random()<.42) # 0 broadleaf, 1 umbrella pine, 2 cypress
    if rng.random()<.16: kind=2
    s=rng.uniform(.7,1.25)
    if a==NEVER and not ins:
        if GREEN[j,i_]: tree(x,y,s,kind,-753 if w>.1 else rng.uniform(1550,1900),NEVER)
        elif l==NEVER: 
            if w>-.2: tree(x,y,s,0 if rng.random()<.7 else kind,-753,rng.uniform(1880,1940) if not GREEN[j,i_] and rng.random()<.6 else NEVER)
        elif w>-.3: tree(x,y,s,0,-753,l-rng.uniform(2,40))
    else:
        f0=min([a]+[f for f,_ in ins]); 
        if w>-.1: tree(x,y,s,0,-753,f0-rng.uniform(3,60))
        if not ins and g>0 and l>g+60 and w>.0: tree(x,y,s,kind,g+rng.uniform(0,120),l-3 if l<NEVER else (NEVER if GREEN[j,i_] else 1890))
for p,t in greens:
    if p.centroid.x**2+p.centroid.y**2<3000**2: continue
    wood=t.get('natural')=='wood' or t.get('landuse')=='forest'; 
    if t.get('landuse') in('grass','meadow','farmland'): continue
    n=min(260,int(p.area/(1500 if wood else 4200))); x0,y0,x1,y1=p.bounds; prepare(p)
    for _ in range(n):
        x,y=rng.uniform(x0,x1),rng.uniform(y0,y1)
        if abs(x)<11000 and abs(y)<11000 and contains_xy(p,x,y): tree(x,y,rng.uniform(1.1,1.9),0 if rng.random()<.7 else 1,-753,NEVER)
print('trees',len(trees))

# ---------- fields for the ground: when a patch gets paved, and when it goes back to grass ----------
F=256; ext=4096.; 
def field(sel,val,q,ext=ext,F=F,rad=1.1):
    """weighted average of a value over nearby buildings; 255 where there are none"""
    num=np.zeros((F,F)); den=np.zeros((F,F))
    for r in rows:
        if sel(r):
            i,j=int((r[0]+ext)/(2*ext)*F),int((ext-r[1])/(2*ext)*F)
            if 0<=i<F and 0<=j<F: ar=r[2]*r[3]; num[j,i]+=val(r)*ar; den[j,i]+=ar
    num=ndi.gaussian_filter(num,rad); den=ndi.gaussian_filter(den,rad); cov=den/(2*ext/F)**2
    v=np.where(den>0,num/np.maximum(den,1e-9),2060); 
    return v,cov
def enc(v): return np.clip(np.round((v+753)/11),0,255).astype(np.uint8)
def mixcov(v,cov,lo,hi,never=2052): k=np.clip((cov-lo)/(hi-lo),0,1); return v*k+never*(1-k)
va,ca=field(lambda r:r[8] in(REP,IMP),lambda r:r[6],0); vg,cg=field(lambda r:r[8]==IMP or r[8]==REP and r[7]>300,lambda r:r[7]+100,0)
vm,cm=field(lambda r:r[8]==MED,lambda r:r[6],0); vx,cx=field(lambda r:r[8]>=BAR,lambda r:r[6],0)
inner=np.stack([enc(mixcov(va,ca,.02,.16)),enc(np.where(ca>.01,vg,-753)),enc(mixcov(vm,cm,.02,.15)),enc(mixcov(vx,cx,.02,.14))],-1)
vo,co=field(lambda r:r[8]>=BAR,lambda r:r[6],0,ext=12000.,F=256,rad=1.0); outer=enc(mixcov(vo,co,.015,.09))
def paint(ext,F,sel):
    im=Image.new('L',(F,F),0); d=ImageDraw.Draw(im)
    for p,t in greens:
        if sel(t):
            for q in (p.geoms if hasattr(p,'geoms') else [p]):
                if q.geom_type=='Polygon': d.polygon([((x+ext)/(2*ext)*F,(ext-y)/(2*ext)*F) for x,y,*_ in q.exterior.coords],fill=255)
    return np.array(im)
greenI=paint(4096.,512,lambda t:t.get('landuse')!='farmland'); greenO=paint(12000.,512,lambda t:t.get('landuse')!='farmland')

# ---------- terrain ----------
print('terrain')
Z=13; nZ=2**Z; tx=lambda lon:(lon+180)/360*nZ; ty=lambda lat:(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*nZ
fs=sorted(os.listdir(TILES)); xs=sorted({int(f.split('_')[0]) for f in fs}); ys=sorted({int(f.split('_')[1][:-4]) for f in fs})
mos=np.zeros((len(ys)*256,len(xs)*256),np.float32)
for f in fs:
    a=np.array(Image.open(f'{TILES}/{f}').convert('RGB')).astype(np.float32); X,Y=int(f.split('_')[0]),int(f.split('_')[1][:-4])
    mos[(Y-ys[0])*256:(Y-ys[0]+1)*256,(X-xs[0])*256:(X-xs[0]+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
def sample(m,ext,F):
    g=(np.arange(F)+.5)/F*2*ext-ext; X,Y=np.meshgrid(g,-g); lon=LON0+X/KX; lat=LAT0+Y/KY
    px=(tx(lon)-xs[0])*256-.5; py=((1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*nZ-ys[0])*256-.5
    return ndi.map_coordinates(m,[py,px],order=1,mode='nearest')
ground=ndi.gaussian_filter(ndi.grey_opening(mos,size=(9,9)),2.2)
hI=sample(ground,4608.,512); hO=sample(ndi.gaussian_filter(mos,2),14000.,256)
print('heights',hI.min(),hI.max(),hO.min(),hO.max())

# ---------- roads ----------
cls={'motorway':0,'trunk':0,'primary':1,'secondary':2,'tertiary':3}; roads=[]
for e in load('roads.json'):
    k=cls.get(e['tags']['highway'],4); L=LineString([P(q['lat'],q['lon']) for q in e['geometry']])
    c=L.centroid; near=max(abs(c.x),abs(c.y))<4000
    L=L.simplify(3 if near else 14)
    if abs(c.x)>11800 or abs(c.y)>11800 or (L.length<25): continue
    if k==4 and not near and L.length<60: continue
    roads.append((k,[(p[0],p[1]) for p in L.coords]))
rails=[]
for e in load('rail.json'):
    if e['tags'].get('tunnel')=='yes' or e['tags']['railway']!='rail': continue
    L=LineString([P(q['lat'],q['lon']) for q in e['geometry']]).simplify(6)
    if max(abs(L.centroid.x),abs(L.centroid.y))<11800 and L.length>60: rails.append((5,list(L.coords)))
print('roads',len(roads),sum(len(r[1]) for r in roads),'rails',len(rails))

# ---------- bridges ----------
opened={'Milvio':-109,"Sant'Angelo":134,'Sisto':1479,'Fabricio':-62,'Cestio':-46,'Garibaldi':1888,'Vittorio':1911,'Umberto':1895,'Cavour':1901,'Margherita':1891,'Mazzini':1908,'Palatino':1890,'Sublicio':1918,'Testaccio':1948,'Industria':1863,'Marconi':1955,'Risorgimento':1911,'Matteotti':1929,'Aosta':1942,'Flaminio':1951,'Amedeo':1942,'Nenni':1972,'Musica':2011,'Scienza':2014,'Magliana':1948,'Tor di Quinto':1960,'Spizzichino':2012}
bridges={}
for e in load('roads.json'):
    t=e['tags']; n=t.get('bridge:name') or t.get('name','')
    if not t.get('bridge') : continue
    L=LineString([P(q['lat'],q['lon']) for q in e['geometry']])
    if not L.intersects(river): continue
    I=L.intersection(river.buffer(9)); 
    if I.is_empty or I.length<25: continue
    I=max(I.geoms,key=lambda g:g.length) if hasattr(I,'geoms') else I
    a,b=I.coords[0],I.coords[-1]; 
    y=next((v for k,v in opened.items() if k in n),1965); w={'motorway':18,'trunk':18,'primary':18,'secondary':17,'tertiary':14}.get(t['highway'],9)
    c=((a[0]+b[0])/2,(a[1]+b[1])/2)
    if any(math.dist(c,((q[0]+q[2])/2,(q[1]+q[3])/2))<26 for q in bridges.values()): continue
    bridges[len(bridges)]=[round(a[0]),round(a[1]),round(b[0]),round(b[1]),w,y,n]
bridges=list(bridges.values()); print('bridges',[(b[6],b[5]) for b in bridges])

# ---------- write ----------
U=.36
rows=[r for r in rows if abs(r[0])<11700 and abs(r[1])<11700]
def era(r): return 0 if r[8] in(HUT,REP) and r[7]<100 else 1 if r[8]<=IMP else 2 if r[8]==MED or (r[8]==BAR and r[7]<2050) else 3 if r[6]<1870 else 4 if r[6]<1945 else 5
def tile(r):
    s=520 if max(abs(r[0]),abs(r[1]))<3640 else 1560
    return (s,math.floor(r[0]/s),math.floor(r[1]/s))
groups={}
for r in rows: groups.setdefault((tile(r),era(r)),[]).append(r)
buf=bytearray(); tiles=[]; off=0
for (t,er),g in sorted(groups.items(),key=lambda q:(q[0][1],q[0][0])):
    g.sort(key=lambda r:-(r[2]*r[3]+r[5]*max(r[2],r[3])))
    X=[r[0] for r in g];Y=[r[1] for r in g]
    tiles.append([off,len(g),round(sum(X)/len(X)),round(sum(Y)/len(Y)),round(max(math.hypot(a-sum(X)/len(X),b-sum(Y)/len(Y)) for a,b in zip(X,Y))+40),min(r[6] for r in g),max(r[7]+(4*r[10] if r[10]<255 else 12) for r in g),t[0]==520 and 1 or 0])
    for r in g: buf+=struct.pack('<hhBBBBhhBBBB',round(r[0]/U),round(r[1]/U),max(1,min(255,round(r[2]*2))),max(1,min(255,round(r[3]*2))),int(r[4]/math.pi*256)%256,max(1,min(255,round(r[5]*4))),max(-753,r[6]),min(NEVER,r[7]),r[8],r[9],r[10],0)
    off+=len(g)
tb=bytearray(); trees=[t for t in trees if t[5]-t[4]>10 and abs(t[0])<11700 and abs(t[1])<11700]
tt={}
for t in trees: tt.setdefault((max(abs(t[0]),abs(t[1]))<3640, math.floor(t[0]/1040),math.floor(t[1]/1040)),[]).append(t)
ttiles=[]; o=0
for k,g in sorted(tt.items()):
    X=sum(t[0] for t in g)/len(g);Y=sum(t[1] for t in g)/len(g); ttiles.append([o,len(g),round(X),round(Y),round(max(math.hypot(t[0]-X,t[1]-Y) for t in g)+20)]); o+=len(g)
    for t in g: tb+=struct.pack('<hhBBBBhh',round(t[0]/U),round(t[1]/U),int(t[2]*100),t[3],t[6],0,t[4],t[5])
rb=bytearray()
for k,c in roads+rails:
    q=[(round(x/U),round(y/U)) for x,y in c]; q=[p for i,p in enumerate(q) if i==0 or p!=q[i-1]]
    if len(q)<2: continue
    if any(max(abs(v) for v in p)>32700 for p in q): continue
    rb+=struct.pack('<BB',k,min(255,len(q))); 
    for p in q[:255]: rb+=struct.pack('<hh',*p)
pb=bytearray(); np_=0
for p in (river.geoms if hasattr(river,'geoms') else [river]):
    if p.area<2000: continue
    for ringc,hole in [(p.exterior,0)]+[(i,1) for i in p.interiors]:
        c=[(max(-32700,min(32700,round(x/U))),max(-32700,min(32700,round(y/U)))) for x,y,*_ in ringc.simplify(1.5).coords]
        pb+=struct.pack('<HH',hole,len(c)); 
        for q in c: pb+=struct.pack('<hh',*q)
wb=bytearray()
for w in wallways:
    c=list(LineString(w).simplify(2).coords); wb+=struct.pack('<H',len(c))
    for x,y in c: wb+=struct.pack('<hh',round(x/U),round(y/U))
def hbytes(h,lo,hi):
    q=np.clip(np.round((h-lo)/(hi-lo)*65535),0,65535).astype(np.int64); dl=np.diff(q,axis=1,prepend=0).astype(np.int64)&65535
    return (dl&255).astype(np.uint8).tobytes()+(dl>>8).astype(np.uint8).tobytes()
def dbytes(a): return np.diff(a.astype(np.int16),axis=1,prepend=0).astype(np.uint8).tobytes()
blocks={'buildings':bytes(buf),'trees':bytes(tb),'roads':bytes(rb),'river':bytes(pb),'walls':bytes(wb),'hInner':hbytes(hI,-20,180),'hOuter':hbytes(hO,-20,420),
 'field0':dbytes(inner[...,0]),'field1':dbytes(inner[...,1]),'field2':dbytes(inner[...,2]),'field3':dbytes(inner[...,3]),'fieldOuter':dbytes(outer),'greenInner':dbytes(greenI),'greenOuter':dbytes(greenO)}
meta={'unit':U,'ancientRoads':aroads,'ring':ring,'bridges':bridges,'tiles':tiles,'treeTiles':ttiles,'churches':[[round(c[0]),round(c[1]),round(c[2]),round(c[3]),round(c[4],3),c[5],c[6]] for c in churches],'blocks':{}}
o=0
for k,v in blocks.items(): meta['blocks'][k]=[o,len(v)]; o+=(len(v)+3)&~3
j=json.dumps(meta,separators=(',',':'),ensure_ascii=False).encode(); j+=b' '*(-len(j)%4)
raw=struct.pack('<I',len(j))+j+b''.join(v+b'\0'*(-len(v)%4) for v in blocks.values())
z=gzip.compress(raw,9,mtime=0); open(OUT+'/rome.bin.gz','wb').write(z)
print('rows',len(rows),'tiles',len(tiles),'raw',len(raw),'gz',len(z),{k:len(v) for k,v in blocks.items()})
if DBG:
    import pickle; pickle.dump((rows,trees,churches,ring),open(DBG+'/rows.pkl','wb'))
