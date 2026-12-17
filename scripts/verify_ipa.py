"""Check a BMonitor unsigned device IPA without extracting it."""
import argparse
import hashlib
from pathlib import Path
import plistlib
import re
import struct
import zipfile


def require(ok, message):
    if not ok:
        raise ValueError(message)


def inspect(path, expected=None):
    with path.open("rb") as f:
        h = hashlib.sha256()
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    digest = h.hexdigest()
    print(path.name, path.stat().st_size, "bytes")
    print("SHA256", digest)
    require(not expected or expected.lower() == digest, "SHA256 mismatch")
    with zipfile.ZipFile(path) as z:
        require(z.testzip() is None, "Damaged ZIP data")
        names = z.namelist()
        require(len(names) == len(set(names)), "Duplicate entries")
        roots = [x for x in names if re.fullmatch(r"Payload/[^/]+\.app/Info.plist", x)]
        require(len(roots) == 1, "One main app required")
        root = roots[0][:-len("Info.plist")]
        p = plistlib.loads(z.read(roots[0]))
        for k in ("CFBundleIdentifier", "CFBundleDisplayName", "CFBundleShortVersionString",
                  "CFBundleVersion", "CFBundleSupportedPlatforms", "MinimumOSVersion",
                  "UIDeviceFamily", "DTSDKName"):
            print(k, p.get(k))
        require(p["CFBundleIdentifier"] == "com.starry.bmonitor", "Unexpected application")
        require(p["CFBundleSupportedPlatforms"] == ["iPhoneOS"] and 1 in p["UIDeviceFamily"], "Not iPhoneOS")
        require(tuple(map(int, p["MinimumOSVersion"].split("."))) <= (17, 7, 2), "Minimum OS too high")
        require(not any(n.startswith(root + "_CodeSignature/") or n.endswith("embedded.mobileprovision")
                        for n in names), "Unexpected signing material")
        exe = root + p["CFBundleExecutable"]
        with z.open(exe) as binary:
            magic, cpu, _, kind, ncmds, _, _, _ = struct.unpack("<8I", binary.read(32))
            require((magic, cpu, kind) == (0xfeedfacf, 0x100000c, 2), "Expected an arm64 executable")
            platform = None
            for _ in range(ncmds):
                cmd, size = struct.unpack("<II", binary.read(8))
                require(8 <= size <= 1048576, "Invalid load command")
                data = binary.read(size-8)
                if cmd == 0x32:
                    platform, minos = struct.unpack_from("<II", data)
                    require(minos <= 0x110702, "Executable minimum OS too high")
                if cmd == 0x1d:
                    print("Executable has LC_CODE_SIGNATURE, inspect before signing")
            require(platform == 2, "Not a physical iOS device executable")
        info = z.getinfo(root + "main.jsbundle")
        require(info.file_size > 100000, "Missing bundled app")
        print("arm64, iOS device,", info.file_size, "bytes in main.jsbundle")
        with z.open(info) as bundle:
            head = bundle.read(12)
            if head[:8] == bytes.fromhex("c61fbc03c103191f"):
                print("Hermes bytecode version", struct.unpack_from("<I", head, 8)[0])
        print("ZIP integrity OK,", len(names), "entries")
    return digest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    parser.add_argument("--sha256", help="Expected SHA256 from the build log")
    args = parser.parse_args()
    inspect(args.path, args.sha256)
