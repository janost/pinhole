# cut-outs: soft edges, no fringe, packed in one sheet
import cv2, numpy as np, json, sys
im=cv2.imread('src/hell4.png'); hi=cv2.imread('src/hell2.png'); H,W=im.shape[:2]
M=lambda n:cv2.imread(f'masks/{n}.png',0)
U=lambda *n:np.maximum.reduce([M(x) for x in n])
def poly(p): a=np.zeros((H,W),np.uint8); cv2.fillPoly(a,[np.array(p,np.int32)],255); return a
S={}
disc=U('disc','blueman','birdman','greenlady','nude1'); disc[:1355]=0
spec={
'treeman':U('treeman'),'bagpipe':U('bagpipe'),'blueman':U('blueman'),'birdman':U('birdman'),'greenlady':U('greenlady'),'nude1':U('nude1'),
'ears':U('ears'),'key':U('key'),'skull':U('skull'),'spearman':U('spearman'),'platter':U('platter','cleaver'),'lantern':U('lantern'),'jug':U('jug'),
'bell':U('bell'),'frog':U('frog'),'spoonbill':cv2.bitwise_and(U('spoonbill'),cv2.bitwise_not(cv2.dilate(M('reader'),np.ones((3,3))))),'reader':U('reader'),'moth':U('moth'),'walker':U('walker'),
'sledge':U('sledge'),'skater':U('skater'),'archer':U('archer'),'canoe':U('canoe'),'eggman':U('eggman'),'helmet':U('helmet'),
'strings':U('harp','lute','luteman','book'),'song':U('song'),'gurdy':U('gurdy'),'cranker':U('cranker','egghead'),'shawm':U('shawm'),'piper':U('piper'),'weeper':U('weeper'),
'drum':U('drum'),'monster':U('monster'),'prince':U('prince'),'chair':U('chair'),'bubble':U('bubble'),'seated':U('seated'),
'dicewoman':U('dicewoman'),'hare':U('hare'),'stuck':U('stuck'),'crowd':U('crowd'),'backgammon':U('backgammon'),'wimple':U('wimple'),
'gambler':U('tabletop','gambler','trickster'),'lizards':U('lizards'),'critter':U('critter'),'pignun':U('pignun'),'messenger':U('messenger'),'mug':U('mug'),'cards':U('cards'),'card5':U('card5'),'card6':U('card6')}
spec['treeman']|=poly([[585,1500],[600,1492],[640,1484],[720,1482],[745,1486],[745,1545],[700,1545],[600,1530]])&((cv2.GaussianBlur(im,(0,0),1.5).mean(2)>95)*np.uint8(255))|poly([[560,1790],[640,1780],[640,1812],[560,1800]])
spec['pignun']&=~(poly([[1385,3818],[1420,3835],[1470,3850],[1492,3860],[1494,3900],[1470,3890],[1395,3905],[1385,3900]])|poly([[1440,3988],[1512,3980],[1514,4100],[1440,4100]])|poly([[1370,3940],[1394,3940],[1394,3980],[1370,3980]])|poly([[1190,4074],[1270,4074],[1262,4083],[1190,4089]]))
spec['chair']&=~poly([[1200,2700],[1306,2700],[1306,3500],[1200,3500]])
spec['strings']&=~poly([[330,2560],[430,2560],[430,2720],[372,2720]])
def heal(m,holes,rad=5):
    # closes places where somebody else stood in front, with the colours round them
    z=np.zeros((H,W),np.uint8)
    for p in holes: z|=poly(p)
    ys,xs=np.where(m|z); b=(slice(max(0,ys.min()-30),ys.max()+30),slice(max(0,xs.min()-30),xs.max()+30)); t=im.copy(); mm=m[b]; miss=((z[b]>0)&(cv2.erode(mm,np.ones((3,3)))==0))|(mm==0)
    t[b]=cv2.inpaint(im[b],miss.astype(np.uint8)*255,rad,cv2.INPAINT_TELEA); return t,m|z
def matte(m):
    b=cv2.GaussianBlur(m.astype(np.float32),(0,0),1.6); b=np.clip((b-105)/(215-105),0,1)   # smooth the outline and pull it in by half a pixel
    return b
def bleed(rgb,a,n=10):
    # colour of the inside carried outwards, so that the edge never shows the old background
    core=(a>.92).astype(np.float32); acc=rgb.astype(np.float32)*core[...,None]; w=core.copy()
    for s in (1.2,2.5,5,10):
        g=cv2.GaussianBlur(acc,(0,0),s); gw=cv2.GaussianBlur(w,(0,0),s); f=(w<.02)&(gw>1e-3); acc[f]=g[f]/gw[f][:,None]; w[f]=1
    out=np.where(core[...,None]>0,rgb,acc); return np.clip(out,0,255).astype(np.uint8)
def cut(rgb,m,name,x0=0,y0=0):
    n,lab,st,_=cv2.connectedComponentsWithStats((m>0).astype(np.uint8)); keep=np.zeros_like(m)
    for i in range(1,n):
        if st[i,4]>max(30,.004*(m>0).sum()): keep[lab==i]=255
    ys,xs=np.where(keep>0); a,b,c,d=max(0,xs.min()-4),max(0,ys.min()-4),min(m.shape[1],xs.max()+5),min(m.shape[0],ys.max()+5)
    k=keep[b:d,a:c]; al=matte(k); S[name]=dict(rgb=bleed(rgb[b:d,a:c],al),a=al,x=int(a+x0),y=int(b+y0))
healed={'bagpipe':heal(spec['bagpipe'],[[[985,1255],[1012,1255],[1016,1400],[960,1402],[930,1392],[975,1360]]]),
 'treeman':(im,spec['treeman']),'hare':heal(spec['hare'],[[[622,3225],[770,3300],[775,3322],[622,3245]],[[628,3240],[700,3270],[740,3320],[660,3320]]]),'skull':heal(spec['skull'],[[[95,1620],[190,1540],[200,1556],[110,1640]]]),
 'ears':heal(spec['ears'],[[[430,1290],[452,1285],[470,1330],[455,1335]]]),'gurdy':heal(spec['gurdy'],[[[720,2560],[800,2570],[812,2720],[740,2720]]],3)}
for n,m in spec.items(): cut(*(healed.get(n) or (im,m)),n)
# the hat without the people on it
e=np.zeros((H,W),np.uint8); cv2.ellipse(e,(960,1433),(234,77),0,0,360,255,-1); e|=disc&poly([[715,1400],[1210,1400],[1210,1520],[715,1520]]); e=cv2.morphologyEx(e,cv2.MORPH_CLOSE,np.ones((9,9)))
hole=cv2.dilate(U('blueman','birdman','greenlady','nude1','bagpipe')|poly([[720,1290],[785,1290],[790,1440],[740,1440]])|poly([[840,1330],[1150,1330],[1190,1395],[1130,1412],[1050,1392],[860,1400]]),np.ones((9,9)))&cv2.dilate(e,np.ones((15,15)))
t=im.copy(); y0,y1,x0,x1=1330,1530,700,1220; t[y0:y1,x0:x1]=cv2.inpaint(im[y0:y1,x0:x1],((hole|cv2.bitwise_not(e))[y0:y1,x0:x1]),7,cv2.INPAINT_TELEA)
cut(t,e,'disc')
# the flipper: the blade from between the ears, with the handle of the other knife
def turned(m,p,q,size,dst):
    # carries the segment p-q of the painting onto dst (two points) in a new picture
    a=np.array(p,float);b=np.array(q,float);c=np.array(dst[0],float);d=np.array(dst[1],float); z=complex(*(d-c))/complex(*(b-a)); A=np.array([[z.real,-z.imag,0],[z.imag,z.real,0]]); A[:,2]=c-A[:,:2]@a
    B=A.copy(); B[:,:2]/=2; return cv2.warpAffine(hi,B,size,flags=cv2.INTER_AREA|cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE),cv2.warpAffine(m,A,size,flags=cv2.INTER_LINEAR)
Z=(560,170)
b,bm=turned(M('knife'),(560,1183),(848,1080),Z,((190,85),(540,62)))
h,hm=turned(M('cleaver')&poly([[1495,1800],[1488,1755],[1640,1690],[1670,1700],[1670,1760],[1510,1812]]),(1500,1788),(1640,1718),Z,((178,86),(12,84)))
r=np.where((hm>127)[...,None],h,b); cut(r,np.maximum((bm>127)*np.uint8(255),(hm>127)*np.uint8(255)),'blade')
# pack
names=sorted(S,key=lambda n:-S[n]['a'].shape[0]); AW=2048; x=y=rowh=0; pad=4; pos={}; sky=np.zeros(AW,int)
order=sorted(S,key=lambda n:-S[n]['a'].shape[0]*1000-S[n]['a'].shape[1])
for n in order:
    h,w=S[n]['a'].shape; h+=pad*2; w+=pad*2; best=None
    for X in range(0,AW-w+1,8):
        Y=sky[X:X+w].max()
        if best is None or Y<best[0]: best=(Y,X)
    Y,X=best; pos[n]=(X+pad,Y+pad); sky[X:X+w]=Y+h
AH=int(np.ceil(sky.max()/64)*64); print('sheet',AW,AH)
sheet=np.zeros((AH,AW,4),np.uint8); cap=np.zeros((AH,AW),np.float32); out={}
for n in order:
    s=S[n]; h,w=s['a'].shape; X,Y=pos[n]; sheet[Y:Y+h,X:X+w,:3]=s['rgb']; sheet[Y:Y+h,X:X+w,3]=(s['a']*255).astype(np.uint8)
    # how near each point is to something open above it: where snow would lie
    d=np.full(w,0.); c=np.zeros((h,w),np.float32)
    for j in range(h): d=np.where(s['a'][j]>.5,d+1,0); c[j]=np.where(s['a'][j]>.5,np.exp(-(d-1)/11),0)
    cap[Y:Y+h,X:X+w]=c; out[n]=[int(v) for v in (X,Y,w,h,s['x'],s['y'])]
# premultiplied edges are not needed: the colour under the soft edge is already right
cv2.imwrite('cast.png',sheet); cv2.imwrite('cap.png',(cv2.GaussianBlur(cap,(0,0),1)*255).astype(np.uint8))
json.dump({'w':AW,'h':AH,'cast':out},open('cast_out.json','w'),separators=(',',':'))

# the ground takes the painter's own colours, from the shore down to the ochre at his feet
p=cv2.imread('plate0.png').astype(np.float32); PH=p.shape[0]; mk=cv2.imread('platemask.png',0); mk=np.vstack([mk,np.full((PH-mk.shape[0],W),255,np.uint8)]) if mk.shape[0]<PH else mk
stops=[(2440,(58,52,50)),(2520,(96,50,24)),(2750,(108,60,36)),(3000,(134,84,58)),(3200,(150,100,72)),(3500,(140,72,32)),(3680,(116,76,36)),(3850,(146,116,60)),(4050,(188,152,86)),(4250,(168,126,66)),(4556,(96,58,28))]
yy=np.arange(PH); ref=np.stack([np.interp(yy,[a for a,_ in stops],[c[k] for _,c in stops]) for k in (2,1,0)],1).astype(np.float32)[:,None,:]
sm=cv2.GaussianBlur(p,(0,0),60); lum=p.mean(2,keepdims=True)/np.maximum(sm.mean(2,keepdims=True),6); var=np.clip(sm.mean(2,keepdims=True)/np.maximum(cv2.GaussianBlur(sm.mean(2),(0,0),420)[...,None],6),.6,1.5)
xx=np.arange(W,dtype=np.float32)[None,:,None]; shore=2470+60*np.sin(xx/310+.6)-28*np.cos(xx/120); w=np.clip((yy[:,None,None]-shore)/14,0,1)
chroma=p/np.maximum(p.mean(2,keepdims=True),4); new=ref*lum*var*(.72+.28*chroma)
q=p*(1-w)+new*w; q=np.clip(q,0,255).astype(np.uint8)
b=cv2.resize(q,(1536,4096),interpolation=cv2.INTER_AREA); cv2.imwrite('board.png',b)

