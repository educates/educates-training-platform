#!/bin/bash

set -x

set -eo pipefail

rm -rf build

tsc

esbuild build/frontend/scripts/educates.js --bundle --format=iife --global-name=educates --outfile=build/frontend/scripts/educates-bundle.js
esbuild build/frontend/scripts/educates.js --bundle --format=iife --global-name=educates --minify --outfile=build/frontend/scripts/educates-bundle.min.js

esbuild build/frontend/scripts/color-mode-script.js --bundle --format=iife --outfile=build/frontend/scripts/educates-color-mode.js
esbuild build/frontend/scripts/color-mode-script.js --bundle --format=iife --minify --outfile=build/frontend/scripts/educates-color-mode.min.js

esbuild build/frontend/scripts/training-portal-color-mode.js --bundle --format=iife --outfile=build/training-portal/educates-color-mode.js
