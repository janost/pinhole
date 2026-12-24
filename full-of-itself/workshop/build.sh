#!/bin/sh
# Compiles the walk. Needs clang with a WebAssembly target.
cd "$(dirname "$0")" && clang --target=wasm32 -O3 -ffast-math -ffreestanding -nostdlib -Wl,--no-entry -Wl,-z,stack-size=65536 -Wl,--strip-all -o ../js/walk.wasm walk.c && ls -l ../js/walk.wasm
