#!/bin/bash

set -x

set -eo pipefail

rm -rf build-test

tsc -p tsconfig.test.json

node --test build-test/test/*.test.js
