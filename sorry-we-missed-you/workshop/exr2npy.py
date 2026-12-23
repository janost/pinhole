import os; HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
import OpenImageIO as oiio,sys,numpy as np,glob,os
for f in glob.glob(HERE+'out/*_0001.exr'):
    n=f.replace('_0001.exr','.npz')
    if os.path.exists(n) and os.path.getmtime(n)>os.path.getmtime(f): continue
    i=oiio.ImageInput.open(f); s=i.spec(); a=np.asarray(i.read_image('float')).reshape(s.height,s.width,-1); d={}
    for k,c in enumerate(s.channelnames):
        l,ch=c.rsplit('.',1); d.setdefault(l,{})[ch]=a[...,k]
    out={}
    for l,c in d.items(): out[l]=np.stack([c[x] for x in(('R','G','B') if 'R' in c else ('X','Y','Z'))],-1).astype('f4')
    np.savez(n,**out); print(n,{k:v.shape for k,v in out.items()})
