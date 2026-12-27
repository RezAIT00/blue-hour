"""Light in blocks of 4 x 4 texels and 16 bytes (BC6H, unsigned), the kind with one line of colours (mode 11, 10 bits an end, 16 steps).
One byte a texel, read by the card as it is. Only numpy."""
import numpy as np


def _halves(c):
    return np.minimum(c, 65000.0).astype(np.float16).view(np.uint16).astype(np.float32)


def encode(im):
    """im (h, w, 3), first row first. Sides that are not a multiple of 4 are filled up with their last texel."""
    h, w, _ = im.shape
    im = np.pad(im, ((0, -h % 4), (0, -w % 4), (0, 0)), mode='edge')
    h, w, _ = im.shape
    b = _halves(np.maximum(im, 0)).reshape(h // 4, 4, w // 4, 4, 3).transpose(0, 2, 1, 3, 4).reshape(-1, 16, 3)
    # The card blends the bits of half floats, that is nearly the logarithm. So the line is laid through those.
    mean = b.mean(1, keepdims=True)
    d = b - mean
    cov = np.einsum('nki,nkj->nij', d, d)
    axis = np.ones((len(b), 3), np.float32) + 1e-3 * np.arange(3)
    for _ in range(6):
        axis = np.einsum('nij,nj->ni', cov, axis)
        axis /= np.maximum(np.linalg.norm(axis, axis=1, keepdims=True), 1e-9)
    t = np.einsum('nki,ni->nk', d, axis)
    lo, hi = (mean[:, 0] + axis * q[:, None] for q in (t.min(1), t.max(1)))
    weights = np.array([0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64], np.float32)

    def ends(e):  # 10 bits; the card opens them to 16 and takes 31/64 of that
        return np.clip(np.round((e * 64 / 31 - 32) / 64), 0, 1023).astype(np.int64)

    def opened(q):
        return np.where(q == 0, 0, np.where(q == 1023, 65535, q * 64 + 32)).astype(np.float32)

    def choose(q0, q1):
        o0, o1 = opened(q0), opened(q1)
        line = (o0[:, None] * (64 - weights[None, :, None]) + o1[:, None] * weights[None, :, None]) / 64 * 31 / 64
        best, index = np.full((len(b), 16), np.inf, np.float32), np.zeros((len(b), 16), np.int64)
        for k in range(16):
            e = ((b - line[:, k:k + 1]) ** 2).sum(2)
            m = e < best
            best, index = np.where(m, e, best), np.where(m, k, index)
        return index, best.sum(1)

    q0, q1 = ends(np.maximum(lo, 0)), ends(np.maximum(hi, 0))
    index, error = choose(q0, q1)
    # Once more with the ends that fit these steps best.
    s = weights[index] / 64
    a11, a12, a22 = ((1 - s) ** 2).sum(1), (s * (1 - s)).sum(1), (s ** 2).sum(1)
    det = a11 * a22 - a12 ** 2
    ok = det > 1e-3
    r0, r1 = np.einsum('nk,nki->ni', 1 - s, b), np.einsum('nk,nki->ni', s, b)
    det = np.where(ok, det, 1)[:, None]
    p0, p1 = ends(np.maximum((a22[:, None] * r0 - a12[:, None] * r1) / det, 0)), ends(np.maximum((a11[:, None] * r1 - a12[:, None] * r0) / det, 0))
    index2, error2 = choose(p0, p1)
    better = ok & (error2 < error)
    q0, q1, index = np.where(better[:, None], p0, q0), np.where(better[:, None], p1, q1), np.where(better[:, None], index2, index)
    turn = index[:, 0] > 7  # the highest bit of the first step is not written
    q0, q1, index = np.where(turn[:, None], q1, q0), np.where(turn[:, None], q0, q1), np.where(turn[:, None], 15 - index, index)
    low = np.full(len(b), 0b00011, np.uint64)
    high = np.zeros(len(b), np.uint64)
    at = 5
    for q in (q0, q1):
        for k in range(3):
            v = q[:, k].astype(np.uint64)
            low |= v << np.uint64(at) if at < 64 else np.uint64(0)
            if at + 10 > 64:
                high |= v >> np.uint64(64 - at)
            at += 10
    at = 65
    # 65 bits so far, then 3 bits for the first step and 4 for each of the others.
    for k in range(16):
        v = index[:, k].astype(np.uint64)
        high |= v << np.uint64(at - 64)
        at += 3 if k == 0 else 4
    return np.stack([low, high], 1).astype('<u8').tobytes()


def decode(data, w, h):
    """For the test only."""
    n = np.frombuffer(data, '<u8').reshape(-1, 2)
    big = [int(a) | int(b) << 64 for a, b in n]
    out = np.zeros((len(big), 16, 3))
    weights = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64]
    for i, v in enumerate(big):
        assert v & 31 == 3
        e = [v >> 5 + 10 * k & 1023 for k in range(6)]
        o = [0 if q == 0 else 65535 if q == 1023 else ((q << 16) + 32768) >> 10 for q in e]
        at = 65
        for t in range(16):
            bits = 3 if t == 0 else 4
            s = weights[v >> at & (1 << bits) - 1]
            at += bits
            out[i, t] = [((o[c] * (64 - s) + o[c + 3] * s + 32) >> 6) * 31 >> 6 for c in range(3)]
    f = out.astype(np.uint16).view(np.float16).astype(np.float32) if False else out.astype(np.uint16).copy().view(np.float16).astype(np.float32)
    return f.reshape(h // 4, w // 4, 4, 4, 3).transpose(0, 2, 1, 3, 4).reshape(h, w, 3)


if __name__ == '__main__':
    import time
    y, x = np.mgrid[0:64, 0:64] / 64
    im = np.stack([1.6 * np.exp(-4 * x) + 0.01, 0.9 * np.exp(-4 * x) + 0.02 * y, 0.3 * np.exp(-3 * x) + 0.05 * y], 2) * 0.01
    back = decode(encode(im), 64, 64)
    print('largest error', float(np.max(np.abs(back - im) / (im + 1e-5))), 'mean', float(np.mean(np.abs(back - im) / (im + 1e-5))))
    t = time.time()
    encode(np.random.rand(1024, 1024, 3))
    print('1024 x 1024 in', round(time.time() - t, 1), 's')
