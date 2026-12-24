#!/bin/sh
# Compiles the body. Needs clang with a WebAssembly target.
cd "$(dirname "$0")" && clang --target=wasm32 -O3 -ffast-math -ffreestanding -msimd128 -nostdlib -Wl,--no-entry -Wl,-z,stack-size=65536 -Wl,--initial-memory=4194304 -Wl,--strip-all -o ../js/body.wasm body.c && ls -l ../js/body.wasm
