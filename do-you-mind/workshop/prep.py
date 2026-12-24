# Boils the downloaded Male CNS tables down to what pack.py needs: one row per annotated cell, and the cell-to-cell connection graph.
# Run it in the work dir that fetch.py filled. Usage: prep.py
import pandas as pd, numpy as np, pyarrow.feather as f
a=pd.read_feather('ann.feather'); a=a[a.superclass.notna()].sort_values('bodyId').reset_index(drop=True)
n=pd.read_feather('nt.feather').set_index('body'); a['nt']=a.bodyId.map(n.consensus_nt); a['nt2']=a.bodyId.map(n.predicted_nt); print(a.nt.value_counts(dropna=False)); print(a.nt2.value_counts(dropna=False))
idx=pd.Series(np.arange(len(a)),index=a.bodyId)
t=f.read_table('w.feather',columns=['body_pre','body_post','weight'],memory_map=True).to_pandas(); t=t[t.weight>=3]
i=idx.reindex(t.body_pre).values; j=idx.reindex(t.body_post).values; k=~(np.isnan(i)|np.isnan(j)); i=i[k].astype('i4'); j=j[k].astype('i4'); w=t.weight.values[k].astype('i4')
o=np.lexsort((j,i)); np.savez('graph.npz',i=i[o],j=j[o],w=w[o]); a.to_pickle('cells.pkl'); print(len(w))
