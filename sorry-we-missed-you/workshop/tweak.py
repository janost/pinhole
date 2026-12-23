import os; HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
import bpy
d=bpy.data.objects['duvet']; dm=d.modifiers['d']; dm.strength=.045; dm.texture.noise_scale=.24
t=bpy.data.textures.new('ridge','MUSGRAVE'); t.musgrave_type='RIDGED_MULTIFRACTAL'; t.noise_scale=.34; t.octaves=2.2; t.noise_intensity=.6
m=d.modifiers.new('r','DISPLACE'); m.texture=t; m.strength=.030; m.mid_level=.6; m.texture_coords='GLOBAL'
s=d.modifiers.new('sm','SMOOTH'); s.iterations=3
bpy.ops.wm.save_as_mainfile(filepath=HERE+'room2.blend')
