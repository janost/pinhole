import os; HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
# Bakes the room's response to a pinhole at H. Light nodes make the hole's intensity fall with cos, as a flat hole does.
import bpy,sys,os,math,time
S=bpy.context.scene; V=bpy.context.view_layer; OUT=HERE+'out'; os.makedirs(OUT,exist_ok=True)
jobs=sys.argv[sys.argv.index('--')+1:]
H=(-.35,.02,1.55)
UB=[-99,-.39,-.08,.22,.53,99]; VB=[-99,-.30,-.04,.23,99]
S.cycles.device='CPU'; S.cycles.use_denoising=False; S.cycles.max_bounces=8; S.cycles.diffuse_bounces=7; S.cycles.glossy_bounces=3; S.cycles.use_adaptive_sampling=False
S.render.threads_mode='FIXED'; S.render.threads=13
S.cycles.caustics_reflective=False; S.cycles.caustics_refractive=False; S.cycles.sample_clamp_indirect=0
V.use_pass_diffuse_color=V.use_pass_diffuse_direct=V.use_pass_diffuse_indirect=V.use_pass_glossy_color=V.use_pass_glossy_direct=V.use_pass_glossy_indirect=V.use_pass_position=V.use_pass_normal=True
V.cycles.denoising_store_passes=True
S.use_nodes=True; T=S.node_tree
def comp(name,outs):
    T.nodes.clear(); rl=T.nodes.new('CompositorNodeRLayers'); fo=T.nodes.new('CompositorNodeOutputFile'); fo.base_path=OUT+'/'+name+'_'; fo.format.file_format='OPEN_EXR_MULTILAYER'; fo.format.color_depth='32'; fo.layer_slots.clear() if hasattr(fo.layer_slots,'clear') else None
    for nm,sock,dn in outs:
        fo.layer_slots.new(nm); src=rl.outputs[sock]
        if dn:
            d=T.nodes.new('CompositorNodeDenoise'); d.use_hdr=True; T.links.new(src,d.inputs['Image']); T.links.new(rl.outputs['Denoising Normal'],d.inputs['Normal']); T.links.new(rl.outputs['Denoising Albedo'],d.inputs['Albedo']); src=d.outputs[0]
        T.links.new(src,fo.inputs[nm])
    c=T.nodes.new('CompositorNodeComposite'); T.links.new(rl.outputs['Image'],c.inputs[0])
def light(kind,loc,cell=None):
    for o in [o for o in bpy.data.objects if o.type=='LIGHT']: bpy.data.objects.remove(o)
    l=bpy.data.lights.new('L',kind); o=bpy.data.objects.new('L',l); S.collection.objects.link(o); o.location=loc; l.energy=4*math.pi*math.pi  # radiance*area==1 => E = cos cos / d^2 (point light: I = energy/(4 pi^2))
    if kind=='AREA': l.shape='RECTANGLE'; l.size=.86; l.size_y=2.02; o.rotation_euler=(math.pi/2,0,0); l.energy=100; return
    l.shadow_soft_size=.004
    l.use_nodes=True; t=l.node_tree; e=t.nodes['Emission']; N=t.nodes.new; L=t.links.new
    tc=N('ShaderNodeTexCoord'); sx=N('ShaderNodeSeparateXYZ'); L(tc.outputs['Normal'],sx.inputs[0])
    def M(op,a,b=None):
        m=N('ShaderNodeMath'); m.operation=op
        for i,x in enumerate((a,b)):
            if x is None: continue
            if isinstance(x,(int,float)): m.inputs[i].default_value=x
            else: L(x,m.inputs[i])
        return m.outputs[0]
    y=M('MAXIMUM',sx.outputs['Y'],1e-4); out=y
    if cell:
        i,j=cell; u=M('DIVIDE',sx.outputs['X'],y); v=M('DIVIDE',sx.outputs['Z'],y)
        for q,lo,hi in((u,UB[i],UB[i+1]),(v,VB[j],VB[j+1])): out=M('MULTIPLY',out,M('MULTIPLY',M('GREATER_THAN',q,lo),M('LESS_THAN',q,hi)))
    L(out,e.inputs['Strength'])
def go(name,pct,spp,outs,seed=0):
    t=time.time(); comp(name,outs); S.render.resolution_percentage=pct; S.cycles.samples=spp; S.cycles.seed=seed; bpy.ops.render.render(); print('DONE',name,round(time.time()-t),flush=True)
for j in jobs:
    if j=='main': light('POINT',H); go('main',100,72,[('alb','DiffCol',False),('dir','DiffDir',False),('gd','GlossDir',True),('gc','GlossCol',False),('pos','Position',False),('nor','Normal',False)])
    elif j=='door': light('AREA',(-.35,.02,1.02)); go("door",50,40,[('dir','DiffDir',True)])
    elif j=='cells':
        for a in range(5):
            for b in range(4): light('POINT',H,(a,b)); go(f'cell{a}{b}',50,44,[('ind','DiffInd',True),('gi','GlossInd',True)],a*4+b)
    elif j=='taps':
        for a,x in enumerate((-1.7,-.35,1.0)):
            for b,z in enumerate((.75,1.55,2.3)): light('POINT',(x,.02,z)); go(f'tap{a}{b}',50,10,[('dir','DiffDir',False)])
    elif j=='pos':   # exact surface positions at pixel centres
        S.cycles.pixel_filter_type='BOX'; S.cycles.filter_width=.01; V.use_pass_diffuse_indirect=False
        light('POINT',H); go('pos',100,1,[('pos','Position',False)]); go('posh',50,1,[('pos','Position',False)])
    elif j=='test': light('POINT',H,(2,2)); go('test',20,16,[('dir','DiffDir',False),('ind','DiffInd',True)])
