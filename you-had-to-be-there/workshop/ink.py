# How much ink is on every spot of the two scans, with the colour of the paper taken out.
import numpy as np
from PIL import Image
from scipy import ndimage as nd
Image.MAX_IMAGE_PIXELS=None
for f in ('north','south'):
    im=np.asarray(Image.open(f'src/{f}.jpg').convert('RGB')).astype(np.float32)
    g=im.mean(2)
    # paper level: local high percentile on a small copy
    s=np.asarray(Image.fromarray(g.astype(np.uint8)).resize((g.shape[1]//8,g.shape[0]//8),Image.BOX)).astype(np.float32)
    p=nd.gaussian_filter(nd.maximum_filter(s,15),12)
    p=np.asarray(Image.fromarray(p).resize((g.shape[1],g.shape[0]),Image.BICUBIC))
    r=1-g/p
    print(f,np.percentile(r,[1,50,80,90,95,99]))
    ink=np.clip((r-.18)/(.62-.18),0,1)
    np.save(f'{f}_ink.npy',(ink*255).astype(np.uint8))
