import os; HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix, noise
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
W,D,H=4.8,5.2,2.75
X0,X1=-2.4,2.4
col=S.collection

def link(o): col.objects.link(o); return o
def mesh(name,verts,faces,mat=None,smooth=False):
    m=bpy.data.meshes.new(name); m.from_pydata(verts,[],faces); m.validate(); m.update()
    o=link(bpy.data.objects.new(name,m))
    if mat: m.materials.append(mat)
    if smooth:
        for p in m.polygons: p.use_smooth=True
    return o
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
def apply(o):
    active(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
def box(name,x0,x1,y0,y1,z0,z1,mat=None,bev=0.0,seg=3):
    v=[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]
    f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    o=mesh(name,v,f,mat)
    if bev:
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='NONE'
        apply(o)
        for p in o.data.polygons: p.use_smooth=True
        n=o.modifiers.new('wn','WEIGHTED_NORMAL'); n.keep_sharp=True
    return o
def lathe(name,prof,seg=48,mat=None,loc=(0,0,0)):
    v=[];f=[]
    n=len(prof)
    for i in range(seg):
        a=2*math.pi*i/seg
        for r,z in prof: v.append((r*math.cos(a)+loc[0],r*math.sin(a)+loc[1],z+loc[2]))
    for i in range(seg):
        j=(i+1)%seg
        for k in range(n-1): f.append((i*n+k,j*n+k,j*n+k+1,i*n+k+1))
    return mesh(name,v,f,mat,True)
def tube(name,pts,r,mat=None,cyclic=False,seg=10,poly=True):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=seg//2; c.use_fill_caps=True
    s=c.splines.new('POLY' if poly else 'NURBS'); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(*q,1)
    s.use_cyclic_u=cyclic
    if not poly: s.order_u=3; s.use_endpoint_u=True; s.resolution_u=8
    o=link(bpy.data.objects.new(name,c))
    if mat: c.materials.append(mat)
    return o

# ---------- materials ----------
def mat(name,color,rough=.6,bump=None,spec=.5,metal=0,color2=None,cscale=4,cdetail=6,cmix=(.35,.65)):
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough
    b.inputs['Specular IOR Level'].default_value=spec; b.inputs['Metallic'].default_value=metal
    tc=t.nodes.new('ShaderNodeTexCoord')
    if color2:
        n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=cscale; n.inputs['Detail'].default_value=cdetail
        t.links.new(tc.outputs['Object'],n.inputs['Vector'])
        r=t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=cmix[0]; r.color_ramp.elements[1].position=cmix[1]
        r.color_ramp.elements[0].color=(*color,1); r.color_ramp.elements[1].color=(*color2,1)
        t.links.new(n.outputs['Fac'],r.inputs['Fac']); t.links.new(r.outputs['Color'],b.inputs['Base Color'])
    if bump:
        for (sc,st,dist) in bump:
            n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=sc; n.inputs['Detail'].default_value=8
            t.links.new(tc.outputs['Object'],n.inputs['Vector'])
            bp=t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=st; bp.inputs['Distance'].default_value=dist
            if b.inputs['Normal'].links: t.links.new(b.inputs['Normal'].links[0].from_socket,bp.inputs['Normal'])
            t.links.new(n.outputs['Fac'],bp.inputs['Height']); t.links.new(bp.outputs['Normal'],b.inputs['Normal'])
    return m
wall=mat('wall',(.80,.775,.73),.85,[(3,.35,.02),(45,.25,.003)],color2=(.74,.715,.67),cscale=1.3,cdetail=9)
ceil=mat('ceil',(.84,.82,.78),.9,[(4,.25,.015),(60,.2,.002)],color2=(.78,.75,.70),cscale=.9)
trim=mat('trim',(.80,.78,.74),.4,[(30,.08,.002)])
linen=mat('linen',(.83,.82,.80),.9,[(420,.25,.0006)],spec=.2)
sheet=mat('sheet',(.80,.79,.78),.9,[(420,.2,.0006)],spec=.2)
pillowm=mat('pillow',(.84,.83,.80),.9,[(420,.25,.0006)],spec=.2)
iron=mat('iron',(.045,.045,.05),.38,[(80,.15,.001)])
brass=mat('brass',(.75,.5,.2),.28,metal=1)
paper=mat('paper',(.86,.84,.79),.85,[(9,.2,.004)],spec=.2)
ceramic=mat('ceramic',(.10,.24,.30),.12,color2=(.16,.34,.38),cscale=9)
shade=mat('shade',(.80,.72,.58),.9,[(300,.3,.0008)],spec=.1)
yellow=mat('yellow',(.86,.50,.05),.42,[(18,.15,.004)])
rubber=mat('rubber',(.10,.22,.13),.16,[(12,.05,.003)])
sole=mat('sole',(.62,.55,.42),.6)
sock=mat('sock',(.55,.10,.08),.95)
leafm=mat('leaf',(.05,.15,.05),.22,color2=(.10,.22,.07),cscale=7)
stemm=mat('stem',(.20,.15,.09),.7)
terra=mat('terra',(.52,.24,.13),.8,color2=(.60,.33,.21),cscale=8)
soil=mat('soil',(.05,.035,.025),1)
curt=mat('curtain',(.30,.33,.36),.95,[(260,.3,.001)],spec=.1)
walnut=mat('walnut',(.20,.105,.055),.35,color2=(.30,.17,.09),cscale=5)
rugm=mat('rug',(.36,.14,.11),1,[(150,.8,.006)],spec=.05,color2=(.43,.20,.16),cscale=14)
black=mat('black',(.02,.02,.02),.5)
white=mat('white',(.8,.8,.78),.25)

def wood_floor():
    m=bpy.data.materials.new('floor'); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']; N=t.nodes.new; L=t.links.new
    tc=N('ShaderNodeTexCoord'); at=N('ShaderNodeAttribute'); at.attribute_name='rnd'
    mp=N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(9,.8,9)
    ad=N('ShaderNodeVectorMath'); ad.operation='ADD'
    sc=N('ShaderNodeVectorMath'); sc.operation='SCALE'; sc.inputs['Scale'].default_value=17
    L(at.outputs['Color'],sc.inputs[0]); L(tc.outputs['Object'],ad.inputs[0]); L(sc.outputs[0],ad.inputs[1]); L(ad.outputs[0],mp.inputs['Vector'])
    n=N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=3; n.inputs['Detail'].default_value=10; n.inputs['Distortion'].default_value=1.2; L(mp.outputs[0],n.inputs['Vector'])
    r=N('ShaderNodeValToRGB'); e=r.color_ramp.elements; e[0].position=.3; e[0].color=(.20,.105,.05,1); e[1].position=.72; e[1].color=(.44,.27,.145,1); L(n.outputs['Fac'],r.inputs['Fac'])
    hs=N('ShaderNodeHueSaturation'); L(r.outputs[0],hs.inputs['Color'])
    mr=N('ShaderNodeMapRange'); mr.inputs['To Min'].default_value=.62; mr.inputs['To Max'].default_value=1.25; L(at.outputs['Fac'],mr.inputs['Value']); L(mr.outputs[0],hs.inputs['Value'])
    L(hs.outputs[0],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=.3
    bp=N('ShaderNodeBump'); bp.inputs['Strength'].default_value=.15; bp.inputs['Distance'].default_value=.002; L(n.outputs['Fac'],bp.inputs['Height']); L(bp.outputs[0],b.inputs['Normal'])
    return m
floorm=wood_floor()

# ---------- shell ----------
def quad(name,a,b,c,d,m): return mesh(name,[a,b,c,d],[(0,1,2,3)],m)
quad('back',(X0,D,0),(X1,D,0),(X1,D,H),(X0,D,H),wall)
quad('left',(X0,0,0),(X0,D,0),(X0,D,H),(X0,0,H),wall)
quad('right',(X1,0,0),(X1,D,0),(X1,D,H),(X1,0,H),wall)
quad('front',(X0,0,0),(X1,0,0),(X1,0,H),(X0,0,H),wall)
quad('ceil',(X0,0,H),(X1,0,H),(X1,D,H),(X0,D,H),ceil)
quad('sub',(X0,0,-.012),(X1,0,-.012),(X1,D,-.012),(X0,D,-.012),black)
# floorboards
vs=[];fs=[];rn=[]
x=X0; bw=.145
while x<X1:
    y=-random.random()*2
    while y<D:
        l=1.6+random.random()*1.3; g=.0015; b=.002
        x0,x1,y0,y1=x+g,min(x+bw-g,X1),max(y+g,0),min(y+l-g,D)
        if y1>y0:
            i=len(vs); dz=random.uniform(-.0006,.0006)
            vs+= [(x0+b,y0+b,dz),(x1-b,y0+b,dz),(x1-b,y1-b,dz),(x0+b,y1-b,dz),(x0,y0,-b),(x1,y0,-b),(x1,y1,-b),(x0,y1,-b),(x0,y0,-.014),(x1,y0,-.014),(x1,y1,-.014),(x0,y1,-.014)]
            q=random.random()
            for a in ((0,1,2,3),(4,5,1,0),(5,6,2,1),(6,7,3,2),(7,4,0,3),(8,9,5,4),(9,10,6,5),(10,11,7,6),(11,8,4,7)): fs.append(tuple(i+k for k in a)); rn.append(q)
        y+=l
    x+=bw
o=mesh('floor',vs,fs,floorm)
ca=o.data.color_attributes.new('rnd','FLOAT_COLOR','CORNER')
for p in o.data.polygons:
    for li in p.loop_indices: q=rn[p.index]; ca.data[li].color=(q,(q*7.3)%1,(q*3.7)%1,1)
# skirting and coving, as profiles extruded round three walls
def prof_run(name,prof,m):
    path=[(X0,0),(X0,D),(X1,D),(X1,0)]; ins=[(1,0),(1,-1),(-1,-1),(-1,0)]
    v=[];f=[];n=len(prof)
    for (px,py),(ix,iy) in zip(path,ins):
        for d,z in prof: v.append((px+ix*d,py+iy*d,z))
    for i in range(3):
        for k in range(n-1): f.append((i*n+k,(i+1)*n+k,(i+1)*n+k+1,i*n+k+1))
    return mesh(name,v,f,m)
prof_run('skirt',[(.018,0),(.018,.13),(.013,.145),(.013,.155),(.006,.165),(0,.17)],trim)
prof_run('cove',[(0,H-.11),(.012,H-.105),(.016,H-.09)]+[(.016+.075*(1-math.cos(a)),H-.09+.075*math.sin(a)) for a in [i*math.pi/2/8 for i in range(9)]]+[(.10,H-.008),(.10,H)],trim)

# ---------- bed ----------
BX0,BX1,BY0,BY1=-1.30,.34,2.95,5.02
BC=(BX0+BX1)/2
matt=box('mattress',BX0+.04,BX1-.04,BY0+.04,BY1-.03,.30,.55,sheet,.06,6)
box('base',BX0+.05,BX1-.05,BY0+.06,BY1-.04,.20,.30,black,.01)
def bedend(y,h,arch):
    for sx in (BX0,BX1):
        tube('post',[(sx,y,0),(sx,y,h)],.021,iron)
        lathe('knob',[(0,.0),(.018,.002),(.022,.012),(.014,.02),(.027,.035),(.033,.055),(.027,.075),(0,.088)],24,brass,(sx,y,h))
    n=24; top=[(BX0+(BX1-BX0)*i/n,y,h-.06+arch*math.sin(math.pi*i/n)) for i in range(n+1)]
    tube('arch',top,.014,iron); tube('rail',[(BX0,y,.36),(BX1,y,.36)],.012,iron); tube('rail2',[(BX0,y,h-.20),(BX1,y,h-.20)],.009,iron)
    for i in range(1,12):
        t=i/12; xx=BX0+(BX1-BX0)*t; tube('bar',[(xx,y,.36),(xx,y,h-.06+arch*math.sin(math.pi*t))],.0075,iron)
        if i%2==0: lathe('bead',[(0,-.014),(.012,-.008),(.015,0),(.012,.008),(0,.014)],12,brass,(xx,y,h-.20))
bedend(BY1+.02,1.12,.16); bedend(BY0-.01,.62,.07)
for sx in(BX0,BX1): tube('side',[(sx,BY0,.30),(sx,BY1,.30)],.016,iron)

def collider(o,th=.006,fr=20):
    c=o.modifiers.new('col','COLLISION'); o.collision.thickness_outer=th; o.collision.cloth_friction=fr
for o in list(bpy.data.objects):
    if o.type=='MESH' and o.name.startswith('mattress'): collider(o)
fc=box('floorcol',X0,X1,0,D,-.1,0); collider(fc)
simcol=[]
def cloth(o,frames,mass=.3,tens=15,shear=10,bend=.5,pressure=None,selfc=True,quality=5,shrink=0,air=1.0):
    m=o.modifiers.new('cloth','CLOTH'); s=m.settings; s.quality=quality; s.mass=mass; s.air_damping=air
    s.tension_stiffness=tens; s.compression_stiffness=tens; s.shear_stiffness=shear; s.bending_stiffness=bend; s.shrink_min=shrink
    if pressure: s.use_pressure=True; s.uniform_pressure_force=pressure
    c=m.collision_settings; c.distance_min=.006; c.use_self_collision=selfc; c.self_distance_min=.006; c.collision_quality=2; c.self_friction=8
    m.point_cache.frame_start=1; m.point_cache.frame_end=frames
def run(frames):
    import time; t0=time.time()
    S.frame_start=1; S.frame_end=frames
    for f in range(1,frames+1): S.frame_set(f)
    print('SIM',frames,round(time.time()-t0),flush=True)
def freeze(o,keep=()):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); 
    o.modifiers.clear(); o.data=me
# pillows
def pillow(name,cx,cy,cz,rx,rz,w=.70,d=.46):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); 
    bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=20,use_grid_fill=True)
    for v in bm.verts:
        # thin at the rim, slightly pinched corners
        ex=1-abs(v.co.x*2)**6; ey=1-abs(v.co.y*2)**6
        v.co=Vector((v.co.x*w*(1-.05*(1-abs(v.co.y*2)**2)),v.co.y*d*(1-.05*(1-abs(v.co.x*2)**2)),v.co.z*.05))
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new(name,me)); me.materials.append(pillowm)
    o.matrix_world=Matrix.Translation((cx,cy,cz))@Matrix.Rotation(rz,4,'Z')@Matrix.Rotation(rx,4,'X'); active(o); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    for p in me.polygons: p.use_smooth=True
    return o
hb=box('hbcol',BX0,BX1,BY1-.005,BY1+.05,.4,1.3); collider(hb)
p1=pillow('pillowL',BC-.38,BY1-.34,.80,.62,.05); p2=pillow('pillowR',BC+.40,BY1-.40,.76,.30,-.16)
for p in(p1,p2): cloth(p,55,mass=.35,tens=20,shear=12,bend=.25,pressure=2.6,selfc=False,shrink=-.03)
run(55); 
for p in(p1,p2):
    freeze(p); collider(p,.01)
# duvet: a flat grid folded back at one corner, dropped on the mattress and pillows
nx,ny=112,108; dw,dl=2.15,1.95; vs=[];fs=[]
for j in range(ny+1):
    for i in range(nx+1):
        u,v=i/nx,j/ny; px=(u-.5)*dw; py=v*dl
        # the near side of the top edge is thrown back towards the foot, diagonally
        zz=.72+.05*noise.noise(Vector((u*4,v*4,1)))+.03*noise.noise(Vector((u*11,v*11,5)))
        line=1.16+ (0.5-u)*.75
        if py>line:
            e=py-line; py=line-e*.96; px-=e*.10; zz+=.09+.12*min(1,e*4)
        vs.append((BC+px+.02,BY0-.02+py,zz))
for j in range(ny):
    for i in range(nx): a=j*(nx+1)+i; fs.append((a,a+1,a+nx+2,a+nx+1))
duv=mesh('duvet',vs,fs,linen,True)
fbc=box('footcol',BX0-.02,BX1+.02,BY0-.03,BY0-.005,.2,.60); collider(fbc)
cloth(duv,70,mass=.5,tens=9,shear=5,bend=.9,selfc=True,quality=6,shrink=-.17,air=2)
run(70); freeze(duv)
so=duv.modifiers.new('s','SOLIDIFY'); so.thickness=.040; so.offset=1; 
ss=duv.modifiers.new('ss','SUBSURF'); ss.levels=1; ss.render_levels=1
tx=bpy.data.textures.new('puff','CLOUDS'); tx.noise_scale=.16
dm=duv.modifiers.new('d','DISPLACE'); dm.texture=tx; dm.strength=.018; dm.texture_coords='GLOBAL'
for n in('hbcol','footcol'): bpy.data.objects.remove(bpy.data.objects[n])

# ---------- chair with yellow raincoat ----------
CX,CY=1.62,4.35; cr=-.45
def R(x,y,z): c,s=math.cos(cr),math.sin(cr); return (CX+x*c-y*s,CY+x*s+y*c,z)
def bar3(name,a,b,r,m=walnut): return tube(name,[R(*a),R(*b)],r,m)
seat=[]
sv=[];sf=[]
bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); me=bpy.data.meshes.new('seat'); bm.to_mesh(me); bm.free(); so=link(bpy.data.objects.new('seat',me)); me.materials.append(walnut)
so.scale=(.43,.42,.035); so.location=(CX,CY,.445); so.rotation_euler=(0,0,cr); active(so); bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
b=so.modifiers.new('b','BEVEL'); b.width=.014; b.segments=4
for sx in(-1,1):
    bar3('fl',(sx*.18,-.17,.43),(sx*.205,-.195,0),.017); bar3('bl',(sx*.17,.18,.43),(sx*.20,.235,0),.017)
    bar3('bp',(sx*.18,.185,.44),(sx*.19,.27,.93),.015)
    bar3('st',(sx*.195,-.185,.2),(sx*.19,.205,.22),.010)
bar3('st2',(-.19,.01,.21),(.19,.01,.21),.010)
n=10; tube('crest',[R(-.215+.43*i/n,.27+.03*math.sin(math.pi*i/n),.93) for i in range(n+1)],.026,walnut)
for i in range(1,5): t=i/5; bar3('sp',(-.18+.36*t,.19,.45),(-.19+.38*t,.275+.02*math.sin(math.pi*t),.92),.008)
crest=bpy.data.objects['crest']
def tomesh(o):
    active(o); bpy.ops.object.convert(target='MESH'); return bpy.context.view_layer.objects.active
for o in list(bpy.data.objects):
    if o.name.startswith(('crest','bp','sp')) and o.type=='CURVE': collider(tomesh(o),.008,40)
apply(so); collider(so,.008,40)
# mustard blanket over the chair back
cv=[];cf=[];gx=40;gy=120
for j in range(gy+1):
    for i in range(gx+1):
        x=(i/gx-.5)*.50; y=(j/gy-.5)*1.30; cv.append(R(x+.03+.02*math.sin(y*5),.275+y*.98+.10,1.0+.012*noise.noise(Vector((x*7,y*7,2)))-.35*max(0,abs(y)-.12)))
for j in range(gy):
    for i in range(gx): q=j*(gx+1)+i; cf.append((q,q+1,q+gx+2,q+gx+1))
coat=mesh('blanket',cv,cf,mat('knit',(.50,.52,.50),1,[(90,.6,.004)],spec=.05,color2=(.42,.45,.44),cscale=60),True)
cloth(coat,70,mass=.5,tens=14,shear=7,bend=1.2,selfc=True,quality=6,air=1.5); run(70); freeze(coat)
s1=coat.modifiers.new('s','SOLIDIFY'); s1.thickness=.010; s2=coat.modifiers.new('ss','SUBSURF'); s2.levels=1; s2.render_levels=1
# yellow raincoat hanging from a hook on the back wall
RX,RY,RT=1.93,D-.015,1.86
def sm(a,b,x): x=min(1,max(0,(x-a)/(b-a))); return x*x*(3-2*x)
v=[];f=[];n=150;m=90
for j in range(m+1):
    t=j/m; z=RT-.05-1.02*t
    wx=.05+.150*sm(0,.13,t)+.055*t; wy=.035+.045*sm(0,.2,t)+.02*t; fo=.015+.16*t**.8
    for i in range(n):
        a=2*math.pi*i/n; k=math.sin(a*7+1.3*math.sin(t*2.2)+.8*noise.noise(Vector((math.cos(a)*2,math.sin(a)*2,t*3))))
        rr=1+fo*k*.75+.05*noise.noise(Vector((math.cos(a)*3,math.sin(a)*3,t*6)))
        cx=math.copysign(abs(math.cos(a))**.8,math.cos(a)); v.append((RX+.012*math.sin(t*4)+wx*rr*cx,RY-.09+wy*rr*math.sin(a),z+.012*k*t))
for j in range(m):
    for i in range(n): k=(i+1)%n; f.append((j*n+i,(j+1)*n+i,(j+1)*n+k,j*n+k))
mesh('coatbody',v,f,yellow,True)
for sx in(-1,1):
    v=[];f=[];n=48;m=60
    for j in range(m+1):
        t=j/m; r=.062-.012*t; x=RX+sx*(.135+.115*sm(0,.35,t)+.012*math.sin(t*5)); y=RY-.10-.035*math.sin(t*2.4); z=RT-.13-.62*t
        for i in range(n):
            a=2*math.pi*i/n; w=1+.13*math.sin(t*34+math.cos(a+sx)*2.2)*sm(.02,.3,t)*(.5+.5*math.sin(t*7+a)); v.append((x+r*w*math.cos(a),y+r*w*.72*math.sin(a),z+.01*math.sin(a*2+t*9)))
    for j in range(m):
        for i in range(n): k=(i+1)%n; f.append((j*n+i,(j+1)*n+i,(j+1)*n+k,j*n+k))
    f.append(tuple(range(n))); o=mesh('sleeve',v,f,yellow,True)
v=[];f=[];n=64;m=30   # the hood, slumped
for j in range(m+1):
    t=j/m; b=math.pi*t
    for i in range(n):
        a=2*math.pi*i/n; w=1+.10*math.sin(a*5+t*6)*math.sin(b); v.append((RX+.105*math.sin(b)**.7*w*math.cos(a),RY-.115+.075*math.sin(b)**.7*w*math.sin(a)-.02*math.sin(b),RT-.085+.075*math.cos(b)-.02*math.cos(a*2)*math.sin(b)))
for j in range(m):
    for i in range(n): k=(i+1)%n; f.append((j*n+i,(j+1)*n+i,(j+1)*n+k,j*n+k))
mesh('hood',v,f,yellow,True)
tube('placket',[(RX+.02+.01*math.sin(t*4),RY-.175-.018*sm(0,.2,t)-.035*t,RT-.2-.80*t) for t in[i/20 for i in range(21)]],.004,mat('dk',(.45,.24,.02),.6))
for i in range(4):
    t=.05+i*.24; tube('toggle',[(RX-.015+.01*math.sin(t*4),RY-.185-.018*sm(0,.2,t)-.035*t,RT-.2-.80*t),(RX+.05+.01*math.sin(t*4),RY-.183-.018*sm(0,.2,t)-.035*t,RT-.2-.80*t)],.007,walnut)
tube('hook',[(RX,RY+.01,RT),(RX,RY-.06,RT-.005),(RX,RY-.085,RT+.025)],.007,brass,poly=False)
lathe('hookp',[(0,0),(.02,0),(.02,.01),(0,.01)],20,brass,(RX,RY,RT)).matrix_world=Matrix.Translation((RX,RY,RT))@Matrix.Rotation(math.pi/2,4,'X')@Matrix.Translation((-RX,-RY,-RT))

# ---------- night table ----------
TX,TY=.80,4.93
lathe('ttop',[(0,.565),(.20,.565),(.212,.572),(.212,.585),(.20,.592),(0,.592)],64,walnut,(TX,TY,0))
lathe('tstem',[(.014,.57),(.03,.55),(.02,.48),(.017,.36),(.03,.27),(.034,.22),(.02,.17),(.03,.14),(.03,.10),(0,.10)],32,walnut,(TX,TY,0))
for k in range(3):
    a=k*2.094+.5; tube('tleg',[(TX+math.cos(a)*r,TY+math.sin(a)*r,z) for r,z in((.02,.15),(.08,.13),(.14,.07),(.19,.02),(.21,.012))],.012,walnut,poly=False)
LX,LY,LZ=TX+.05,TY+.05,.592
lathe('lampb',[(0,0),(.055,0),(.06,.008),(.045,.02),(.05,.035),(.078,.075),(.085,.11),(.07,.155),(.035,.185),(.018,.20),(.016,.225),(0,.225)],48,ceramic,(LX,LY,LZ))
tube('lamprod',[(LX,LY,LZ+.2),(LX,LY,LZ+.40)],.005,brass)
lathe('lamps',[(.145,.235),(.095,.42),(.0935,.42),(.1435,.235),(.145,.235)],64,shade,(LX,LY,LZ))
def book(x,y,z,w,d,h,rot,c):
    m=mat('bk'+str(random.random()),c,.7,[(200,.2,.0005)]); pg=mat('pg',(.75,.70,.58),.95)
    M=Matrix.Translation((x,y,z))@Matrix.Rotation(rot,4,'Z')
    for (a,mm) in(((-w/2,w/2,-d/2,d/2,0,.0025),m),((-w/2,w/2,-d/2,d/2,h-.0025,h),m),((-w/2,-w/2+.003,-d/2,d/2,0,h),m),((-w/2+.003,w/2-.004,-d/2+.004,d/2-.004,.0025,h-.0025),pg)):
        o=box('book',*a,mm); o.matrix_world=M
book(TX-.09,TY-.06,.592,.13,.195,.028,.3,(.42,.08,.07)); book(TX-.085,TY-.055,.620,.125,.19,.018,.12,(.10,.19,.33)); book(TX-.095,TY-.06,.638,.12,.18,.022,.5,(.75,.62,.32))
# mug
MX,MY=TX+.09,TY-.12
lathe('mug',[(0,.004),(.034,.004),(.038,.01),(.039,.085),(.041,.088),(.0385,.088),(.036,.012),(0,.010)],40,white,(MX,MY,.592))
tube('mugh',[(MX+.036+.026*math.sin(a),MY,.592+.048-.026*math.cos(a)) for a in [i*math.pi/10 for i in range(11)]],.0045,white)

# ---------- paper lantern ----------
GX,GY,GZ,GR=-.80,2.75,2.02,.255
pf=[]; n=220
for i in range(n+1):
    a=-math.pi/2+math.pi*i/n; k=(i/n*26)%1; r=GR*(1-.016*(1-abs(2*k-1))**2.2)
    if abs(math.cos(a))*GR<.05: continue
    pf.append((r*math.cos(a),r*math.sin(a)*.94))
gl=lathe('globe',pf,96,paper,(GX,GY,GZ))
for v in gl.data.vertices:
    q=noise.noise(v.co*7); v.co+=(v.co-Vector((GX,GY,GZ)))*q*.012
tube('gcord',[(GX,GY,GZ+GR*.92),(GX,GY,H)],.003,black); lathe('rose',[(0,H-.03),(.03,H-.03),(.05,H-.01),(.052,H),(0,H)],32,white,(GX,GY,0))

# ---------- curtains on the left wall ----------
def curtain(y0,y1,seed):
    ny,nz=170,46; v=[];f=[]
    for j in range(nz+1):
        z=.06+(2.34)*j/nz; t=j/nz
        for i in range(ny+1):
            s=i/ny; y=y0+(y1-y0)*s
            ph=s*2*math.pi*8.5+1.2*noise.noise(Vector((s*5,seed,t*.7)))*2
            amp=.042*(.75+.5*noise.noise(Vector((s*6,seed+3,t*1.5))))*(1.12-.35*t)
            v.append((X0+.10+amp*math.sin(ph)+.012*noise.noise(Vector((s*22,t*3,seed))),y+amp*.45*math.cos(ph),z))
    for j in range(nz):
        for i in range(ny): a=j*(ny+1)+i; f.append((a,a+1,a+ny+2,a+ny+1))
    o=mesh('curtain',v,f,curt,True); return o
curtain(2.55,3.42,1); curtain(3.40,4.30,9)
tube('rod',[(X0+.10,2.42,2.43),(X0+.10,4.43,2.43)],.012,brass)
for y in(2.41,4.44): lathe('fin',[(0,-.02),(.018,-.012),(.024,0),(.018,.012),(0,.02)],20,brass,(X0+.10,y,2.43))

# ---------- rubber plant ----------
PX,PY=-1.93,4.72
lathe('pot',[(0,.0),(.105,.0),(.14,.22),(.155,.22),(.158,.265),(.142,.265),(.135,.23),(0,.23)],48,terra,(PX,PY,0))
lathe('soil',[(0,.225),(.137,.225)],24,soil,(PX,PY,0))
def leaf(base,dirv,up,L,wid,droop):
    n,m=14,6; v=[];f=[]; d=dirv.normalized(); s=d.cross(up).normalized(); u=s.cross(d)
    p=base.copy(); dd=d.copy()
    for i in range(n+1):
        t=i/n; w=wid*(math.sin(math.pi*min(1,t*.96+.04)**.8)**.8)*(1-.25*t)
        for j in range(m+1):
            q=j/m*2-1; v.append(tuple(p+s*q*w+u*(abs(q)*w*.32)+u*.006*math.sin(t*20)*q*q))
        dd=(dd+Vector((0,0,-droop/n))).normalized(); u=s.cross(dd); p=p+dd*L/n
    for i in range(n):
        for j in range(m): a=i*(m+1)+j; f.append((a,a+1,a+m+2,a+m+1))
    o=mesh('leaf',v,f,leafm,True); z=o.modifiers.new('s','SOLIDIFY'); z.thickness=.0018; q=o.modifiers.new('ss','SUBSURF'); q.levels=1; q.render_levels=1
for k,(ax,ay,ht) in enumerate([(.10,-.04,1.42),(-.07,-.14,1.12),(.16,-.20,.86)]):
    pts=[Vector((PX+ax*t*t+.02*math.sin(t*5+k),PY+ay*t*t,.22+ht*t)) for t in [i/12 for i in range(13)]]
    tube('stem',[tuple(p) for p in pts],.0085,stemm)
    nl=[13,10,7][k]
    for i in range(nl):
        t=.30+.70*i/(nl-1); p=pts[0].lerp(pts[-1],0); j=min(11,int(t*12)); p=pts[j].lerp(pts[j+1],t*12-j)
        a=i*2.4+k; el=.55*t+.05+random.uniform(-.15,.15)
        d=Vector((math.cos(a)*math.cos(el),math.sin(a)*math.cos(el)*.8,math.sin(el)))
        L=random.uniform(.21,.29)*(1.05-.3*t); b=p+d*.045; tube('pet',[tuple(p),tuple(b)],.003,stemm)
        leaf(b,d,Vector((0,0,1)),L,L*.27,random.uniform(.6,1.5)*(1.3-t))

# ---------- wellies ----------
def welly(cx,cy,rot,lean):
    parts=[]
    def sph(x,y,z,a,b,c):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=1,location=(x,y,z)); o=bpy.context.object; o.scale=(a,b,c); parts.append(o)
    # foot, along -y
    for i in range(16):
        t=i/15; sph(0,.05-.215*t,.052-.012*t+.022*max(0,1-t*1.6),.040+.012*math.sin(math.pi*min(1,t*1.15)),.05,.050-.010*t+.02*max(0,1-1.5*t))
    for i in range(18):
        t=i/17; sph(0,.045+.012*t-.01*math.sin(t*3),.07+.24*t,.045+.018*t,.052+.020*t,.03)
    active(parts[0]); [p.select_set(True) for p in parts]; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); bpy.ops.object.join(); o=bpy.context.object
    r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=.006; sm=o.modifiers.new('sm','SMOOTH'); sm.iterations=6; sm.factor=.6; apply(o)
    # flat sole, open top
    bm=bmesh.new(); bm.from_mesh(o.data)
    for zc,nv in((.31,1),):
        g=bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,zc),plane_no=(0,-.12,1),clear_outer=True)
    for v in bm.verts: v.co.z=max(v.co.z,.022)
    bm.to_mesh(o.data); bm.free(); o.data.materials.clear(); o.data.materials.append(rubber)
    for p in o.data.polygons: p.use_smooth=True
    z=o.modifiers.new('s','SOLIDIFY'); z.thickness=.006; z.offset=-1
    # sole and trim band
    v=[];n=40
    for zz in(0,.024):
        for i in range(n):
            a=2*math.pi*i/n; ca,sa=math.cos(a),math.sin(a); y=-.055+sa*.158; wd=.043+.013*(-sa)*(1 if sa<0 else .3)
            v.append((ca*wd*(1-.10*max(0,1-abs(sa+.1)*3)),y,zz))
    f=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(range(n,2*n)),tuple(reversed(range(n)))]
    s=mesh('sole',v,f,sole)
    M=Matrix.Translation((cx,cy,0))@Matrix.Rotation(rot,4,'Z')@Matrix.Rotation(lean,4,'Y')
    o.matrix_world=M; s.matrix_world=M
welly(1.16,4.12,.50,0); welly(1.33,4.02,.16,0)

# ---------- umbrella leaning in the right corner ----------
def umbrella(foot,top):
    foot,top=Vector(foot),Vector(top); ax=(top-foot); L=ax.length; ax.normalize(); q=ax.to_track_quat('Z','Y').to_matrix().to_4x4(); M=Matrix.Translation(foot)@q
    v=[];f=[];n=64;m=30
    for j in range(m+1):
        t=j/m; r=.012+.040*math.sin(math.pi*t**.75)**.9*(1-.25*t); z=.06+.60*t
        for i in range(n):
            a=2*math.pi*i/n+t*1.1; rr=r*(1+.22*math.sin(a*8)*min(1,t*5)*(1-t*.3)); v.append((rr*math.cos(a),rr*math.sin(a),z))
    for j in range(m):
        for i in range(n): k=(i+1)%n; f.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    um=mat('umb',(.42,.05,.06),.6,[(300,.2,.0006)]); o=mesh('umb',v,f,um,True); o.matrix_world=M
    a=tube('umr',[(0,0,0),(0,0,.80)],.005,black); a.matrix_world=M
    h=[(0,0,.70),(0,0,.86)]+[(.032-.032*math.cos(t),0,.86+.032*math.sin(t)) for t in [i*math.pi/10 for i in range(1,11)]]+[(.064,0,.835)]
    a=tube('umh',h,.011,walnut); a.matrix_world=M
umbrella((2.08,4.72,0),(2.26,5.10,.80))

# ---------- rug ----------
rv=[];rf=[];nx,ny=120,80
for j in range(ny+1):
    for i in range(nx+1):
        u,v=i/nx,j/ny; x=-1.05+2.3*u; y=1.75+1.35*v; e=min(u,1-u,v,1-v); z=.010+.004*noise.noise(Vector((x*4,y*4,0)))+.016*max(0,noise.noise(Vector((x*1.3+3,y*1.3,4))))**1.0
        c,s=math.cos(-.06),math.sin(-.06); xx,yy=x-.1,y-2.4; rv.append((.1+xx*c-yy*s,2.4+xx*s+yy*c,z))
for j in range(ny):
    for i in range(nx): a=j*(nx+1)+i; rf.append((a,a+1,a+nx+2,a+nx+1))
rug=mesh('rug',rv,rf,rugm,True); rug.data.materials.append(mat('rug2',(.60,.53,.42),1,[(150,.8,.006)],spec=.05)); rug.data.materials.append(mat('rug3',(.16,.20,.28),1,[(150,.8,.006)],spec=.05))
for p in rug.data.polygons:
    i=p.index%nx; j=p.index//nx; e=min(i,nx-1-i,j,ny-1-j)
    if 4<=e<6: p.material_index=1
    elif 7<=e<12: p.material_index=2
    elif 13<=e<14: p.material_index=1
rs=rug.modifiers.new('s','SOLIDIFY'); rs.thickness=.009; rs.offset=1
box('socket',1.17,1.255,D-.012,D,.27,.355,white,.004); 
tube('cable',[(1.21,D-.015,.30),(1.20,D-.05,.20),(1.10,D-.04,.05),(.98,D-.05,.012),(.90,D-.08,.04),(LX,TY+.18,.35),(LX,LY+.03,LZ+.005)],.003,black,poly=False)

# ---------- camera ----------
cam=bpy.data.cameras.new('cam'); co=link(bpy.data.objects.new('cam',cam)); co.location=(.25,.35,1.5); co.rotation_euler=(math.pi/2,0,0)
cam.sensor_fit='HORIZONTAL'; cam.sensor_width=36; cam.lens=36/2.0; cam.shift_y=-.125/2.0; cam.clip_start=.01; S.camera=co
bpy.data.objects.remove(bpy.data.objects['floorcol'])
S.world=bpy.data.worlds.new('w'); S.world.use_nodes=True; S.world.node_tree.nodes['Background'].inputs[0].default_value=(0,0,0,1)
S.render.resolution_x=2200; S.render.resolution_y=2146; S.render.engine='CYCLES'; S.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=HERE+'room.blend')
print('SAVED')
