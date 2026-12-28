#!/bin/sh
# Spica CLI zero-runtime installer
# Usage: curl -fsSL https://spica.simway.io/install.sh | bash
set -eu

REPO="sim-way/spica"
BINARY_NAME="spica"
VERSION="${SPICA_VERSION:-latest}"

need_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: Required command '$1' was not found in PATH." >&2
    exit 1
  fi
}

default_install_dir() {
  if [ -n "${SPICA_INSTALL_DIR:-}" ]; then
    echo "$SPICA_INSTALL_DIR"
  elif [ "$(id -u)" -eq 0 ] && [ -d /usr/local/bin ] && [ -w /usr/local/bin ]; then
    echo "/usr/local/bin"
  else
    echo "${HOME:-/tmp}/.local/bin"
  fi
}

detect_os() {
  case "$(uname -s)" in
    Linux*)  echo "linux" ;;
    Darwin*) echo "darwin" ;;
    *)
      echo "Error: Unsupported operating system '$(uname -s)'. See https://github.com/$REPO/releases" >&2
      exit 1
      ;;
  esac
}

detect_arch() {
  arch="$(uname -m)"
  case "$arch" in
    x86_64|amd64) echo "x64" ;;
    arm64|aarch64) echo "arm64" ;;
    *)
      echo "Error: Unsupported CPU architecture '$arch'. See https://github.com/$REPO/releases" >&2
      exit 1
      ;;
  esac
}

resolve_latest_tag() {
  tmp_dir="$1"

  effective_url="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest" 2>/dev/null || true)"
  case "$effective_url" in
    */releases/tag/*)
      tag="${effective_url##*/releases/tag/}"
      tag="${tag%%[?#]*}"
      if [ -n "$tag" ]; then
        echo "$tag"
        return 0
      fi
      ;;
  esac

  if curl -fsSL -H "Accept: application/vnd.github+json" "https://api.github.com/repos/$REPO/releases?per_page=10" -o "$tmp_dir/releases.json" 2>/dev/null; then
    tag="$(sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$tmp_dir/releases.json" | head -n 1 || true)"
    if [ -n "$tag" ]; then
      echo "$tag"
      return 0
    fi
  fi

  if curl -fsSL "https://github.com/$REPO/releases" -o "$tmp_dir/releases.html" 2>/dev/null; then
    tag="$(tr '"' '\n' < "$tmp_dir/releases.html" | sed -n "s#^/$REPO/releases/tag/\([^/?#]*\)#\1#p" | head -n 1 || true)"
    if [ -n "$tag" ]; then
      echo "$tag"
      return 0
    fi
  fi

  echo "Error: Could not resolve latest release tag for $REPO. Set SPICA_VERSION=<tag> and retry." >&2
  exit 1
}

verify_sha256() {
  archive_path="$1"
  checksums_path="$2"
  archive_name="$3"

  expected="$(awk -v name="$archive_name" '{ f=$2; sub(/^\*/, "", f); if (f == name) { print $1; exit } }' "$checksums_path" | tr '[:upper:]' '[:lower:]' || true)"
  if [ -z "$expected" ]; then
    echo "Error: No checksum entry found for $archive_name in checksums.txt." >&2
    exit 1
  fi

  if command -v sha256sum >/dev/null 2>&1; then
    actual="$(sha256sum "$archive_path" | awk '{print $1}' | tr '[:upper:]' '[:lower:]')"
  elif command -v shasum >/dev/null 2>&1; then
    actual="$(shasum -a 256 "$archive_path" | awk '{print $1}' | tr '[:upper:]' '[:lower:]')"
  elif command -v openssl >/dev/null 2>&1; then
    actual="$(openssl dgst -sha256 "$archive_path" | awk '{print $NF}' | tr '[:upper:]' '[:lower:]')"
  else
    echo "Error: A SHA-256 utility (sha256sum, shasum, or openssl) is required to verify the download." >&2
    exit 1
  fi

  if [ "$actual" != "$expected" ]; then
    echo "Error: Checksum mismatch for $archive_name" >&2
    echo "  Expected: $expected" >&2
    echo "  Actual:   $actual" >&2
    exit 1
  fi
}

main() {
  need_cmd curl
  need_cmd tar

  os="$(detect_os)"
  arch="$(detect_arch)"
  install_dir="$(default_install_dir)"
  archive_name="spica-${os}-${arch}.tar.gz"

  tmp_dir="$(mktemp -d)"
  trap 'rm -rf "$tmp_dir"' EXIT INT TERM

  if [ -n "${SPICA_DOWNLOAD_BASE_URL:-}" ]; then
    base_url="${SPICA_DOWNLOAD_BASE_URL%/}"
  elif [ "$VERSION" = "latest" ]; then
    tag="$(resolve_latest_tag "$tmp_dir")"
    base_url="https://github.com/$REPO/releases/download/$tag"
  else
    tag="$VERSION"
    case "$tag" in
      v*) ;;
      *) tag="v$tag" ;;
    esac
    base_url="https://github.com/$REPO/releases/download/$tag"
  fi

  archive_path="$tmp_dir/$archive_name"
  checksums_path="$tmp_dir/checksums.txt"

  echo "Downloading Spica ($os-$arch) from $base_url..."
  curl -fsSL "$base_url/$archive_name" -o "$archive_path"

  if [ "${SPICA_SKIP_CHECKSUM:-0}" != "1" ]; then
    if ! curl -fsSL "$base_url/checksums.txt" -o "$checksums_path"; then
      echo "Error: Failed to download checksums.txt from $base_url/checksums.txt" >&2
      exit 1
    fi
    verify_sha256 "$archive_path" "$checksums_path" "$archive_name"
  fi

  tar -xzf "$archive_path" -C "$tmp_dir"

  mkdir -p "$install_dir"
  install_path="$install_dir/$BINARY_NAME"
  mv "$tmp_dir/$BINARY_NAME" "$install_path"
  chmod +x "$install_path"

  echo "Installed Spica to $install_path"
  "$install_path" --version

  case ":$PATH:" in
    *":$install_dir:"*) ;;
    *)
      echo ""
      echo "Add $install_dir to your PATH to run 'spica' from anywhere:"
      echo "  export PATH=\"$install_dir:\$PATH\""
      ;;
  esac
}

main "$@"
