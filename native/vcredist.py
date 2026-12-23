# Дістає з офіційного vc_redist.x64.exe (Microsoft) чотири бібліотеки, потрібні whisper-server.
#   python3 -I native/vcredist.py vc_redist.x64.exe папка
import os, re, struct, subprocess, sys, tempfile
NEED = ['msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'vcomp140.dll']
TAR = r'C:\Windows\System32\tar.exe' if os.name == 'nt' else 'bsdtar'   # обидва — bsdtar, вміє читати .cab

def cabs(data):
    for m in re.finditer(b'MSCF\0\0\0\0', data):
        n = struct.unpack_from('<I', data, m.start() + 8)[0]
        if 1000 < n <= len(data) - m.start(): yield data[m.start():m.start() + n]

def unpack(blob, into):
    os.makedirs(into); p = into + '.cab'
    with open(p, 'wb') as f: f.write(blob)
    subprocess.run([TAR, '-xf', p, '-C', into], check=True)
    return [os.path.join(into, f) for f in os.listdir(into)]

def is_x64(p):
    d = open(p, 'rb').read(4096); return d[:2] == b'MZ' and struct.unpack_from('<H', d, struct.unpack_from('<I', d, 60)[0] + 4)[0] == 0x8664

src, out = sys.argv[1:]; left = set(NEED)
with tempfile.TemporaryDirectory() as t:
    n = 0
    for outer in cabs(open(src, 'rb').read()):
        n += 1
        for f in unpack(outer, os.path.join(t, str(n))):
            d = open(f, 'rb').read()
            if d[:4] != b'MSCF': continue
            n += 1
            for g in unpack(d, os.path.join(t, str(n))):
                name = re.sub(r'[._](amd64|x64)$', '', os.path.basename(g).lower())
                if name in left and is_x64(g):
                    with open(os.path.join(out, name), 'wb') as w: w.write(open(g, 'rb').read())
                    left.discard(name)
if left: sys.exit('Не знайдено: ' + ', '.join(left))
