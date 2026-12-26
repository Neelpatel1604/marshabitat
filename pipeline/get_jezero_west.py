"""Unpack one height map, the west of Jezero, out of a 5 GB zip at USGS without fetching the rest."""
import struct
import sys
import time
import urllib.request
import zlib

from common import *

URL = ("https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Mars/MSR_TRN_HiRISE_soc_003_USGS_release_aug2024/"
       "MSR_TRN_HiRISE_soc_003_USGS_release_aug2024_mosaics.zip")
NAME = "MSR_hirise_soc_003_DTM_MOLATopography_DeltaGeoid_1m_Eqc_latTs0_lon0_Blend40.tif"
DST = ROOT.parent / "mars-data" / "heights" / NAME


def part(a, b):
    return urllib.request.urlopen(urllib.request.Request(URL, headers={"Range": f"bytes={a}-{b}", "User-Agent": "mars-data-collector"}), timeout=60)


if DST.exists():
    sys.exit("already here")
total = int(part(0, 3).headers["Content-Range"].split("/")[1])
end, i = part(total - 200000, total - 1).read(), 0
while True:                                              # the list of files is at the end of the zip
    i = end.index(b"PK\x01\x02", i)
    packed, size, n, x = struct.unpack("<IIHH", end[i + 20:i + 32])
    if end[i + 46:i + 46 + n].decode().endswith(NAME):
        break
    i += 4
extra, at = end[i + 46 + n:i + 46 + n + x], struct.unpack("<I", end[i + 42:i + 46])[0]
if at == 0xFFFFFFFF:
    at = struct.unpack("<Q", extra[4:12])[0]
n, x = struct.unpack("<HH", part(at, at + 29).read()[26:30])
pos, stop = at + 30 + n + x, at + 30 + n + x + packed
DST.parent.mkdir(parents=True, exist_ok=True)
tmp, z = DST.with_suffix(".part"), zlib.decompressobj(-15)
with tmp.open("wb") as f:
    while pos < stop:
        try:
            with part(pos, stop - 1) as r:
                while b := r.read(1 << 20):
                    f.write(z.decompress(b))
                    pos += len(b)
        except OSError as e:
            print("again", e, flush=True)
            time.sleep(3)
assert tmp.stat().st_size == size, (tmp.stat().st_size, size)
tmp.rename(DST)
print("MB", round(size / 1e6))
