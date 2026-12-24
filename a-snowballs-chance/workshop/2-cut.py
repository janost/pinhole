import sys, json, numpy as np, cv2, onnxruntime as ort, os
so=ort.SessionOptions(); so.intra_op_num_threads=6
enc=ort.InferenceSession('models/mobile_sam_image_encoder.onnx',so,providers=['CPUExecutionProvider'])
dec=ort.InferenceSession('models/sam_mask_decoder_single.onnx',so,providers=['CPUExecutionProvider'])
im=cv2.imread('src/hell2.png'); H,W=im.shape[0]//2,im.shape[1]//2
g=(255*(np.arange(256)/255.)**(1/1.5)).astype(np.uint8)
def run(name,parts,extra=()):
    xs=[b for p in parts if 'b' in p for b in p['b'][0::2]]+[q[0] for p in parts for q in p.get('p',[])]
    ys=[b for p in parts if 'b' in p for b in p['b'][1::2]]+[q[1] for p in parts for q in p.get('p',[])]
    x0,x1,y0,y1=min(xs),max(xs),min(ys),max(ys); m=int(.12*max(x1-x0,y1-y0))+12
    X0,Y0,X1,Y1=max(0,x0-m),max(0,y0-m),min(W,x1+m),min(H,y1+m)
    c=im[Y0*2:Y1*2,X0*2:X1*2]; s=1024/max(c.shape[:2]); 
    r=cv2.resize(cv2.LUT(c,g),None,fx=s,fy=s,interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC)
    e=enc.run(None,{'input_image':r[:,:,::-1].astype(np.float32)})[0]; k=2*s
    tot=np.zeros((Y1-Y0,X1-X0),np.uint8); q=[]
    for p in parts:
        pc=[];pl=[]
        if 'b' in p:
            b=p['b']; pc+=[[b[0],b[1]],[b[2],b[3]]]; pl+=[2,3]
        for a in p.get('p',[]): pc.append(a); pl.append(1)
        for a in p.get('n',[]): pc.append(a); pl.append(0)
        if 'b' not in p: pc.append([X0,Y0]); pl.append(-1)
        co=np.array([[(x-X0)*k,(y-Y0)*k] for x,y in pc],np.float32)[None]; la=np.array(pl,np.float32)[None]
        o=dec.run(None,{'image_embeddings':e,'point_coords':co,'point_labels':la,'mask_input':np.zeros((1,1,256,256),np.float32),'has_mask_input':np.zeros(1,np.float32),'orig_im_size':np.array(r.shape[:2],np.float32)})
        if p.get('refine',1):
            o=dec.run(None,{'image_embeddings':e,'point_coords':co,'point_labels':la,'mask_input':o[2][:, :1],'has_mask_input':np.ones(1,np.float32),'orig_im_size':np.array(r.shape[:2],np.float32)})
        q.append(round(float(o[1][0,0]),2)); l=cv2.resize(o[0][0,0],(X1-X0,Y1-Y0),interpolation=cv2.INTER_AREA)
        a=(l>0).astype(np.uint8)*255
        if p.get('sub'): tot[a>0]=0
        else: tot|=a
    for op,poly in extra:
        cv2.fillPoly(tot,[np.array([[x-X0,y-Y0] for x,y in poly],np.int32)],255 if op=='+' else 0)
    # keep parts bigger than 1% and close pinholes
    n,lab,st,_=cv2.connectedComponentsWithStats(tot); 
    for i in range(1,n):
        if st[i,4]<.012*(tot>0).sum(): tot[lab==i]=0
    inv=cv2.bitwise_not(tot); n,lab,st,_=cv2.connectedComponentsWithStats(inv)
    for i in range(1,n):
        if st[i,4]<60: tot[lab==i]=255
    full=np.zeros((H,W),np.uint8); full[Y0:Y1,X0:X1]=tot; cv2.imwrite(f'masks/{name}.png',full)
    v=cv2.LUT(cv2.resize(c,(X1-X0,Y1-Y0),interpolation=cv2.INTER_AREA),g); mg=np.full_like(v,(200,0,200)); v=np.where(tot[...,None]>0,v,(v*.35+mg*.65).astype(np.uint8))
    cv2.imwrite(f'masks/v_{name}.jpg',v); print(name,(X0,Y0,X1,Y1),q,flush=True)
cast=json.load(open('figures.json')); want=sys.argv[1:]
for n,d in cast.items():
    if want and n not in want: continue
    run(n,d['parts'],d.get('extra',[]))
