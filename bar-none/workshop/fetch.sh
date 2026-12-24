#!/bin/bash
# fetch.sh <folder>: gets the originals from the 0 A.D. repository. Then: python3 bake.py <folder> ../cast
A=https://gitea.wildfiregames.com/0ad/0ad/media/branch/main/binaries/data/mods/public/art; mkdir -p "$1"/{mesh,anim,tex}; cd "$1" || exit 1
get() { [ -s "$2" ] || curl -sfL --max-time 60 "$A/$1" -o "$2" || echo "missing: $1"; }
for m in tiger elephant_african_bush elephant_african_baby giraffe_adult hawk Croc horse bear whale_fin deer_mesh sheep rabbit_01 shark new/m_dress; do get meshes/skeletal/$m.dae mesh/$(basename $m).dae; done
get meshes/props/new/dude_head.dae mesh/dude_head.dae
for a in feline elephant_african_bush elephant_infant giraffe_adult Croc bear sheep rabbit; do get animation/quadraped/${a}_walk.dae anim/${a}_walk.dae; done
get animation/quadraped/horse_gallop.dae anim/horse_gallop.dae; get animation/quadraped/deer_walk_01.dae anim/deer_walk_01.dae; get animation/biped/citizen/walk_relax_m.dae anim/walk_relax_m.dae
for a in hawk_flight shark_walk whale_fin_idle_a; do get animation/other/$a.dae anim/$a.dae; done
for t in animal_tiger.png animal-elephant-base.dds animal-elephant-base-baby.dds animal_giraffe.png animal_hawk.png animal_crocodile.png horse_white.png animal_bear_white.png animal_whale_fin.png animal_deer_01.png animal_sheep_no_player_color_a.dds animal_rabbit_01.png animal_shark.dds imp/support_citizen_male_01.png; do get textures/skins/skeletal/$t tex/$(basename $t); done
get textures/skins/props/head/hele_b.dds tex/hele_b.dds
