#!/bin/sh
# Turns heap.c into ../js/heap.wasm
cd "$(dirname "$0")" && clang --target=wasm32 -O3 -ffast-math -fno-finite-math-only -nostdlib -mbulk-memory -Wl,--no-entry -Wl,--export-dynamic -Wl,-z,stack-size=65536 -o ../js/heap.wasm heap.c && ls -l ../js/heap.wasm
