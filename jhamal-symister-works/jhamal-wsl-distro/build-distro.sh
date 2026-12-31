#!/bin/sh
# Copyright (C) 2026 Jhamal Symister. GPL-2.0 dual licensed.
set -eu
echo "Build JhamalWSL rootfs (requires debootstrap + sudo on Linux)"
echo "sudo debootstrap --variant=minbase noble rootfs http://archive.ubuntu.com/ubuntu/"
echo "Then: tar -C rootfs -cf jhamal-wsl.tar ."
echo "Windows: wsl --import JhamalWSL C:\\WSL\\JhamalWSL jhamal-wsl.tar --version 2"
