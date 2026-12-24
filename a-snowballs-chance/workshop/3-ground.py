# the ground without the people: fill every cut-out, first coarse and then finer
import cv2, numpy as np, glob, onnxruntime as ort
im=cv2.imread('src/hell4.png'); H,W=im.shape[:2]
m=np.zeros((H,W),np.uint8)
for f in glob.glob('masks/*.png'): m|=cv2.imread(f,0)
P=lambda pts:cv2.fillPoly(m,[np.array(pts,np.int32)],255)
P([[325,2560],[520,2400],[520,3000],[400,3000],[320,2990]]); P([[820,2380],[1010,2440],[1120,2560],[1240,2700],[1180,3000],[1000,3090],[820,2960]])
P([[1130,2380],[1290,2390],[1280,2440],[1200,2480]]); P([[1120,2640],[1240,2700],[1230,2850],[1180,2830],[1110,2740]])
P([[1590,2740],[1709,2760],[1709,3420],[1600,3400],[1470,3400],[1300,3380],[1290,2950],[1600,2950]])
P([[0,2480],[90,2480],[100,3180],[60,3240],[0,3230]]); P([[80,3140],[300,3120],[250,3330],[100,3330],[0,3330],[0,3190],[60,3180]])
P([[410,3080],[700,3180],[950,3370],[930,3420],[760,3320],[560,3230],[410,3130]]); P([[960,3080],[1300,3100],[1290,3520],[1080,3470],[880,3480],[840,3420]])
P([[690,3380],[800,3400],[800,3480],[730,3600],[650,3560]]); P([[1100,3440],[1330,3430],[1320,3560],[1200,3520],[1090,3470]])
P([[830,3440],[1010,3430],[960,3520],[840,3560]]); P([[880,3730],[1060,3740],[1090,3970],[1060,4090],[880,4080]]); P([[1040,3850],[1140,3840],[1140,3930],[1040,3930]])
P([[1290,3740],[1380,3740],[1390,4000],[1330,4000]]); P([[960,2860],[1150,2960],[1140,3060],[980,3060]]); P([[735,2960],[800,2960],[810,3130],[740,3130]])
P([[1540,4020],[1709,3990],[1709,4150],[1500,4150]]); P([[0,3420],[80,3400],[120,3800],[60,4000],[0,4020]]); P([[190,3890],[430,3890],[430,3960],[190,3960]])
P([[1160,3700],[1200,3740],[1190,3860],[1110,3900],[1090,3780]]); P([[1300,3130],[1600,3130],[1690,3400],[1500,3560],[1290,3500]])
P([[560,2140],[640,2140],[690,2230],[640,2260],[560,2200]]); P([[330,1850],[700,1800],[1240,1800],[1240,2190],[520,2190],[380,2060],[420,1800]])
P([[100,1400],[320,1370],[320,1400],[180,1540],[90,1640],[70,1600]]); P([[570,1370],[640,1370],[640,1480],[570,1480]]); P([[680,1330],[740,1330],[740,1560],[690,1560]])
P([[300,1280],[540,1260],[600,1330],[520,1400],[300,1400]]); P([[1240,2060],[1420,2100],[1430,2150],[1300,2190],[1230,2150]]); P([[1120,2060],[1230,2060],[1240,2230],[1120,2230]])
P([[330,1880],[380,1900],[390,2010],[280,2010],[270,1960]]); P([[165,1760],[330,1800],[330,2000],[270,2010],[160,1980]])
P([[0,2200],[180,2200],[180,2290],[0,2290]]); P([[180,2180],[300,2080],[330,2000],[390,2000],[380,2230],[180,2240]])
P([[1080,1480],[1230,1480],[1230,1820],[1080,1800]]); P([[1560,2440],[1709,2400],[1709,2800],[1540,2800]])
P([[1330,2360],[1600,2360],[1600,2510],[1330,2510]])

K=np.zeros((H,W),np.uint8); Q=lambda pts:cv2.fillPoly(K,[np.array(pts,np.int32)],255)
# what stays of the ground below the battle; everything else is filled
Q([[0,1000],[1709,1000],[1709,1560],[1640,1600],[1300,1560],[1230,1450],[700,1300],[300,1250],[330,1400],[210,1420],[0,1400]])
Q([[840,2250],[1130,2250],[1130,2420],[840,2420]]); Q([[1130,2190],[1709,2190],[1709,2160],[1300,2150]]); Q([[1000,2440],[1709,2440],[1709,2380],[1000,2380]]); Q([[1540,2200],[1709,2200],[1709,2420],[1540,2420]])
Q([[1010,3040],[1160,3010],[1050,3110],[880,3150],[860,3120],[960,3090]])
Q([[250,3180],[480,3170],[470,3215],[300,3225]]); Q([[1000,3540],[1480,3560],[1490,3640],[1340,3720],[1240,3720],[1230,3620],[1100,3500]])
Q([[950,3740],[1080,3740],[1130,3800],[1100,3830],[930,3790]]); Q([[660,3900],[1000,3860],[1080,3900],[1000,3960],[900,3960],[860,3930],[700,3930]])
Q([[1380,3560],[1500,3560],[1500,3660],[1390,3660]]); Q([[1480,3480],[1640,3440],[1709,3440],[1709,3470],[1500,3470]])
K[:1000]=255; m[1000:][K[1000:]==0]=255
m=cv2.dilate(m,np.ones((13,13),np.uint8)); m[:1010]=0; cv2.imwrite('platemask.png',m)
A=400; im=cv2.copyMakeBorder(im,0,A,0,0,cv2.BORDER_REFLECT); m=cv2.copyMakeBorder(m,0,A,0,0,cv2.BORDER_CONSTANT,value=255); m[4100:]=255; H+=A
S=ort.InferenceSession('models/lama.onnx',providers=['CPUExecutionProvider'])
def lama(a,k):
    o=S.run(None,{'image':(a[:,:,::-1].astype(np.float32)/255).transpose(2,0,1)[None],'mask':(k>127).astype(np.float32)[None,None]})[0][0]
    return np.clip(o.transpose(1,2,0)[:,:,::-1],0,255)
def sweep(img,k,step=300):
    h,w=img.shape[:2]; acc=np.zeros((h,w,3),np.float64); wt=np.zeros((h,w,1)); win=np.outer(np.hanning(514)[1:-1],np.hanning(514)[1:-1])[...,None]+1e-3
    ys=sorted({min(y,max(0,h-512)) for y in range(0,h,step)}); xs=sorted({min(x,max(0,w-512)) for x in range(0,w,step)})
    for y in ys:
        for x in xs:
            a=img[y:y+512,x:x+512]; b=k[y:y+512,x:x+512]
            ph,pw=512-a.shape[0],512-a.shape[1]; a2=cv2.copyMakeBorder(a,0,ph,0,pw,cv2.BORDER_REFLECT); b2=cv2.copyMakeBorder(b,0,ph,0,pw,cv2.BORDER_REFLECT)
            if not b.any(): r=a2.astype(np.float64)
            else: r=lama(a2,b2)
            r=r[:a.shape[0],:a.shape[1]]; v=win[:a.shape[0],:a.shape[1]]; acc[y:y+512,x:x+512]+=r*v; wt[y:y+512,x:x+512]+=v
    return acc/wt
reg=im[900:]; mk=m[900:]
s=512/W; c=cv2.resize(reg,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); k=(cv2.resize(mk,(c.shape[1],c.shape[0]),interpolation=cv2.INTER_AREA)>20).astype(np.uint8)*255
f=sweep(c,k,256); f=np.where(k[...,None]>0,f,c)
big=cv2.resize(f.astype(np.float32),(W,reg.shape[0]),interpolation=cv2.INTER_CUBIC)
out=im.astype(np.float32).copy(); a=cv2.GaussianBlur(mk,(0,0),3)[...,None].astype(np.float32)/255; a=np.where(mk[...,None]>0,np.maximum(a,.5)*0+1,a)
out[900:]=reg*(1-a)+big*a; 
# the grain of the paint, taken from a bare piece of the ground, goes over what was filled
g0=im[3552:3660,1290:1498].astype(np.float32); hp=g0-cv2.GaussianBlur(g0,(0,0),9); hp=hp.mean(2); hp-=hp.mean()
rng=np.random.default_rng(3); T=np.zeros((H,W),np.float32); n=np.zeros((H,W),np.float32)+1e-3; wy=np.hanning(110)[1:-1]; wx=np.hanning(210)[1:-1]; ww=np.sqrt(np.outer(wy,wx)).astype(np.float32)
for y in range(900,H-20,40):
    for x in range(-104,W,80):
        p=hp[::rng.choice([1,-1]),::rng.choice([1,-1])]; dx=int(rng.integers(-30,30)); X=x+dx; a0=max(0,X); a1=min(W,X+208); b1=min(H,y+108)
        if a1<=a0: continue
        T[y:b1,a0:a1]+=(p*ww)[:b1-y,a0-X:a1-X]; n[y:b1,a0:a1]+=(ww*ww)[:b1-y,a0-X:a1-X]
T/=np.sqrt(n); lum=out.mean(2); big_noise=cv2.resize(rng.normal(0,1,(H//160+2,W//160+2)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC); mid=cv2.resize(rng.normal(0,1,(H//24+2,W//40+2)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
am=np.zeros((H,W),np.float32); am[900:]=a[...,0]; 
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
blob=lambda cx,cy,rx,ry:np.exp(-((xx-cx)/rx)**2-((yy-cy)/ry)**2)
wav=lambda f,s:cv2.resize(rng.normal(0,1,(int(H/f)+2,int(W/(f*s))+2)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
am=np.maximum(am,np.clip((yy-2440)/50,0,1)); am=np.maximum(am,np.clip((yy-2150)/60,0,1)*.0)
dark=.55*blob(250,2650,520,420)+.4*blob(900,2150,900,240)+.35*blob(1500,3100,420,260)+.45*blob(250,3650,420,330)+.25*blob(1000,2750,380,200)
hill=1/(1+np.exp(np.clip((2470+60*np.sin(xx/310+.6)-28*np.cos(xx/120)-yy)/7,-50,50))); ice=1-hill
q=1+am*(T/70*1.2+wav(300,1.5)*.11+wav(90,2.)*.075+wav(26,2.5)*.05+wav(9,3.)*.025); q*=1-am*np.clip(dark+wav(200,1.6)*.05,0,.8)
warm=wav(240,1.4)*.06*am; out*=np.dstack([q*(1-warm*1.6),q*(1-warm*.4),q*(1+warm)])
e=am*np.exp(-((yy-(2470+60*np.sin(xx/310+.6)-28*np.cos(xx/120)))/26)**2); sel=(yy<2470+60*np.sin(xx/310+.6)-28*np.cos(xx/120)); out*=(1-e*np.where(sel,.45,-.18))[...,None]
cv2.imwrite('plate0.png',np.clip(out,0,255).astype(np.uint8)); print(out.shape)
