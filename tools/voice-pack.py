# Builds voice/2 from the published model files: python3 -I tools/voice-pack.py <model folder> <onnxruntime-web dist folder> <out folder>
# Cuts every file into pieces of at most 8 MB, so a dropped connection only costs one piece, and writes the list with each piece's checksum.
import sys, os, json, hashlib, shutil
src, ort, out = sys.argv[1:4]; SIZE = 8 * 1024 * 1024; files = []
for key, path in [('ve', src + '/vector_estimator.int8.onnx'), ('te', src + '/text_encoder.int8.onnx'), ('vo', src + '/vocoder.int8.onnx'), ('dp', src + '/duration_predictor.int8.onnx'), ('idx', src + '/unicode_indexer.bin'), ('style', src + '/voice.bin'), ('wasm', ort + '/ort-wasm-simd-threaded.wasm')]:
    data = open(path, 'rb').read(); parts = []
    for i in range(0, len(data), SIZE):
        b = data[i:i + SIZE]; name = f'{key}-{i // SIZE + 1}.bin'; open(os.path.join(out, name), 'wb').write(b); parts.append([name, len(b), hashlib.sha256(b).hexdigest()])
    files.append([key, len(data), parts])
for n in ('ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs'): shutil.copy(ort + '/' + n, out + '/' + n.replace('.mjs', '.js')) # their "sourceMappingURL" line is taken out by hand
json.dump({'total': sum(f[1] for f in files), 'files': files}, open(out + '/list.json', 'w'), separators=(',', ':'))
