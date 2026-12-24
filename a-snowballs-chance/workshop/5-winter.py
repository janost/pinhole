# The whole picture twice: as it is, and in winter. In winter there is snow on the ground and on top of everybody.
import cv2, numpy as np, glob
im=cv2.imread('src/hell4.png').astype(np.float32)/255; H,W=im.shape[:2]; rng=np.random.default_rng(5)
F=np.zeros((H,W),np.uint8)
for f in glob.glob('masks/*.png'): F|=cv2.imread(f,0)
G=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
lum=im@np.array([.1,.6,.3],np.float32); sat=im.max(2)-im.min(2); yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
# people who were not cut out: lighter or more colourful than the ground round them
base=G(lum,45); odd=((lum>base*1.35+.05)|(sat>G(sat,45)*1.7+.10)).astype(np.float32); odd=(G(odd,2.2)>.5).astype(np.uint8)*255; odd=cv2.morphologyEx(odd,cv2.MORPH_CLOSE,np.ones((7,7))); 
n,lab,st,_=cv2.connectedComponentsWithStats(odd); keep=np.zeros_like(odd)
big=np.isin(lab,np.where((st[:,4]>260)&(st[:,4]<60000))[0][1:]); keep[big]=255
people=np.where(yy>1050,np.maximum(F,keep),0).astype(np.uint8); people=cv2.morphologyEx(people,cv2.MORPH_CLOSE,np.ones((5,5)))
def noise(f,a=1.6):
    return cv2.resize(rng.normal(0,1,(int(H/f)+2,int(W/f/a)+2)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
def caps(m,depth):
    d=np.zeros(W,np.float32); out=np.zeros((H,W),np.float32); jag=depth*(1+.45*noise(9,1)[0]); 
    for y in range(H):
        on=m[y]>0; d=np.where(on,d+1,0); out[y]=np.where(on,np.clip(1.25-d/np.maximum(jag,3),0,1),0)
    return out
P=(people>0).astype(np.float32); soft=G(P,1.0)
# snow on the ground: drifts, blue hollows, a shadow under everybody
drift=noise(210)*.10+noise(70)*.07+noise(22,2.4)*.045+noise(7,2)*.02; relief=np.clip(.80+drift+.35*(G(lum,3)-G(lum,14)),.1,1.05)
shade=np.clip(G(np.roll(P,(16,14),(0,1)),13)*.62+G(P,5)*.25,0,.75); k=np.clip(relief-shade,.0,1.05)[...,None]
blue=np.array([.70,.52,.38],np.float32); white=np.array([.90,.915,.93],np.float32); snow=blue*(1-k)+white*k
cold=np.array([1.12,1.0,.88],np.float32); body=np.clip(im**.86*cold*1.06,0,1); body=body*.88+.02
c1=caps(people,15)*np.clip(G(P,2)*1.3,0,1); body=body*(1-c1[...,None])+np.array([.95,.95,.94],np.float32)*c1[...,None]
ground=snow*(1-soft[...,None])+body*soft[...,None]
# the lakes stay dark: ice with snow blown over it
ice=np.clip(1-((xx-1200)/620)**2-((yy-2330)/210)**2,0,1); ice=np.clip(ice*3,0,1)*np.clip((noise(60,3)*.5+noise(16,3)*.3+1.0),0,1); icecol=np.array([.52,.43,.36],np.float32)*(.8+.5*G(lum,2)[...,None]); mix=(ice*(1-soft)*.8)[...,None]; ground=ground*(1-mix)+icecol*mix
# the city: the fires are out, dusk behind it, snow on every roof and wall
c=im**.72; g=c@np.array([.1,.6,.3],np.float32); sky=np.array([.66,.60,.50],np.float32); t=np.clip(g*1.25+.10+.16*(1-yy/1000),0,1)[...,None]; dusk=np.array([.20,.155,.12],np.float32)*(1-t)+sky*t
dark=(G(g,2.5)<.24).astype(np.uint8)*255; dark=cv2.morphologyEx(dark,cv2.MORPH_OPEN,np.ones((5,5))); c2=caps(dark,13)*np.clip(G((dark>0).astype(np.float32),1.5)*1.4,0,1); land=np.clip((yy-560)/420,0,1)*np.clip(.62+.5*noise(26,3.5)+.3*noise(9,3),0,1)*(1-np.clip(G(sat,3)*2.2-.5,0,1)); c2=np.clip(np.maximum(c2,land*.86),0,1)
dusk=dusk*(1-c2[...,None])+np.array([.90,.88,.85],np.float32)*(.86+.14*np.clip(noise(30),-1,1))[...,None]*c2[...,None]
b=np.clip((yy-985-30*np.sin(xx/170))/70,0,1)[...,None]; out=dusk*(1-b)+ground*b; out=np.clip(out,0,1)
ap=cv2.imread('board.png').astype(np.float32)/255; ap=cv2.resize(ap,(W,4556),interpolation=cv2.INTER_CUBIC)[H:]; aw=np.clip(.80+noise(80)[:ap.shape[0]]*.10,0,1)[...,None]; aw=blue*(1-aw)+white*aw
full=lambda a,z:cv2.resize(np.vstack([a,z]),(768,2048),interpolation=cv2.INTER_AREA)
cv2.imwrite('flat.png',(full(im,ap)*255).astype(np.uint8)); cv2.imwrite('winter.png',(np.clip(full(out,aw),0,1)*255).astype(np.uint8))
