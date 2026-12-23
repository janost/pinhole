import json,math
LAT0,LON0=41.8945,12.4835
KX=111412.84*math.cos(math.radians(LAT0))-93.5*math.cos(math.radians(3*LAT0)); KY=111132.92-559.82*math.cos(math.radians(2*LAT0))
def P(lat,lon): return ((lon-LON0)*KX,(lat-LAT0)*KY)   # x east, y north, metres
import os; D=os.environ.get('OSM','osm')+'/'   # folder with the Overpass downloads
def load(n): return json.load(open(D+n))['elements']
