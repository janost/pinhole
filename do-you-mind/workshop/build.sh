#!/bin/sh
# Compiles the nervous system. Needs clang with a WebAssembly target.
cd "$(dirname "$0")" && clang --target=wasm32 -O3 -ffast-math -ffreestanding -msimd128 -nostdlib -Wl,--no-entry -Wl,--export-dynamic \
  -Wl,--import-memory -Wl,--strip-all -o ../js/mind.wasm mind.c && ls -l ../js/mind.wasm
