"""Train Museeka's compact acoustic model from spoken phonetic probes, without any songs.

Run with OPENBLAS_NUM_THREADS=1. See scripts/voice/README.md for provenance and reproduction.
"""
import base64
import hashlib
import json
from pathlib import Path
import random
import sys

import numpy as np
import onnx
import onnxruntime as ort
from sklearn.neural_network import MLPRegressor

ROOT = Path(__file__).resolve().parents[2]
WORK = Path(sys.argv[1])
VOWELS = "aeɛiɔouyøœəɑAEOU"
CONS = "pbtdkgfvszʃʒmnɲlʁjwɥ"
PHONES = VOWELS + CONS
IPA = {"A": "ɑ̃", "E": "ɛ̃", "O": "ɔ̃", "U": "œ̃", "g": "ɡ"}
BANDS = np.round(np.geomspace(1, 12, 64) * 850 - 710).astype(int)
RATE = 22050
SEED = 131


def checked(name, digest):
    data = (WORK / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected input file {name}")
    return data


def teacher():
    raw = checked("fr.onnx", "b1d946fd68d0347155fa59bce0a018924abbef3c1561181db45ca463d83963ef")
    model = onnx.load_from_string(raw)
    # Read the VITS duration predictor's alignment, one duration per input symbol.
    node = next(n for n in model.graph.node if n.name == "/Ceil")
    model.graph.output.append(onnx.helper.make_tensor_value_info(node.output[0], onnx.TensorProto.FLOAT, [1, 1, None]))
    options = ort.SessionOptions()
    options.intra_op_num_threads = 3
    options.inter_op_num_threads = 1
    return ort.InferenceSession(model.SerializeToString(), options, providers=["CPUExecutionProvider"])


def analyse(audio):
    # Piper outputs 256 samples per frame. A 35 ms window recovers the spectral
    # envelope, while autocorrelation estimates periodicity independently of pitch.
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(audio, 256), 768)[::256]
    window = np.hanning(768)
    power = abs(np.fft.rfft(frames * window, 1024)) ** 2
    hz = np.fft.rfftfreq(1024, 1 / RATE)
    weights = np.exp(-0.5 * ((hz[:, None] - BANDS) / (100 + 0.025 * BANDS)) ** 2)
    spectrum = 10 * np.log10(1e-7 + power @ (weights / weights.sum(axis=0)))
    corr = np.fft.irfft(power)
    periodic = np.clip(corr[:, 62:192].max(axis=1) / (corr[:, 0] + 1e-6) * 1.15, 0, 1)
    return np.column_stack([np.maximum(spectrum, -42), periodic])


def data():
    ids = json.loads(checked("config.json", "3b3efdbcdcae930c40d8255527170ec5c87bf05e510b67f53d75fd028df40f43"))["phoneme_id_map"]
    rng = random.Random(SEED)
    session = teacher()
    X, Y, groups = [], [], []
    # Balanced CV and VC contexts. No input lyrics, recordings or musical notes.
    pairs = [c + v for v in VOWELS for c in CONS] * 9
    rng.shuffle(pairs)
    for batch in range(len(pairs) // 9):
        phones = "ma" + "".join(pairs[9*batch:9*batch+9]) + "la"
        units = ["".join(p + "_" for p in IPA.get(phone, phone)) for phone in phones]
        seq = "^" + "".join(units) + "$"
        waves, timing = session.run(None, {
            "input": np.array([[ids[p][0] for p in seq]], dtype=np.int64),
            "input_lengths": np.array([len(seq)], dtype=np.int64),
            "scales": np.array([0, rng.uniform(1.20, 1.68), 0], dtype=np.float32)
        })
        features = analyse(waves.ravel())
        pos = np.cumsum(timing.ravel()).astype(int)
        bounds = pos[np.cumsum([0] + list(map(len, units)))]
        for i in range(2, len(phones) - 2):
            start, end = bounds[i:i+2]
            for j in range(start, end):
                t = (j + 0.5 - start) / (end - start)
                x = np.zeros(3 * len(PHONES) + 3)
                x[PHONES.index(phones[i])] = 1
                x[len(PHONES) + PHONES.index(phones[i-1])] = (1-t)**2
                x[2*len(PHONES) + PHONES.index(phones[i+1])] = t*t
                x[-3:] = [2*t-1, (1-t)**3, t**3]
                X.append(x)
                Y.append(features[j])
                groups.append(batch)
        if batch % 50 == 0:
            print("Probe sequence", batch, flush=True)
    return np.asarray(X, np.float32), np.asarray(Y, np.float32), np.asarray(groups)


def train(x, y, groups):
    # No frames from the held-out utterances can enter gradient updates or normalization.
    valid = groups % 10 == 0
    mean, scale = y[~valid].mean(0), y[~valid].std(0)
    scale[-1] *= .4
    net = MLPRegressor(hidden_layer_sizes=(64, 48), activation="tanh", batch_size=512,
                       learning_rate_init=.004, max_iter=160, tol=.00002,
                       n_iter_no_change=12, random_state=SEED)
    net.fit(x[~valid], (y[~valid] - mean) / scale)
    # Signed 8-bit per output channel. Keep scale and bias in float for each neuron.
    layers = []
    a = x[valid]
    for i, (weights, bias) in enumerate(zip(net.coefs_, net.intercepts_)):
        step = np.max(abs(weights), axis=0) / 127
        q = np.rint(weights / step).astype(np.int8)
        if i == len(net.coefs_) - 1:
            step = step * scale
            bias = bias * scale + mean
        layers.append(dict(weights=base64.b64encode(q.tobytes()).decode(),
                           step=step.tolist(), bias=bias.tolist()))
        a = a @ (q * step) + bias
        if i != len(net.coefs_) - 1:
            a = np.tanh(a)
    target = y[valid, :-1]
    by_phone = np.stack([y[(~valid) & (x[:, i] == 1), :-1].mean(0) for i in range(len(PHONES))])
    baseline = by_phone[np.argmax(x[valid,:len(PHONES)], axis=1)]
    print("Frames", len(x), "held out", valid.sum(), "epochs", net.n_iter_)
    print("Mean absolute dB error, held-out frames (static per phone, quantized network)",
          abs(target - baseline).mean(), abs(target - a[:, :-1]).mean())
    print("Periodicity MAE", abs(y[valid, -1] - a[:, -1]).mean())
    output = ROOT / "src/compose/singing/acoustic.json"
    output.write_text(json.dumps({"phones": PHONES, "bands": BANDS.tolist(), "layers": layers},
                                 ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    train(*data())
