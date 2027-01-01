#!/usr/bin/env bash
# Install uv, Hugo and ytt, which the theme tuner's previews render pages
# with, into a directory. It is for the CI job, so it installs the binaries
# for Linux.
#
# Usage: hack/theme-tuner/install-preview-tools.sh DIRECTORY
#
# Their versions and checksums are read from the Dockerfile of the base
# environment image, which installs all three, so that an upgrade there is
# one here too. A version or checksum that can't be read fails the script.
set -euo pipefail

if [ $# -ne 1 ]; then
  echo "Usage: $0 DIRECTORY" >&2
  exit 2
fi

mkdir -p "$1"
directory=$(cd "$1" && pwd)
dockerfile="$(dirname "$0")/../../workshop-images/base-environment/Dockerfile"

case "$(uname -s)/$(uname -m)" in
  Linux/x86_64) arch=amd64 uv_arch=x86_64 ;;
  Linux/aarch64) arch=arm64 uv_arch=aarch64 ;;
  *) echo "install-preview-tools: there are no binaries here for $(uname -s) on $(uname -m)" >&2
     exit 1 ;;
esac

downloads=$(mktemp -d)
trap 'rm -rf "$downloads"' EXIT

# Sets `version` and `checksum` to those the Dockerfile has for a tool, given
# as the name of its version there, such as HUGO_VERSION. They are in one RUN
# instruction, whose script ends at a line with EOF.
read_pin() {
  local script
  script=$(sed -n "/^ *$1=/,/^EOF\$/p" "$dockerfile")
  version=$(sed -n "s/^ *$1=//p" <<<"$script")
  checksum=$(sed -n "s/^ *CHECKSUM_${arch}=\"\(.*\)\"\$/\1/p" <<<"$script")
  if ! [[ $version =~ ^[0-9]+(\.[0-9]+)+$ && $checksum =~ ^[0-9a-f]{64}$ ]]; then
    echo "install-preview-tools: cannot read $1 and its checksum for ${arch} from ${dockerfile}" >&2
    exit 1
  fi
}

# Downloads a URL to a file, and checks it against `checksum`.
download() {
  curl --silent --show-error --fail --location --retry 3 --output "$2" "$1"
  echo "${checksum}  $2" | sha256sum --check --quiet
}

read_pin UV_VERSION
release="uv-${uv_arch}-unknown-linux-gnu"
download "https://github.com/astral-sh/uv/releases/download/${version}/${release}.tar.gz" "$downloads/uv.tar.gz"
tar -C "$directory" --strip-components 1 -zxf "$downloads/uv.tar.gz" "${release}/uv"

read_pin HUGO_VERSION
download "https://github.com/gohugoio/hugo/releases/download/v${version}/hugo_${version}_linux-${arch}.tar.gz" "$downloads/hugo.tar.gz"
tar -C "$directory" -zxf "$downloads/hugo.tar.gz" hugo

read_pin YTT_VERSION
download "https://github.com/carvel-dev/ytt/releases/download/v${version}/ytt-linux-${arch}" "$downloads/ytt"
install -m 755 "$downloads/ytt" "$directory/ytt"

"$directory/uv" --version
"$directory/hugo" version
"$directory/ytt" version
