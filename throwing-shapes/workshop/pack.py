"""Packs the chosen AIST++ phrases into ../dance.bin: python3 -B pack.py <motions.zip>
Every phrase is 16 beats, resampled to 120 beats a minute at 30 frames a second (240 frames).
A frame is 3 root coordinates (1/8000 m) and 22 quaternions (x, y, z with w >= 0, 1/32767), all int16."""
import json, sys
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as R, Slerp
import motion as M

# short name: (sequence, first beat)
PICK = {
    'stomp': ('gKR_sBM_cAll_d28_mKR2_ch06', 0), 'lunge': ('gKR_sBM_cAll_d28_mKR3_ch01', 0), 'krump': ('gKR_sBM_cAll_d30_mKR4_ch01', 0),
    'spread': ('gKR_sBM_cAll_d28_mKR2_ch04', 0), 'crouch': ('gKR_sBM_cAll_d28_mKR2_ch05', 0),
    'wave': ('gPO_sBM_cAll_d10_mPO3_ch02', 0), 'point': ('gWA_sBM_cAll_d26_mWA4_ch02', 0), 'frame': ('gWA_sBM_cAll_d25_mWA3_ch02', 0),
    'tango': ('gWA_sBM_cAll_d25_mWA3_ch01', 0), 'twirl': ('gWA_sBM_cAll_d27_mWA3_ch02', 0),
    'cross': ('gBR_sBM_cAll_d04_mBR3_ch01', 0), 'toprock': ('gBR_sBM_cAll_d05_mBR4_ch02', 0),
    'house': ('gHO_sBM_cAll_d20_mHO1_ch02', 0), 'jack': ('gHO_sBM_cAll_d20_mHO1_ch01', 0),
    'lock': ('gLO_sBM_cAll_d13_mLO2_ch10', 0), 'bow': ('gLO_sBM_cAll_d15_mLO2_ch06', 0), 'plie': ('gJS_sBM_cAll_d01_mJS3_ch03', 0),
    'swing': ('gLH_sBM_cAll_d16_mLH3_ch01', 0),
    'leap': ('gJB_sBM_cAll_d08_mJB5_ch05', 0), 'kick': ('gJB_sBM_cAll_d08_mJB5_ch03', 0), 'attitude': ('gJB_sBM_cAll_d09_mJB5_ch03', 0),
    'balance': ('gJB_sBM_cAll_d08_mJB5_ch04', 0), 'reach': ('gJB_sBM_cAll_d08_mJB5_ch08', 0), 'jete': ('gJB_sBM_cAll_d08_mJB5_ch06', 0),
    'sway': ('gJB_sBM_cAll_d08_mJB5_ch10', 0),
    'solo1': ('gJB_sFM_cAll_d08_mJB5_ch14', 0), 'solo2': ('gJB_sFM_cAll_d08_mJB5_ch14', 16), 'solo3': ('gJB_sFM_cAll_d08_mJB5_ch13', 16),
    'solo4': ('gJB_sFM_cAll_d08_mJB5_ch13', 48), 'street1': ('gMH_sFM_cAll_d22_mMH3_ch04', 0), 'street2': ('gMH_sFM_cAll_d22_mMH3_ch04', 32),
    'battle': ('gKR_sFM_cAll_d29_mKR2_ch10', 16),
}
FRAMES = 240

def phrase(path, name, beat):
    rot, root = M.load(path, f'motions/{name}.pkl')
    step = 3600 / M.bpm(name)                       # source frames in a beat
    at = np.clip((beat + np.arange(FRAMES) / 15) * step, 0, len(rot) - 1.001)
    src = np.arange(len(rot)); q = np.zeros((FRAMES, 22, 4))
    for j in range(22):
        q[:, j] = Slerp(src, R.from_rotvec(rot[:, j]))(at).as_quat()
    P = np.stack([np.interp(at, src, root[:, k]) for k in range(3)], 1)
    # Face the viewer on average, stand on the floor, and stay near the middle while keeping the sway.
    front = R.from_quat(q[:, 0]).apply([0, 0, 1]); yaw = np.arctan2(front[:, 0].mean(), front[:, 2].mean())
    turn = R.from_euler('y', -yaw); q[:, 0] = (turn * R.from_quat(q[:, 0])).as_quat(); P = turn.apply(P)
    for k in (0, 2): P[:, k] -= gaussian_filter1d(P[:, k], 45, mode='nearest')
    J = M.joints(np.concatenate([np.stack([R.from_quat(q[:, j]).as_rotvec() for j in range(22)], 1), np.zeros((FRAMES, 2, 3))], 1), P)
    P[:, 1] -= np.percentile(J[:, [10, 11], 1].min(1), 25) - .025
    q *= np.where(q[..., 3:] < 0, -1, 1)
    return np.concatenate([np.round(P * 8000), np.round(q[..., :3] * 32767).reshape(FRAMES, -1)], 1).astype('<i2'), J

if __name__ == '__main__':
    out = Path(__file__).parent.parent
    data = [phrase(sys.argv[1], n, b)[0] for n, b in PICK.values()]
    (out / 'dance.bin').write_bytes(np.stack(data).tobytes())
    print(json.dumps(list(PICK)), (out / 'dance.bin').stat().st_size)
