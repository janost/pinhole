# Cuts the pictures out of their backgrounds: a rough colour mask, then GrabCut, then a soft edge.
import cv2, numpy as np, sys
from scipy.ndimage import binary_fill_holes, label, gaussian_filter
S='src/'; 
def load(n,box=None,size=900):
    im=cv2.imread(S+n); 
    if box: x0,y0,x1,y1=box; im=im[y0:y1,x0:x1]
    k=size/max(im.shape[:2]); return cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA) if k<1 else im
def biggest(m,n=1):
    l,c=label(m); s=np.bincount(l.ravel()); s[0]=0; return np.isin(l,np.argsort(s)[-n:])
def save(n,im,m,soft=.8):
    a=gaussian_filter(m.astype(float),soft); ys,xs=np.where(m); p=6
    y0,y1,x0,x1=max(ys.min()-p,0),ys.max()+p,max(xs.min()-p,0),xs.max()+p
    o=np.dstack([im,(a*255).astype(np.uint8)])[y0:y1,x0:x1]; k=640/max(o.shape[:2]); o=cv2.resize(o,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); cv2.imwrite(f'cut/{n}.png',o); print(n,o.shape)
def grab(im,sure,maybe,it=6):
    g=np.full(im.shape[:2],cv2.GC_BGD,np.uint8); g[maybe]=cv2.GC_PR_FGD; g[sure]=cv2.GC_FGD
    b,f=np.zeros((1,65)),np.zeros((1,65)); cv2.grabCut(im,g,None,b,f,it,cv2.GC_INIT_WITH_MASK); return (g==1)|(g==3)
def hsv(im): h=cv2.cvtColor(im,cv2.COLOR_BGR2HSV).astype(float); return h[...,0],h[...,1]/255,h[...,2]/255
W=sys.argv[1:]
if 'monarch' in W:
    im=load('monarch.jpg',(30,60,1880,1320)); h,s,v=hsv(im); m=biggest(binary_fill_holes((v<.8)|(s>.2))); save('monarch',im,m)
if 'moon' in W:
    im=load('moon.jpg'); H,Wd=im.shape[:2]; y,x=np.mgrid[:H,:Wd]; v=im.max(-1); 
    r=v>14; xs=np.where(r[H//2])[0]; print(xs.min(),xs.max()); R=(xs.max()-xs.min())/2-1; cx=(xs.max()+xs.min())/2; m=(x-cx)**2+(y-H/2)**2<R*R; save('moon',im,m)
if 'cent' in W:
    im=cv2.imread(S+'cent.jpg'); w=im.shape[1]//2
    for n,p in (('heads',im[:,:w]),('tails',im[:,w:])):
        p=cv2.resize(p,(900,int(900*p.shape[0]/p.shape[1])),interpolation=cv2.INTER_AREA); h,s,v=hsv(p); save(n,p,biggest(binary_fill_holes((v<.85)|(s>.15))))
if 'tulip' in W:
    im=load('tulip.jpg',size=1829); H,Wd=im.shape[:2]; im=im[:int(H*.62)]; b=im.astype(float); bg=np.median(b[:40,40:300],(0,1)); d=np.abs(b-bg).sum(-1); g_=b[...,1]
    red=(b[...,2]-g_>55)|(b.max(-1)<150); core=binary_fill_holes(cv2.morphologyEx(biggest(cv2.morphologyEx(red.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((13,13)))>0).astype(np.uint8),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(25,25)))>0)
    may=cv2.dilate(core.astype(np.uint8),np.ones((5,5)))>0; g=grab(im,core&(red|(cv2.erode(core.astype(np.uint8),np.ones((13,13)))>0)),may,4); save('tulip',im,biggest(binary_fill_holes(g)))
if 'salmon' in W:
    im=load('salmon.jpg',size=1200); h,s,v=hsv(im); m=biggest(binary_fill_holes(v<.93)); save('salmon',im,m)
def poly(im,ps,dx=0,dy=0):
    m=np.zeros(im.shape[:2],np.uint8)
    for p in ps: cv2.fillPoly(m,[np.array(p)+[dx,dy]],1)
    return m
def bypoly(n,im,ps,inn,out,holes=(),red=None,dx=0):
    m=poly(im,ps,dx); k=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)); sure=cv2.erode(m,k(inn))>0; may=cv2.dilate(m,k(out))>0
    if red is not None: sure|=red&may
    g=np.where(may,cv2.GC_PR_FGD,cv2.GC_BGD).astype(np.uint8); ring=may&(m==0); g[ring]=cv2.GC_PR_BGD; g[sure]=cv2.GC_FGD
    b,f=np.zeros((1,65)),np.zeros((1,65)); cv2.grabCut(im,g,None,b,f,5,cv2.GC_INIT_WITH_MASK); r=(g==1)|(g==3); r=biggest(cv2.morphologyEx(r.astype(np.uint8),cv2.MORPH_OPEN,k(1))>0)
    l,c=label(~r); s=np.bincount(l.ravel()); r|=np.isin(l,np.where(s<60)[0]); save(n,im,r)
if 'flamingo' in W:
    im=load('flamingo.jpg',(200,250,1800,2300),1100); h,s,v=hsv(im); red=((h<9)|(h>170))&(s>.38); red=cv2.erode(biggest(binary_fill_holes(cv2.morphologyEx(red.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3))))).astype(np.uint8),np.ones((3,3)))>0
    legs=[[(375,480),(398,480),(470,690),(492,715),(490,745),(330,935),(265,1010),(262,1045),(165,1090),(135,1092),(150,1075),(100,1072),(110,1060),(150,1055),(115,1045),(125,1040),(215,1035),(245,1000),(300,930),(440,765),(455,735),(400,580)],
     [(530,540),(560,545),(635,600),(660,625),(668,690),(730,920),(755,975),(740,990),(735,1010),(670,1060),(640,1062),(650,1050),(608,1052),(620,1040),(665,1025),(612,1025),(620,1018),(700,995),(715,980),(700,890),(655,690),(635,650),(630,625)],
     [(120,890),(80,905),(20,928),(-2,945),(-22,975),(-26,1002),(-12,1024),(12,1000),(30,975),(80,962),(125,955)],[(420,430),(560,465),(625,540),(628,600),(600,590),(540,540),(440,470)]]
    body=np.zeros(im.shape[:2],bool); m=poly(im,legs,54); m|=red.astype(np.uint8); im2=im
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)); g=np.full(m.shape,cv2.GC_BGD,np.uint8); g[cv2.dilate(m,k)>0]=cv2.GC_PR_BGD; g[m>0]=cv2.GC_PR_FGD; g[cv2.erode(m,k)>0]=cv2.GC_FGD; g[red]=cv2.GC_FGD
    b,f=np.zeros((1,65)),np.zeros((1,65)); cv2.grabCut(im,g,None,b,f,4,cv2.GC_INIT_WITH_MASK); r=biggest((g==1)|(g==3)); l,c=label(~r); s=np.bincount(l.ravel()); r|=np.isin(l,np.where(s<200)[0]); save('flamingo',im,r)
if 'phoenix' in W:
    im=load('phoenix.jpg',size=900)
    P=[(62,215),(68,150),(90,95),(130,65),(190,50),(245,62),(295,95),(312,125),(305,160),(325,195),(345,232),(400,250),(445,285),(465,285),(500,215),(560,155),(640,100),(760,45),(845,14),(848,30),(825,60),(822,75),(806,100),(765,125),(765,150),(735,185),(680,215),(682,240),(665,280),(640,305),(560,365),(525,395),(510,420),(545,470),(570,440),(640,400),(668,398),(660,415),(625,440),(612,490),(600,525),(640,570),(645,605),(630,612),(590,620),(592,650),(690,680),(755,700),(765,715),(740,760),(500,764),(130,762),(108,755),(130,720),(180,690),(250,665),(250,610),(290,560),(335,520),(330,480),(280,440),(240,395),(235,340),(200,310),(130,290),(75,270),(68,245)]
    bypoly('phoenix',im,[P],10,9)
if 'napoleon' in W:
    im=load('napoleon.jpg',size=1100)
    P=[(196,92),(215,82),(290,88),(370,120),(420,150),(445,150),(418,125),(418,112),(440,102),(465,140),(490,155),(520,185),(545,150),(590,143),(640,155),(686,190),(680,200),(630,208),(628,235),(690,245),(735,270),(760,310),(778,330),(750,365),(700,400),(690,440),(670,480),(640,510),(645,515),(657,535),(645,560),(700,570),(750,595),(780,625),(800,660),(835,685),(852,715),(848,760),(830,800),(790,830),(755,850),(775,875),(795,890),(780,920),(740,945),(700,985),(670,1010),(650,1035),(590,1043),(580,1025),(605,1000),(640,985),(668,945),(676,935),(660,925),(640,950),(600,965),(530,1000),(492,1050),(432,1045),(432,1030),(470,1005),(510,985),(560,960),(610,930),(600,895),(540,915),(490,920),(440,890),(410,850),(420,805),(480,797),(540,815),(545,790),(530,755),(495,760),(497,800),(485,800),(470,768),(435,775),(430,765),(440,745),(400,740),(350,690),(290,655),(250,658),(200,640),(150,612),(143,660),(158,685),(140,718),(118,700),(115,680),(112,630),(125,612),(95,610),(50,640),(45,690),(30,733),(8,705),(5,680),(15,640),(50,600),(100,560),(150,565),(180,535),(210,540),(210,500),(250,455),(245,400),(300,370),(330,340),(285,310),(262,285),(255,220),(270,200),(300,195),(240,170),(235,130),(205,140)]
    bypoly('napoleon',im,[P],9,9)
