# Downloads the measured shape of every neuron in the Male CNS connectome (Janelia, CC BY) and keeps a simplified copy.
# fetch.py <work dir> <shard> <shards>: writes skel-<shard>.npz with counts, branch lengths and points. Raw files are never stored.
import asyncio, ctypes, sys, time
import aiohttp, numpy as np, pandas as pd
from concurrent.futures import ThreadPoolExecutor
work, shard, shards = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
URL = 'https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-precomputed/%d'
a = pd.read_feather(work + '/ann.feather', columns=['bodyId', 'superclass', 'somaLocation', 'tosomaLocation']); a = a[a.superclass.notna()].sort_values('bodyId')
rows = list(a.itertuples(index=False))[shard::shards]
lib = ctypes.CDLL(work + '/libsimplify.so'); F = lambda x: x.ctypes.data_as(ctypes.c_void_p)
TWIG, TOL = 4000., 500. # nm

def crunch(row, b):
    nv, ne = np.frombuffer(b, '<u4', 2); v = np.frombuffer(b, '<f4', nv * 3, 8).copy(); e = np.frombuffer(b, '<u4', ne * 2, 8 + 12 * nv).copy()
    s = row.somaLocation if row.somaLocation is not None else row.tosomaLocation; s = None if s is None else np.asarray(s, 'f4') * 8
    cap = int(nv) * 2 + 16; out, counts, lengths, leaves, total = np.empty(cap * 4, 'f4'), np.empty(cap, 'i4'), np.empty(cap, 'f4'), np.empty(cap, 'f4'), np.zeros(1, 'f4')
    n = lib.simplify(int(nv), int(ne), F(v), F(e), None if s is None else F(s), ctypes.c_float(TWIG), ctypes.c_float(TOL), cap, F(out), cap, F(counts), F(lengths), F(leaves), F(total))
    if n <= 0: return row.bodyId, None
    c = counts[:n].copy(); return row.bodyId, (c, lengths[:n].copy(), leaves[:n].copy(), out[:c.sum() * 4].reshape(-1, 4).copy(), total[0])

async def main():
    todo = asyncio.Queue(); [todo.put_nowait(r) for r in rows]; done, missing, size = [], [], [0]; loop = asyncio.get_running_loop(); pool = ThreadPoolExecutor(3); t = time.time()
    async with aiohttp.ClientSession(connector=aiohttp.TCPConnector(limit=128), timeout=aiohttp.ClientTimeout(total=60)) as http:
        async def worker():
            while not todo.empty():
                r = todo.get_nowait()
                for tries in range(6):
                    try:
                        async with http.get(URL % r.bodyId) as q:
                            if q.status == 404: missing.append(r.bodyId); break
                            q.raise_for_status(); b = await q.read()
                        size[0] += len(b); done.append(await loop.run_in_executor(pool, crunch, r, b)); break
                    except (aiohttp.ClientError, asyncio.TimeoutError): await asyncio.sleep(.5 * 2 ** tries)
                else: missing.append(r.bodyId)
        await asyncio.gather(*[worker() for _ in range(128)])
    ok = [d for d in done if d[1]]; empty = [d[0] for d in done if not d[1]]
    np.savez(f'{work}/skel-{shard}.npz', body=np.array([d[0] for d in ok]), branches=np.array([len(d[1][0]) for d in ok]), cable=np.array([d[1][4] for d in ok]),
             counts=np.concatenate([d[1][0] for d in ok]), lengths=np.concatenate([d[1][1] for d in ok]), leaves=np.concatenate([d[1][2] for d in ok]), points=np.concatenate([d[1][3] for d in ok]), missing=np.array(missing + empty))
    print(f'shard {shard}: {len(ok)} neurons, {len(missing)} missing, {len(empty)} empty, {size[0] / 1e6:.0f} MB read, {sum(len(d[1][3]) for d in ok)} points, {sum(len(d[1][0]) for d in ok)} branches, {time.time() - t:.0f} s')
asyncio.run(main())
