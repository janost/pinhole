// Colourways. blocks: what the printer calls each block. Rows follow INK in pattern.js, then the bird. Each row is deep, mid, light, line.
const rows = s => s.trim().split('\n').map(l => l.trim().split(/\s+/).slice(1));

export const WAYS = [
  { name: 'indigo', blocks: ['Indigo', 'woad', 'weld', 'madder', 'walnut', 'thrushes'], sets: rows(`
    ground  #0f1c36 #142647 #1b325a #2b4a78
    twig    #1c3a63 #27507d #35689a #4f88b3
    leafA   #1c4238 #3f7a56 #8fb06a #e6dfa8
    leafB   #17415a #2f7288 #7fb0ac #dfe5c4
    stem    #4a2c1f #8d5f38 #c99d63 #f1dcae
    petalA  #7a1f2a #c04a3f #ea9474 #fbe0be
    petalB  #8f3a2a #d9743f #f2ae6c #fdeac0
    cream   #a98d5f #e3cd98 #f7ecc9 #fffaea
    berry   #7d1420 #cc2b2a #f0694a #fbe3a6
    gold    #8a5a1e #d59a33 #f3cd66 #fdf1b8
    back    #3d2618 #7d5432 #b98a55 #e8cf9c
    breast  #b8955c #ecd6a2 #fbf0cf #2f1d14
    wing    #35221a #6b4a30 #a87f50 #f0dcae
    tail    #3a241a #74492c #b27c49 #ecd0a0
    paper   #d8c9a4 #ece0c1 #f6eed8 #fffaf0
    key     #0a1022 #0a1022 #0a1022 #0a1022`) },
  { name: 'madder', blocks: ['Madder', 'rust', 'sage', 'indigo', 'walnut', 'thrushes'], sets: rows(`
    ground  #46121a #5c1a1e #782424 #b04a36
    twig    #74231f #8c3128 #a84a36 #cd7850
    leafA   #26463f #5b8a70 #b6c98e #f6ebba
    leafB   #2c3d62 #5c7fa0 #b0c9c8 #f5edd4
    stem    #35180f #8a5a34 #d6a866 #f8e3b4
    petalA  #1d2f5a #3c67a4 #96bedb #f5f0dc
    petalB  #9c4a3a #ea9f7c #fad6ac #fff4d8
    cream   #b0905c #ecd6a0 #fbf0cf #fffbee
    berry   #8d0f1a #ee4030 #ff8a5c #ffe9b0
    gold    #8a5a1e #e0a338 #f8d572 #fff3bf
    back    #4a1c16 #8e3a28 #cf7a52 #f4d0a0
    breast  #c08a5c #f0d3a4 #fdf2d6 #4a1210
    wing    #3c1614 #7e3226 #bd6a48 #f6dcb0
    tail    #401815 #883628 #c87048 #f4d0a0
    paper   #d8c9a4 #ece0c1 #f6eed8 #fffaf0
    key     #1f060a #1f060a #1f060a #1f060a`) },
  { name: 'verdigris', blocks: ['Verdigris', 'jade', 'lime', 'rose', 'walnut', 'thrushes'], sets: rows(`
    ground  #0c3a38 #124b46 #1b6257 #48a08a
    twig    #17594f #217064 #348a78 #69bba4
    leafA   #3f4c12 #84952c #cfcc60 #fcf4c0
    leafB   #0a2b3e #1d5c78 #72abb2 #ecf2d8
    stem    #33200f #80552c #c69a5a #f6e2b0
    petalA  #862a50 #d2607f #f5aaaa #fff2de
    petalB  #a84f1c #ef9a3a #fcd27a #fff6d0
    cream   #a5a070 #e6dfac #f8f3d2 #fffdf0
    berry   #86101c #dc2f2c #fb7452 #ffecb0
    gold    #8a5a1e #e0a338 #f8d572 #fff3bf
    back    #14403c #2f7468 #74b09a #dcecc8
    breast  #a9b890 #e3e6c4 #f8f8e6 #0d3a38
    wing    #0f3533 #265f58 #5f9c8c #e2eecb
    tail    #113a37 #2a685f #69a594 #dcecc8
    paper   #d8c9a4 #ece0c1 #f6eed8 #fffaf0
    key     #041d1c #041d1c #041d1c #041d1c`) },
  { name: 'weld', blocks: ['Weld', 'ochre', 'bottle green', 'madder', 'walnut', 'thrushes'], sets: rows(`
    ground  #b9801c #cf9728 #e2b248 #f8dc8c
    twig    #96660f #ae7a1a #c8932c #f3d27a
    leafA   #0f4038 #1f7259 #7bac5c #f8efb6
    leafB   #1c3b5e #2f6d90 #88b6a8 #f8efcc
    stem    #3a1f0f #7a4722 #b87e3c #fce6ac
    petalA  #8a171f #cf3a2c #f58a5c #fff2d0
    petalB  #57183c #a23860 #e28c92 #ffecd4
    cream   #b99a58 #f4e2ac #fdf5d6 #fffdf2
    berry   #850d18 #da2824 #ff7350 #fff2b8
    gold    #7d4c12 #c8871f #f2c04e #fff0b0
    back    #5a3a08 #a87414 #dfae3c #fbe8a6
    breast  #caa24a #f5dd98 #fff7d6 #5a3206
    wing    #4c3006 #8e5f10 #cf9a30 #fcebae
    tail    #50330a #9a6812 #d6a436 #fbe8a6
    paper   #d8c9a4 #ece0c1 #f6eed8 #fffaf0
    key     #2a1505 #2a1505 #2a1505 #2a1505`) },
  { name: 'chalk', blocks: ['Chalk', 'sage', 'duck egg', 'rose', 'walnut', 'thrushes'], sets: rows(`
    ground  #e3d9bf #ece4cd #d9cdae #c0b08a
    twig    #a9ae92 #bcc0a4 #d0d2b8 #f5f0dc
    leafA   #3f6f5c #7daa82 #bcd2a2 #faf6de
    leafB   #467c92 #86b4bb #c4dcd4 #f9f7e8
    stem    #765538 #a98256 #d6b888 #fcf2da
    petalA  #c0545f #e98f8a #f8c6b6 #fffbf2
    petalB  #d5803e #f3b46f #fcdca9 #fffbf2
    cream   #c9b48a #f0e2bf #fbf5e2 #ffffff
    berry   #a81f2b #e2443c #f98c70 #fff2cc
    gold    #a56f22 #e0a43c #f7d57a #fff6cc
    back    #a89a80 #d8caac #f1e7cf #fffaf0
    breast  #dfd2b4 #f8f0dc #fffdf6 #6e5846
    wing    #988a72 #cabb9c #eadfc4 #fffaf0
    tail    #9c8e76 #cfc0a2 #ede2c8 #fffaf0
    paper   #d8c9a4 #ece0c1 #f6eed8 #fffaf0
    key     #57422f #57422f #57422f #57422f`) },
];

export const SETS = WAYS[0].sets.length;
export function palette() {
  const d = new Uint8Array(WAYS.length * SETS * 4 * 4);
  let i = 0;
  for (const w of WAYS) for (const row of w.sets) for (const c of row) {
    const n = parseInt(c.slice(1), 16);
    d[i++] = n >> 16; d[i++] = n >> 8 & 255; d[i++] = n & 255; d[i++] = 255;
  }
  return d;
}
