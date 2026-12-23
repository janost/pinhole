#!/bin/bash
# Fetches the map and the terrain into osm/ and dem/. Overpass is a shared server, so it waits and retries.
mkdir -p osm dem; cd osm
q(){ [ -s "$1" ] && grep -q '"elements"' "$1" && tail -c 20 "$1" | grep -q '}' && return; for n in 1 2 3 4 5 6; do timeout 300 curl -s --compressed -A "static-map-builder/1.0" -o "$1" --data-urlencode "data=$2" https://overpass-api.de/api/interpreter; if head -c 400 "$1" | grep -q '"version"'; then echo "ok $1 $(stat -c %s $1)"; sleep 4; return; fi; echo "retry $1"; sleep $((n*15)); done; }
q river.json '[out:json][timeout:150];(relation["natural"="water"]["water"="river"](41.80,12.36,41.98,12.62);way["natural"="water"]["water"="river"](41.80,12.36,41.98,12.62);way["waterway"="river"](41.80,12.36,41.98,12.62););out geom;'
q walls.json '[out:json][timeout:100];(way["barrier"="city_wall"](41.85,12.42,41.93,12.54);way["historic"="city_wall"](41.85,12.42,41.93,12.54);way["historic"="citywalls"](41.85,12.42,41.93,12.54););out geom;'
q parks.json '[out:json][timeout:100];(way["leisure"="park"](41.80,12.36,41.98,12.62);way["leisure"="garden"](41.80,12.36,41.98,12.62);relation["leisure"="park"](41.80,12.36,41.98,12.62);way["landuse"~"forest|grass|meadow|farmland|cemetery"](41.80,12.36,41.98,12.62);way["natural"~"wood|scrub|grassland"](41.80,12.36,41.98,12.62););out geom;'
q bin.json '[out:json][timeout:200];(way["building"](41.862,12.435,41.925,12.530);relation["building"](41.862,12.435,41.925,12.530););out geom;'
q roads.json '[out:json][timeout:200];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|pedestrian|living_street)$"](41.80,12.36,41.98,12.62););out geom;'
q rail.json '[out:json][timeout:100];(way["railway"="rail"]["service"!~"."](41.80,12.36,41.98,12.62);way["railway"="tram"](41.80,12.36,41.98,12.62););out geom;'
i=0; for a in "41.80,12.36,41.862,12.49" "41.80,12.49,41.862,12.62" "41.862,12.36,41.925,12.435" "41.862,12.530,41.925,12.62" "41.925,12.36,41.98,12.49" "41.925,12.49,41.98,12.62"; do q bout$i.json "[out:json][timeout:200];(way[\"building\"]($a););out geom;"; i=$((i+1)); done
# terrain, as Terrarium tiles
cd ../dem; python3 - <<'PY' | curl -s --parallel --parallel-max 6 -K -
import math
z=13; n=2**z
def t(lat,lon): return (lon+180)/360*n, (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
(x0,y0),(x1,y1)=t(42.05,12.28),t(41.73,12.70)
for y in range(int(y0),int(y1)+1):
    for x in range(int(x0),int(x1)+1): print(f'url = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"\noutput = "{x}_{y}.png"')
PY
# then: uv run --with numpy,scipy,pillow,shapely,numba python bake.py
