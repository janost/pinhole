# Packs the first half of InceptionV1 into weights.bin: 8 bits per weight, one scale and one bias per output channel.
# export-weights.py <inception5h state dict, .pth> <weights.bin>
# Float32 block first (scales then biases, layer by layer), then the int8 weights as [out][in][y][x].
import torch,numpy as np,sys
R=torch.load(sys.argv[1],weights_only=True); n=lambda a:(R[a+'_pre_relu_conv.weight'].numpy(),R[a+'_pre_relu_conv.bias'].numpy())
def cat(*a): w,b=zip(*map(n,a)); return np.concatenate(w),np.concatenate(b)
L=[n('conv2d0'),n('conv2d1'),n('conv2d2')]
for m in ('mixed3a','mixed3b'): L+=[n(m+'_1x1'),cat(m+'_3x3_bottleneck',m+'_5x5_bottleneck'),n(m+'_3x3'),n(m+'_5x5'),n(m+'_pool_reduce')]
L+=[cat('mixed4a_3x3_bottleneck','mixed4a_5x5_bottleneck'),n('mixed4a_1x1'),n('mixed4a_3x3'),n('mixed4a_5x5')]
f,i=[],[]
for w,b in L:
    s=np.abs(w).max((1,2,3))/127; f+=[s,b]; i.append(np.round(w/s[:,None,None,None]).astype(np.int8).ravel()); print(w.shape)
open(sys.argv[2],'wb').write(np.concatenate(f).astype('<f4').tobytes()+np.concatenate(i).tobytes())
